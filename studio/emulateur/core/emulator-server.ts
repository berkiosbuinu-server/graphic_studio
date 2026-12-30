import { randomBytes } from "node:crypto";
import { networkInterfaces } from "node:os";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Server as HttpServer } from "node:http";
import type { Plugin, PreviewServer, ViteDevServer } from "vite";
import { createGateway, listenGateway } from "./gateway.ts";
import { TunnelManager, type TunnelManagerOptions } from "./tunnel.ts";

interface EmulatorDevice {
  id: string;
  name: string;
  userAgent: string;
  lastSeen: number;
}

interface EmulatorSession {
  token: string;
  project: unknown;
  version: number;
  createdAt: number;
  devices: Map<string, EmulatorDevice>;
}

type EmulatorMode = "dev" | "preview";

interface RuntimeServer {
  middlewares: { use(handler: (req: any, res: any, next: () => void) => void): void };
  httpServer: HttpServer;
  config: {
    root: string;
    base?: string;
    server: { https?: unknown };
    preview: { https?: unknown; port?: number };
    build: { outDir: string };
  };
}

export interface EmulatorPluginOptions {
  tunnel?: Partial<TunnelManagerOptions>;
  /** Port du serveur HTTP local ; 0 laisse le système choisir un port libre. */
  gatewayPort?: number;
  /** Durée de vie d'une session, en millisecondes. */
  sessionTtlMs?: number;
  /** Nombre maximal de sessions simultanées. */
  maxSessions?: number;
  /** Active le balayage périodique des sessions expirées. */
  cleanupIntervalMs?: number;
}

const DEFAULT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_PROJECT_BYTES = 7_500_000;
const MAX_BODY_BYTES = 8_000_000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;

function json(res: any, status: number, data: unknown): void {
  if (res.headersSent) {
    res.destroy?.();
    return;
  }
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

async function readJsonBody(req: any): Promise<any> {
  let raw = "";
  for await (const chunk of req) {
    raw += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
      throw new Error("Payload trop volumineux (8 Mo maximum).");
    }
  }
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("Corps JSON invalide.");
  }
}

function getLanAddress(): string {
  for (const entries of Object.values(networkInterfaces())) {
    for (const item of entries ?? []) {
      if (item.family === "IPv4" && !item.internal && !item.address.startsWith("169.254.")) {
        return item.address;
      }
    }
  }
  return "127.0.0.1";
}

function getBoundPort(server: HttpServer, fallback = 0): number {
  const address = server.address();
  return address && typeof address === "object" ? address.port : fallback;
}

function safeProject(project: unknown): boolean {
  if (!project || typeof project !== "object") return false;
  try {
    return Buffer.byteLength(JSON.stringify(project), "utf8") <= MAX_PROJECT_BYTES;
  } catch {
    return false;
  }
}

function escapeInlineJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

function sessionBootstrap(session: EmulatorSession): string {
  return `<script>window.__BERKIOS_PLAYER__={project:${escapeInlineJson(session.project)}};</script>`;
}

/**
 * Le runtime mobile est déclaré comme entrée HTML par transformIndexHtml.
 * Vite le transforme en asset JS autonome pendant le build. On ajoute ensuite
 * le jeton de session à cette entrée dans la page servie au téléphone.
 */
function addSessionToRuntime(html: string, token: string, mode: EmulatorMode): string {
  const markerTag = html.match(/<script\b(?=[^>]*data-berkios-mobile-runtime)[^>]*>\s*<\/script>/i);
  const builtAssetTag = mode === "preview"
    ? html.match(/<script\b(?=[^>]*\bsrc="[^"]*mobile-runtime[^"]*\.js(?:\?[^"]*)?")[^>]*>\s*<\/script>/i)
    : null;
  const tag = markerTag ?? builtAssetTag;

  if (tag) {
    const srcMatch = tag[0].match(/\bsrc="([^"]+)"/i);
    if (srcMatch) {
      const originalSrc = srcMatch[1];
      const separator = originalSrc.includes("?") ? "&" : "?";
      const updatedTag = tag[0].replace(
        srcMatch[0],
        `src="${originalSrc}${separator}session=${encodeURIComponent(token)}"`
      );
      return html.replace(tag[0], updatedTag);
    }
  }

  // Secours pour les tests et les index HTML non générés par Vite.
  // En preview/build, l'absence du bundle compilé doit être explicite :
  // importer un fichier .ts brut depuis un navigateur de production ne fonctionne pas.
  if (mode === "dev") {
    const script = `<script type="module" src="/emulateur/mobile/mobile-runtime.ts?session=${encodeURIComponent(token)}" data-berkios-mobile-runtime></script>`;
    return html.includes("</body>") ? html.replace("</body>", `${script}</body>`) : `${html}${script}`;
  }
  throw new Error(
    "Le bundle mobile-runtime.js est absent du build. Vérifie que le plugin BERKIOS est chargé pendant « vite build »."
  );
}

