import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Gestion des tunnels publics de l'émulateur BERKIOS.
 *
 * Ce module est exécuté côté Node.js (processus Vite / serveur desktop), jamais
 * dans le navigateur. Il fonctionne en développement, avec un serveur Vite
 * lancé en production/preview et dans un conteneur desktop qui embarque Node.
 *
 * Ordre :
 *  1. BERKIOS_PUBLIC_URL (URL gérée par l'utilisateur)
 *  2. Cloudflare Quick Tunnel
 *  3. localhost.run via OpenSSH
 *
 * Aucun shell n'est utilisé : les arguments sont toujours transmis séparément.
 */

export interface TunnelProvider {
  id: string;
  label: string;
  command: string;
  args: string[];
}

export interface TunnelInfo {
  url: string;
  provider: string;
  verified: boolean;
}

const TUNNEL_URL_RE =
  /https:\/\/[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:trycloudflare\.com|lhr\.life)(?![a-z0-9.-])/gi;

export function extractTunnelUrl(text: string): string | null {
  for (const match of text.matchAll(TUNNEL_URL_RE)) {
    try {
      const parsed = new URL(match[0]);
      const host = parsed.hostname.toLowerCase();
      if (host === "api.trycloudflare.com") continue;
      if (!host.endsWith(".trycloudflare.com") && !host.endsWith(".lhr.life")) continue;
      return `https://${host}`;
    } catch {
      // Une sortie de processus n'est jamais considérée comme une URL fiable
      // tant que le constructeur URL ne l'a pas validée.
    }
  }
  return null;
}

export function tunnelProviders(port: number): TunnelProvider[] {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Port de passerelle invalide : ${port}.`);
  }

  return [
    {
      id: "cloudflared",
      label: "Cloudflare Tunnel",
      command: "cloudflared",
      args: ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${port}`]
    },
    {
      id: "localhost.run",
      label: "localhost.run (OpenSSH)",
      command: "ssh",
      args: [
        "-T",
        "-o", "BatchMode=yes",
        "-o", "StrictHostKeyChecking=accept-new",
        "-o", "ExitOnForwardFailure=yes",
        "-o", "ConnectTimeout=15",
        "-o", "ServerAliveInterval=15",
        "-o", "ServerAliveCountMax=2",
        "-R", `80:127.0.0.1:${port}`,
        "nokey@localhost.run"
      ]
    }
  ];
}

export interface TunnelManagerOptions {
  /** Port local de la passerelle sécurisée de l'émulateur. */
  port: () => number;
  /** URL publique déjà configurée par l'utilisateur. */
  publicUrl?: string;
  /** Point d'injection utilisé notamment par les tests. */
  spawnFn?: typeof spawn;
  /** Délai d'attente de publication de l'URL par chaque fournisseur. */
  timeoutMs?: number;
  /** Vérification HTTP de la passerelle publique. */
  probe?: (url: string) => Promise<boolean>;
  sleep?: (ms: number) => Promise<void>;
  probeAttempts?: number;
  probeIntervalMs?: number;
  /** Désactive la vérification réseau si le contexte l'interdit. */
  verifyUrl?: boolean;
}

const DEFAULT_START_TIMEOUT_MS = 45_000;
const DEFAULT_PROBE_ATTEMPTS = 12;
const DEFAULT_PROBE_INTERVAL_MS = 1_000;
const MAX_CAPTURED_OUTPUT = 12_000;

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function defaultProbe(url: string): Promise<boolean> {
  try {
    const response = await fetch(`${url}/__berkios/health`, {
      method: "GET",
      signal: AbortSignal.timeout(4_000),
      cache: "no-store",
      redirect: "manual"
    });
    return response.status === 200;
  } catch {
    return false;
  }
}

/**
 * Recherche un exécutable sans dépendre du PATH hérité par l'application.
 * Sous Windows, on teste aussi les emplacements habituels de winget et
 * l'installation OpenSSH intégrée à Windows.
 */
