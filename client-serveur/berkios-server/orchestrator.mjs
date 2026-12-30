// berkios_server — cycle de vie des applications hébergées (créer, déployer, mettre à jour, arrêter, supprimer).
// `run(command, args)` est injecté : execFile réel en production, simulation dans les tests.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { generateApi } from "../api-berkios/generate.mjs";
import { generateKey } from "../api-berkios/keys.mjs";
import { validateAppId, names, buildRunArgs, renderCaddySnippet } from "./docker-spec.mjs";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");

export function realRun(command, args) {
  return new Promise((resolve) => execFile(command, args, { timeout: 120000, maxBuffer: 8 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => resolve({ code: error ? (typeof error.code === "number" ? error.code : 1) : 0, stdout: String(stdout), stderr: String(stderr) })));
}

export class HostingError extends Error { constructor(status, message) { super(message); this.status = status; } }

export class Orchestrator {
  /**
   * @param {{ dataRoot:string, hostDataRoot?:string, domain:string, image?:string, proxyContainer?:string, run?:Function, limits?:object }} o
   * `hostDataRoot` : chemin de dataRoot vu par le démon Docker (identique à dataRoot si le serveur tourne sur l'hôte).
   */
  constructor({ dataRoot, hostDataRoot, domain, image = "berkios/api-runtime:latest", proxyContainer = "berkios-proxy", run = realRun, limits = {} }) {
    this.root = path.resolve(dataRoot); this.hostRoot = path.resolve(hostDataRoot || dataRoot);
    this.domain = domain; this.image = image; this.proxy = proxyContainer; this.run = run; this.limits = limits;
    fs.mkdirSync(path.join(this.root, "apps"), { recursive: true }); fs.mkdirSync(path.join(this.root, "caddy"), { recursive: true });
    this.db = new DatabaseSync(path.join(this.root, "control.sqlite"));
    this.db.exec("CREATE TABLE IF NOT EXISTS apps (id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL, project_sha TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
  }
  close() { this.db.close(); }

  #dir(id) { return path.join(this.root, "apps", id); }
  #row(id) { return this.db.prepare("SELECT * FROM apps WHERE id = ?").get(id); }
  #need(id) { validateAppId(id); const r = this.#row(id); if (!r) throw new HostingError(404, "Application introuvable."); return r; }
  #status(id, status) { this.db.prepare("UPDATE apps SET status = ?, updated_at = ? WHERE id = ?").run(status, new Date().toISOString(), id); }
  async #docker(...args) { const r = await this.run("docker", args); if (r.code !== 0) throw new HostingError(502, `docker ${args[0]} a échoué : ${r.stderr.trim().slice(0, 300)}`); return r; }
  async #reloadProxy() { await this.#docker("exec", this.proxy, "caddy", "reload", "--config", "/etc/caddy/Caddyfile"); }

  list() { return this.db.prepare("SELECT id, name, status, created_at AS createdAt, updated_at AS updatedAt FROM apps ORDER BY id").all(); }

  /** Enregistre l'application : génère manifeste/OpenAPI/SQL et les clés. Les clés en clair ne sont renvoyées qu'ici. */
  create({ id, name, project }) {
    validateAppId(id);
    if (this.#row(id)) throw new HostingError(409, "Cet identifiant d'application est déjà utilisé.");
    let api; try { api = generateApi(project, { appSlug: id }); } catch (e) { throw new HostingError(422, e.message); }
    const dir = this.#dir(id); fs.mkdirSync(dir, { recursive: true });
    const admin = generateKey("admin", "initiale"), write = generateKey("write", "initiale");
    this.#writeArtifacts(dir, api);
    fs.writeFileSync(path.join(dir, "keys.json"), JSON.stringify([admin.record, write.record], null, 2), { mode: 0o644 }); // empreintes seulement ; lisible par l'utilisateur 10001 du conteneur
    const now = new Date().toISOString();
    this.db.prepare("INSERT INTO apps(id,name,status,project_sha,created_at,updated_at) VALUES(?,?,?,?,?,?)").run(id, String(name || id).slice(0, 120), "created", sha(api.manifest), now, now);
    return { id, url: `https://${id}.${this.domain}`, adminKey: admin.key, writeKey: write.key, warnings: api.warnings, note: "Conservez ces clés : elles ne seront plus affichées." };
  }
  #writeArtifacts(dir, api) {
    fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(api.manifest, null, 2));
    fs.writeFileSync(path.join(dir, "openapi.json"), JSON.stringify(api.openapi, null, 2));
    fs.writeFileSync(path.join(dir, "schema.sqlite.sql"), api.sql.sqlite); fs.writeFileSync(path.join(dir, "schema.postgres.sql"), api.sql.postgres);
  }

  /** Réseau privé + volume + conteneur durci + route HTTPS. Annule ce qui a été créé en cas d'échec. */
  async deploy(id, { corsOrigins = [] } = {}) {
    this.#need(id); const n = names(id); const done = [];
    try {
      await this.#docker("network", "create", "--internal", "--label", "berkios.managed=true", n.network); done.push(["network", "rm", n.network]);
      await this.#docker("volume", "create", "--label", "berkios.managed=true", n.volume);
      await this.#docker(...buildRunArgs({ id, image: this.image, appDir: path.join(this.hostRoot, "apps", id), limits: this.limits, corsOrigins })); done.push(["rm", "-f", n.container]);
      await this.#docker("network", "connect", n.network, this.proxy);
      fs.writeFileSync(path.join(this.root, "caddy", `${id}.caddy`), renderCaddySnippet({ id, domain: this.domain }));
      await this.#reloadProxy();
    } catch (e) {
      for (const args of done.reverse()) await this.run("docker", args);
      fs.rmSync(path.join(this.root, "caddy", `${id}.caddy`), { force: true });
      this.#status(id, "failed"); throw e;
    }
    this.#status(id, "running"); return { id, url: `https://${id}.${this.domain}`, status: "running" };
  }

  /** Nouveau schéma : régénère le manifeste (clés conservées) et redémarre ; le runtime migre les tables (additif) au démarrage. */
  async update(id, project) {
    const row = this.#need(id);
    let api; try { api = generateApi(project, { appSlug: id }); } catch (e) { throw new HostingError(422, e.message); }
    this.#writeArtifacts(this.#dir(id), api);
    this.db.prepare("UPDATE apps SET project_sha = ?, updated_at = ? WHERE id = ?").run(sha(api.manifest), new Date().toISOString(), id);
    if (row.status === "running") await this.#docker("restart", names(id).container);
    return { id, status: row.status, warnings: api.warnings };
  }
  async stop(id) { this.#need(id); await this.#docker("stop", names(id).container); this.#status(id, "stopped"); return { id, status: "stopped" }; }
  async start(id) { this.#need(id); await this.#docker("start", names(id).container); this.#status(id, "running"); return { id, status: "running" }; }
  async restart(id) { this.#need(id); await this.#docker("restart", names(id).container); this.#status(id, "running"); return { id, status: "running" }; }

  /** Supprime conteneur, réseau et route. Le volume (les données du client) n'est supprimé que si `purge` est demandé. */
  async remove(id, { purge = false } = {}) {
    this.#need(id); const n = names(id);
    await this.run("docker", ["rm", "-f", n.container]);
    await this.run("docker", ["network", "disconnect", "-f", n.network, this.proxy]);
    await this.run("docker", ["network", "rm", n.network]);
    fs.rmSync(path.join(this.root, "caddy", `${id}.caddy`), { force: true });
    await this.#reloadProxy().catch(() => {});
    if (purge) await this.#docker("volume", "rm", n.volume);
    fs.rmSync(this.#dir(id), { recursive: true, force: true });
    this.db.prepare("DELETE FROM apps WHERE id = ?").run(id);
    return { id, removed: true, dataPurged: purge };
  }
  async status(id) {
    const row = this.#need(id);
    const r = await this.run("docker", ["inspect", "--format", "{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}", names(id).container]);
    const [state, health] = r.code === 0 ? r.stdout.trim().split("|") : ["absent", ""];
    return { id, name: row.name, registered: row.status, container: state, health: health || null, url: `https://${id}.${this.domain}` };
  }
  async logs(id, tail = 200) {
    this.#need(id); const t = Math.min(1000, Math.max(1, Math.trunc(Number(tail)) || 200));
    return (await this.#docker("logs", "--tail", String(t), names(id).container)).stdout;
  }
}
const sha = (o) => crypto.createHash("sha256").update(JSON.stringify(o)).digest("hex");