function injectBootstrap(html: string, session: EmulatorSession): string {
  const bootstrap = sessionBootstrap(session);
  if (html.includes("window.__BERKIOS_PLAYER__")) {
    return html.replace(/<script[^>]*>[\s\S]*?window\.__BERKIOS_PLAYER__[\s\S]*?<\/script>/, bootstrap);
  }
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, `${bootstrap}</head>`);
  return `${bootstrap}${html}`;
}

function createMobileHtmlReader(
  mode: EmulatorMode,
  server: RuntimeServer,
  devServer?: ViteDevServer
): (session: EmulatorSession) => Promise<string> {
  return async (session) => {
    const root = server.config?.root ?? process.cwd();
    const outDir = server.config?.build?.outDir ?? "dist";
    const indexPath = mode === "dev"
      ? resolve(root, "index.html")
      : resolve(root, outDir, "index.html");

    let html = await readFile(indexPath, "utf8");
    if (mode === "dev" && devServer) {
      html = await devServer.transformIndexHtml(`/__berkios/mobile/${session.token}`, html);
    }
    html = addSessionToRuntime(html, session.token, mode);
    return injectBootstrap(html, session);
  };
}

function makeSessionToken(): string {
  return randomBytes(24).toString("base64url");
}

function isValidToken(value: string): boolean {
  return TOKEN_PATTERN.test(value);
}