export function resolveTunnelExecutable(
  command: string,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env
): string | null {
  const isWindows = platform === "win32";
  const executableNames = isWindows
    ? (command.toLowerCase().endsWith(".exe") ? [command] : [`${command}.exe`, command])
    : [command];

  const candidates: string[] = [];

  // Si l'appelant a fourni un chemin, ne pas le transformer en nom de commande.
  if (path.isAbsolute(command) || command.includes("/") || command.includes("\\")) {
    candidates.push(command);
  } else {
    const pathEntries = (env.PATH ?? env.Path ?? "")
      .split(path.delimiter)
      .map((entry) => entry.trim().replace(/^"(.*)"$/, "$1"))
      .filter(Boolean);

    for (const entry of pathEntries) {
      for (const name of executableNames) candidates.push(path.join(entry, name));
    }

    if (isWindows) {
      const programFiles = env.ProgramFiles ?? "C:\\Program Files";
      const programFilesX86 = env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)";
      const localAppData = env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
      const systemRoot = env.SystemRoot ?? "C:\\Windows";

      if (command === "cloudflared") {
        candidates.push(
          path.join(programFilesX86, "cloudflared", "cloudflared.exe"),
          path.join(programFiles, "cloudflared", "cloudflared.exe"),
          path.join(localAppData, "Microsoft", "WinGet", "Links", "cloudflared.exe"),
          path.join(localAppData, "Programs", "cloudflared", "cloudflared.exe")
        );
      }

      if (command === "ssh") {
        candidates.push(
          path.join(systemRoot, "System32", "OpenSSH", "ssh.exe"),
          path.join(programFiles, "OpenSSH", "ssh.exe"),
          path.join(programFiles, "Git", "usr", "bin", "ssh.exe")
        );
      }
    } else {
      if (command === "cloudflared") {
        candidates.push("/usr/bin/cloudflared", "/usr/local/bin/cloudflared", "/opt/homebrew/bin/cloudflared");
      }
      if (command === "ssh") {
        candidates.push("/usr/bin/ssh", "/usr/local/bin/ssh", "/bin/ssh");
      }
    }
  }

  for (const candidate of candidates) {
    try {
      if (existsSync(candidate)) return candidate;
    } catch {
      // Un emplacement inaccessible n'empêche pas les autres vérifications.
    }
  }

  // Laisser spawn tenter le PATH : il peut être résolu par l'environnement
  // d'exécution même si les chemins ne sont pas visibles par existsSync.
  return candidates.length === 0 ? command : null;
}

function lastUsefulLine(output: string): string {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.replace(/\u001b\[[0-9;]*m/g, "").trim())
    .filter(Boolean);
  return (lines.at(-1) ?? "").slice(0, 260);
}

function describeSpawnError(error: NodeJS.ErrnoException, command: string): string {
  if (error.code === "ENOENT") return `« ${command} » n'est pas installé ou est absent du PATH`;
  if (error.code === "EACCES" || error.code === "EPERM") {
    return `permission refusée pour ${command} (${error.code})`;
  }
  return `${error.message}${error.code ? ` (${error.code})` : ""}`;
}

export class TunnelManager {
  private proc: ChildProcess | undefined;
  private current: TunnelInfo | undefined;
  private starting: Promise<TunnelInfo> | undefined;
  private stopped = false;
  private readonly options: TunnelManagerOptions;

  constructor(options: TunnelManagerOptions) {
    this.options = options;
  }

  get info(): TunnelInfo | null {
    return this.current ?? null;
  }

  start(): Promise<TunnelInfo> {
    if (this.current) return Promise.resolve(this.current);
    if (this.starting) return this.starting;

    this.stopped = false;
    const task = this.run();
    this.starting = task.finally(() => {
      if (this.starting === wrapped) this.starting = undefined;
    });
    const wrapped = this.starting;
    return wrapped;
  }

  stop(): void {
    this.stopped = true;
    const child = this.proc;
    this.proc = undefined;
    this.current = undefined;

    if (child && !child.killed) {
      try {
        child.kill();
      } catch {
        // Le processus a pu se terminer entre-temps.
      }
    }
  }

  private async run(): Promise<TunnelInfo> {
    const custom = this.options.publicUrl?.trim().replace(/\/+$/, "");
    if (custom) {
      let parsed: URL;
      try {
        parsed = new URL(custom);
      } catch {
        throw new Error("BERKIOS_PUBLIC_URL doit être une URL HTTP(S) valide.");
      }
      if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) {
        throw new Error("BERKIOS_PUBLIC_URL doit être une URL HTTP(S) valide, sans identifiant.");
      }

      const info = {
        url: parsed.toString().replace(/\/+$/, ""),
        provider: "personnalisé",
        verified: await this.waitReachable(parsed.toString().replace(/\/+$/, ""))
      };
      if (!this.stopped) this.current = info;
      return info;
    }

    const port = this.options.port();
    const failures: string[] = [];

