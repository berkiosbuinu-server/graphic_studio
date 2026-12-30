import http from "node:http";
import https from "node:https";
import net from "node:net";
import tls from "node:tls";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";

/**
 * Passerelle d'accès Internet de l'émulateur.
 *
 * Le tunnel public ne pointe JAMAIS directement sur le serveur de développement du Studio (qui donnerait accès à l'éditeur
 * complet). Il pointe sur cette passerelle, qui n'écoute que sur 127.0.0.1 et ne laisse passer que ce dont un téléphone a besoin :
 *   - la page du lecteur  /__berkios/mobile/<jeton>   (jeton de session valide, ouvre un cookie de session) ;
 *   - les fichiers du lecteur (modules, styles, polices) tant que le cookie de session est valide ;
 *   - la liaison de l'appareil et le suivi de version : /__berkios/emulator/session/<jeton>/(device|status) ;
 *   - le canal de rechargement à chaud (WebSocket), avec le même cookie.
 * Tout le reste de /__berkios/ (création, mise à jour, lecture du projet, arrêt de session) reste réservé au Studio local.
 */

export interface GatewayOptions {
  upstream: () => { port: number; tls: boolean };
  validToken: (token: string) => boolean;
}

export const SESSION_COOKIE = "bk_emu";
const TOKEN_RE = "[A-Za-z0-9_-]+";

function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return undefined;
}

function deny(res: ServerResponse, status: number, message: string) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(message);
}

/** Décide si une requête peut passer. Retourne le jeton de session concerné, ou une réponse de refus. */
function authorize(req: IncomingMessage, options: GatewayOptions): { token: string; fromLink: boolean } | { status: number; message: string } {
  const pathname = new URL(req.url || "/", "http://gateway").pathname;
  const link = pathname.match(new RegExp(`^/__berkios/mobile/(${TOKEN_RE})$`));
  if (link && req.method === "GET") {
    return options.validToken(link[1]) ? { token: link[1], fromLink: true } : { status: 404, message: "Session BERKIOS expirée ou introuvable." };
  }
  const token = readCookie(req.headers.cookie, SESSION_COOKIE);
  if (!token || !options.validToken(token)) {
    return { status: 401, message: "Accès refusé. Ouvre le lien ou scanne le QR Code affiché dans l'émulateur BERKIOS." };
  }
  if (pathname.startsWith("/__berkios/")) {
    const api = pathname.match(new RegExp(`^/__berkios/emulator/session/(${TOKEN_RE})/(device|status)$`));
    const ok = !!api && options.validToken(api[1]) &&
      ((api[2] === "status" && req.method === "GET") || (api[2] === "device" && req.method === "POST"));
    if (!ok) return { status: 403, message: "Interdit." };
  }
  return { token, fromLink: false };
}

function upstreamHeaders(req: IncomingMessage, port: number): http.OutgoingHttpHeaders {
  const headers: http.OutgoingHttpHeaders = { ...req.headers, host: `127.0.0.1:${port}` };
  // Vite contrôle l'hôte et l'origine : on présente la requête comme locale.
  if (headers.origin) headers.origin = `http://127.0.0.1:${port}`;
  return headers;
}

export function createGateway(options: GatewayOptions): http.Server {
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url || "/", "http://gateway").pathname;
    if (pathname === "/__berkios/health") return deny(res, 200, "ok");

    const verdict = authorize(req, options);
    if ("status" in verdict) return deny(res, verdict.status, verdict.message);

    const { port, tls: useTls } = options.upstream();
    const transport = useTls ? https : http;
    const proxied = transport.request(
      { host: "127.0.0.1", port, method: req.method, path: req.url, headers: upstreamHeaders(req, port), rejectUnauthorized: false } as http.RequestOptions,
      (upstreamRes) => {
        const headers = { ...upstreamRes.headers };
        if (verdict.fromLink) {
          const secure = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
          const cookie = `${SESSION_COOKIE}=${verdict.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200${secure ? "; Secure" : ""}`;
          const previous = headers["set-cookie"];
          headers["set-cookie"] = previous ? [...previous, cookie] : [cookie];
          headers["cache-control"] = "no-store";
        }
        res.writeHead(upstreamRes.statusCode || 502, headers);
        upstreamRes.pipe(res);
      }
    );
    proxied.on("error", () => { if (!res.headersSent) deny(res, 502, "Le Studio BERKIOS ne répond pas."); else res.destroy(); });
    res.on("close", () => { if (!res.writableEnded) proxied.destroy(); });
    req.pipe(proxied);
  });

  // Rechargement à chaud de Vite (WebSocket) : même contrôle, puis simple tuyau TCP.
  server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (!token || !options.validToken(token)) {
      socket.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    const { port, tls: useTls } = options.upstream();
    const upstream: Duplex = useTls
      ? tls.connect({ host: "127.0.0.1", port, rejectUnauthorized: false })
      : net.connect(port, "127.0.0.1");
    const headers = upstreamHeaders(req, port);
    let raw = `${req.method} ${req.url} HTTP/1.1\r\n`;
    for (const [name, value] of Object.entries(headers)) {
      if (value === undefined) continue;
      for (const item of Array.isArray(value) ? value : [String(value)]) raw += `${name}: ${item}\r\n`;
    }
    raw += "\r\n";
    const ready = useTls ? "secureConnect" : "connect";
    upstream.once(ready, () => {
      upstream.write(raw);
      if (head?.length) upstream.write(head);
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
    const close = () => { upstream.destroy(); socket.destroy(); };
    upstream.on("error", close);
    socket.on("error", close);
    upstream.on("close", close);
    socket.on("close", close);
    // Un côté qui se déconnecte (téléphone qui quitte la page) ne doit pas laisser l'autre moitié ouverte.
    upstream.on("end", () => setImmediate(close));
    socket.on("end", () => setImmediate(close));
  });

  return server;
}

export function listenGateway(server: http.Server, port = 0): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve((server.address() as net.AddressInfo).port);
    });
  });
}