function installRuntime(
  server: RuntimeServer,
  mode: EmulatorMode,
  options: EmulatorPluginOptions,
  devServer?: ViteDevServer
): void {
  const sessions = new Map<string, EmulatorSession>();
  const publicTokens = new Set<string>();
  const ttl = options.sessionTtlMs ?? DEFAULT_SESSION_TTL_MS;
  const maxSessions = Math.max(1, options.maxSessions ?? 20);
  const cleanupInterval = Math.max(10_000, options.cleanupIntervalMs ?? 60_000);

  let gateway: HttpServer | undefined;
  let gatewayPort = 0;
  let disposed = false;

  const tunnel = new TunnelManager({
    port: () => gatewayPort,
    publicUrl: process.env.BERKIOS_PUBLIC_URL,
    ...options.tunnel
  });

  const findSession = (token: string): EmulatorSession | undefined => {
    if (!isValidToken(token)) return undefined;
    const session = sessions.get(token);
    if (!session) return undefined;
    if (Date.now() - session.createdAt > ttl) {
      sessions.delete(token);
      publicTokens.delete(token);
      return undefined;
    }
    return session;
  };

  const getStudioPort = (): number => {
    const configuredPreviewPort = server.config?.preview?.port ?? 4173;
    const actual = getBoundPort(server.httpServer, mode === "dev" ? 5173 : configuredPreviewPort);
    if (!actual) throw new Error("Le serveur HTTP du Studio n'écoute pas encore sur un port.");
    return actual;
  };

  const ensureGateway = async (): Promise<void> => {
    if (gateway) return;
    const created = createGateway({
      upstream: () => ({
        port: getStudioPort(),
        tls: mode === "dev" ? !!server.config.server.https : !!server.config.preview.https
      }),
      validToken: (token) => !!findSession(token)
    });
    const requestedGatewayPort = options.gatewayPort ?? (Number(process.env.BERKIOS_GATEWAY_PORT) || 0);
    gatewayPort = await listenGateway(created, requestedGatewayPort);
    gateway = created;
  };

  const internetBase = async () => {
    await ensureGateway();
    return tunnel.start();
  };

  const readMobileHtml = createMobileHtmlReader(mode, server, devServer);

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [token, session] of sessions) {
      if (now - session.createdAt > ttl) {
        sessions.delete(token);
        publicTokens.delete(token);
      }
    }
    for (const token of publicTokens) {
      if (!sessions.has(token)) publicTokens.delete(token);
    }
    if (publicTokens.size === 0 && tunnel.info) tunnel.stop();
  }, cleanupInterval);
  sweep.unref?.();

  const close = () => {
    if (disposed) return;
    disposed = true;
    clearInterval(sweep);
    tunnel.stop();
    gateway?.close();
    gateway = undefined;
    sessions.clear();
    publicTokens.clear();
  };

  server.httpServer.once("close", close);
  process.once("beforeExit", close);

  server.middlewares.use(async (req, res, next) => {
    const requestUrl = new URL(req.url || "/", "http://berkios.local");
    const pathname = requestUrl.pathname;

    try {
      if (req.method === "POST" && pathname === "/__berkios/emulator/session") {
        const data = await readJsonBody(req);
        if (!safeProject(data.project)) {
          return json(res, 400, { error: "Projet absent, invalide ou trop volumineux." });
        }

        const now = Date.now();
        for (const [token, current] of sessions) {
          if (now - current.createdAt > ttl) {
            sessions.delete(token);
            publicTokens.delete(token);
          }
        }

        if (sessions.size >= maxSessions) {
          const oldest = [...sessions.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt)[0];
          if (oldest) {
            sessions.delete(oldest[0]);
            publicTokens.delete(oldest[0]);
          }
        }

        const token = makeSessionToken();
        const session: EmulatorSession = {
          token,
          project: data.project,
          version: 1,
          createdAt: now,
          devices: new Map()
        };
        sessions.set(token, session);

        const port = getStudioPort();
        const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
        const protocol = req.socket?.encrypted || forwardedProto === "https" ? "https" : "http";
        const localUrl = `${protocol}://${getLanAddress()}:${port}/__berkios/mobile/${token}`;

        let url = localUrl;
        let modeResult: "internet" | "local" = "local";
        let provider: string | undefined;
        let warning: string | undefined;

        if (data.mode === "internet") {
          try {
            const info = await internetBase();
            url = `${info.url}/__berkios/mobile/${token}`;
            modeResult = "internet";
            provider = info.provider;
            publicTokens.add(token);
            if (!info.verified) {
              warning = "Le tunnel est créé, mais sa disponibilité HTTP n'a pas encore été confirmée. Réessaie dans quelques secondes.";
            }
          } catch (error) {
            warning = `${error instanceof Error ? error.message : "Accès Internet indisponible."} Le lien réseau local est utilisé à la place.`;
          }
        }

        return json(res, 201, {
          token,
          version: session.version,
          url,
          localUrl,
          mode: modeResult,
          provider,
          warning
        });
      }

      const closeMatch = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]+)$/);
      if (req.method === "DELETE" && closeMatch) {
        sessions.delete(closeMatch[1]);
        publicTokens.delete(closeMatch[1]);
        if (publicTokens.size === 0) tunnel.stop();
        return json(res, 200, { ok: true });
      }

      const updateMatch = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]+)\/update$/);
      if (req.method === "POST" && updateMatch) {
        const session = findSession(updateMatch[1]);
        if (!session) return json(res, 404, { error: "Session expirée ou introuvable." });
        const data = await readJsonBody(req);
        if (!safeProject(data.project)) return json(res, 400, { error: "Projet absent, invalide ou trop volumineux." });
        session.project = data.project;
        session.version += 1;
        return json(res, 200, { ok: true, version: session.version });
      }

      const deviceMatch = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]+)\/device$/);
      if (req.method === "POST" && deviceMatch) {
        const session = findSession(deviceMatch[1]);
        if (!session) return json(res, 404, { error: "Session expirée." });
        const data = await readJsonBody(req);
        const id = String(data.id || "").slice(0, 80);
        if (!id) return json(res, 400, { error: "Identifiant appareil manquant." });
        session.devices.set(id, {
          id,
          name: String(data.name || "Appareil mobile").slice(0, 80),
          userAgent: String(data.userAgent || "").slice(0, 180),
          lastSeen: Date.now()
        });
        return json(res, 200, { ok: true });
      }

      const statusMatch = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]+)\/status$/);
      if (req.method === "GET" && statusMatch) {
        const session = findSession(statusMatch[1]);
        if (!session) return json(res, 404, { error: "Session expirée." });
        return json(res, 200, { version: session.version });
      }

      const devicesMatch = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]+)\/devices$/);
      if (req.method === "GET" && devicesMatch) {
        const session = findSession(devicesMatch[1]);
        if (!session) return json(res, 404, { error: "Session expirée." });
        const devices = [...session.devices.values()].filter((device) => Date.now() - device.lastSeen < 20_000);
        return json(res, 200, { devices });
      }

      const sessionMatch = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]+)$/);
      if (req.method === "GET" && sessionMatch) {
        const session = findSession(sessionMatch[1]);
        if (!session) return json(res, 404, { error: "Session expirée." });
        const devices = [...session.devices.values()].filter((device) => Date.now() - device.lastSeen < 20_000);
        return json(res, 200, { project: session.project, version: session.version, devices });
      }

      const mobileMatch = pathname.match(/^\/__berkios\/mobile\/([A-Za-z0-9_-]+)$/);
      if (req.method === "GET" && mobileMatch) {
        const session = findSession(mobileMatch[1]);
        if (!session) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end("Session BERKIOS expirée ou introuvable.");
          return;
        }

        const html = await readMobileHtml(session);
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.end(html);
        return;
      }

      next();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erreur interne de l'émulateur.";
      json(res, 400, { error: message });
    }
  });
}

export function berkiosEmulatorPlugin(options: EmulatorPluginOptions = {}): Plugin {
  return {
    name: "berkios-mobile-emulator",
    enforce: "pre",

    configureServer(server: ViteDevServer) {
      installRuntime(server as unknown as RuntimeServer, "dev", options, server);
    },

    configurePreviewServer(server: PreviewServer) {
      installRuntime(server as unknown as RuntimeServer, "preview", options);
    }
  };
}