    for (const provider of tunnelProviders(port)) {
      if (this.stopped) throw new Error("Démarrage du tunnel annulé.");

      try {
        const { url, child } = await this.tryProvider(provider);
        if (this.stopped) {
          try { child.kill(); } catch { /* processus déjà terminé */ }
          throw new Error("Démarrage du tunnel annulé.");
        }

        const info: TunnelInfo = {
          url,
          provider: provider.label,
          verified: this.options.verifyUrl === false ? false : await this.waitReachable(url)
        };

        if (this.stopped) {
          try { child.kill(); } catch { /* processus déjà terminé */ }
          throw new Error("Démarrage du tunnel annulé.");
        }

        this.current = info;
        return info;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${provider.label} : ${message}`);
      }
    }

    throw new Error(
      `Impossible d'ouvrir l'accès Internet (${failures.join(" ; ")}). ` +
      "Vérifie la connexion Internet et le pare-feu Windows. " +
      "Cloudflare : https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/."
    );
  }

  private tryProvider(provider: TunnelProvider): Promise<{ url: string; child: ChildProcess }> {
    const injectedSpawn = this.options.spawnFn;
    const spawnFn = injectedSpawn ?? spawn;
    const command = injectedSpawn
      ? provider.command
      : resolveTunnelExecutable(provider.command) ?? provider.command;
    const timeoutMs = this.options.timeoutMs ?? DEFAULT_START_TIMEOUT_MS;

    return new Promise((resolve, reject) => {
      let child: ChildProcess;
      try {
        child = spawnFn(command, provider.args, {
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
          shell: false
        } satisfies SpawnOptions);
      } catch (error) {
        reject(new Error(error instanceof Error ? error.message : `Impossible de lancer ${command}.`));
        return;
      }

      let output = "";
      let settled = false;
      let urlFound = false;

      const appendOutput = (chunk: Buffer | string) => {
        output = (output + String(chunk)).slice(-MAX_CAPTURED_OUTPUT);
      };

      const cleanupTimer = () => clearTimeout(timer);
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        cleanupTimer();
        try {
          if (!child.killed) child.kill();
        } catch {
          // Aucun traitement supplémentaire si le processus est déjà fermé.
        }
        reject(error);
      };

      const onData = (chunk: Buffer | string) => {
        if (settled) return;
        appendOutput(chunk);
        const url = extractTunnelUrl(output);
        if (!url || urlFound) return;

        urlFound = true;
        settled = true;
        cleanupTimer();

        this.proc = child;
        child.once("close", () => {
          if (this.proc === child) {
            this.proc = undefined;
            this.current = undefined;
          }
        });
        resolve({ url, child });
      };

      const timer = setTimeout(() => {
        const detail = lastUsefulLine(output);
        fail(new Error(
          `aucune URL reçue après ${Math.round(timeoutMs / 1000)} s` +
          (detail ? ` ; dernière sortie : ${detail}` : " ; aucune sortie du programme")
        ));
      }, timeoutMs);

      child.stdout?.on("data", onData);
      child.stderr?.on("data", onData);

      child.once("error", (error: NodeJS.ErrnoException) => {
        const detail = lastUsefulLine(output);
        fail(new Error(
          describeSpawnError(error, command) + (detail ? ` ; ${detail}` : "")
        ));
      });

      child.once("close", (code, signal) => {
        if (urlFound || settled) return;
        const detail = lastUsefulLine(output);
        fail(new Error(
          `processus arrêté (code ${code ?? "?"}${signal ? `, signal ${signal}` : ""})` +
          (detail ? ` ; ${detail}` : " ; aucune sortie du programme")
        ));
      });
    });
  }

  private async waitReachable(url: string): Promise<boolean> {
    const probe = this.options.probe ?? defaultProbe;
    const sleep = this.options.sleep ?? defaultSleep;
    const attempts = Math.max(1, this.options.probeAttempts ?? DEFAULT_PROBE_ATTEMPTS);
    const interval = Math.max(0, this.options.probeIntervalMs ?? DEFAULT_PROBE_INTERVAL_MS);

    for (let index = 0; index < attempts; index += 1) {
      if (this.stopped) return false;
      try {
        if (await probe(url)) return true;
      } catch {
        // Le DNS du tunnel peut ne pas être propagé ou le relais pas encore prêt.
      }
      if (index < attempts - 1) await sleep(interval);
    }
    return false;
  }
}
