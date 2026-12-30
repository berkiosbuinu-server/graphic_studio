"use strict";
// Gestion des bases : où elles sont stockées, lesquelles existent, laquelle est ouverte.
//  - Par défaut : dossier de données de l'application (APPDATA sous Windows) — `defaultDir`.
//  - Sur desktop, l'utilisateur peut choisir un autre dossier : il est mémorisé dans `configFile`.
//  - Si le dossier choisi est absent ou non inscriptible, on revient au dossier par défaut et on le signale.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { BerkiosDatabase } = require("./database.cjs");
const { validDatabaseName, slugifyDatabaseName } = require("./identifiers.cjs");

const DEFAULT_DATABASE = "berkios-local"; // nom historique : le fichier berkios-local.sqlite existant est repris tel quel
const EXT = ".sqlite";

/** Dossier de données par défaut par défaut (Bridge, CLI, serveur) : %APPDATA%, ~/Library/Application Support ou $XDG_DATA_HOME. */
function defaultAppDataDir(env = process.env, platform = process.platform, home = os.homedir()) {
  if (platform === "win32") return path.join(env.APPDATA || path.join(home, "AppData", "Roaming"), "BERKIOS", "Databases");
  if (platform === "darwin") return path.join(home, "Library", "Application Support", "BERKIOS", "Databases");
  return path.join(env.XDG_DATA_HOME || path.join(home, ".local", "share"), "berkios", "databases");
}

function assertWritableDir(dir) {
  if (!path.isAbsolute(dir)) throw new Error("Le dossier doit être un chemin absolu.");
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.statSync(dir).isDirectory()) throw new Error("Ce chemin n'est pas un dossier.");
  const probe = path.join(dir, `.berkios-write-test-${process.pid}-${Date.now()}`);
  fs.writeFileSync(probe, "ok"); fs.rmSync(probe, { force: true });
}

class DatabaseManager {
  /** @param {{defaultDir:string, configFile:string}} options */
  constructor({ defaultDir, configFile }) {
    if (!defaultDir || !configFile) throw new Error("DatabaseManager : defaultDir et configFile sont obligatoires.");
    this.defaultDir = path.resolve(defaultDir);
    this.configFile = configFile;
    this.handles = new Map();
    this.activeName = DEFAULT_DATABASE;
  }

  #readConfig() {
    try { const c = JSON.parse(fs.readFileSync(this.configFile, "utf8")); return c && typeof c === "object" ? c : {}; } catch { return {}; }
  }
  #writeConfig(cfg) {
    fs.mkdirSync(path.dirname(this.configFile), { recursive: true });
    const tmp = `${this.configFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), "utf8");
    fs.renameSync(tmp, this.configFile);
  }

  /** Dossier effectivement utilisé : le chemin choisi s'il est valide, sinon le dossier par défaut. */
  resolveDir() {
    const configured = this.#readConfig().databaseDir;
    if (typeof configured === "string" && configured.trim()) {
      try { assertWritableDir(configured); return { dir: path.resolve(configured), isCustom: true, defaultDir: this.defaultDir }; }
      catch (e) { fs.mkdirSync(this.defaultDir, { recursive: true }); return { dir: this.defaultDir, isCustom: false, defaultDir: this.defaultDir, warning: `Le dossier choisi (${configured}) est inutilisable : ${e instanceof Error ? e.message : e}. Dossier par défaut utilisé.` }; }
    }
    fs.mkdirSync(this.defaultDir, { recursive: true });
    return { dir: this.defaultDir, isCustom: false, defaultDir: this.defaultDir };
  }

  filePath(name) { return path.join(this.resolveDir().dir, validDatabaseName(name) + EXT); }

  list() {
    const { dir } = this.resolveDir();
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(EXT) && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(e.name.slice(0, -EXT.length)))
      .map((e) => { const file = path.join(dir, e.name); const st = fs.statSync(file); return { name: e.name.slice(0, -EXT.length), file, bytes: st.size, modifiedAt: st.mtime.toISOString() }; })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  exists(name) { return fs.existsSync(this.filePath(name)); }

  /** Crée la base si elle n'existe pas (fichier + tables système). Idempotent. N'en fait pas la base active. */
  create(name) {
    const n = validDatabaseName(name);
    const existed = this.exists(n);
    this.open(n);
    return { name: n, file: this.filePath(n), existed };
  }

  /** Ouvre (ou réutilise) une base sans changer la base active. */
  open(name) {
    const n = validDatabaseName(name);
    let h = this.handles.get(n);
    if (!h) { h = new BerkiosDatabase(this.filePath(n)); this.handles.set(n, h); }
    return h;
  }
  /** Définit la base active (celle qu'utilisent les opérations CRUD sans nom explicite). */
  use(name) { const n = validDatabaseName(name); const h = this.open(n); this.activeName = n; return h; }
  active() { return this.open(this.activeName); }

  /** Nom de base conseillé pour un projet. */
  databaseNameForProject(projectName) { return slugifyDatabaseName(projectName, DEFAULT_DATABASE); }

  closeAll() { for (const h of this.handles.values()) h.close(); this.handles.clear(); }

  info() {
    const r = this.resolveDir();
    return { ...r, active: this.activeName, databases: this.list() };
  }

  /**
   * Change le dossier des bases. Les bases ouvertes sont fermées ; si `copyExisting`, les fichiers .sqlite
   * du dossier courant sont COPIÉS (jamais déplacés ni écrasés) dans le nouveau dossier.
   */
  setDir(dir, { copyExisting = true } = {}) {
    if (!path.isAbsolute(String(dir || ""))) throw new Error("Le dossier doit être un chemin absolu.");
    const target = path.resolve(String(dir));
    assertWritableDir(target);
    const from = this.resolveDir().dir;
    this.closeAll();
    const copied = [], skipped = [];
    if (copyExisting && path.resolve(from) !== target) {
      for (const db of fs.readdirSync(from).filter((f) => f.endsWith(EXT))) {
        const dest = path.join(target, db);
        if (fs.existsSync(dest)) { skipped.push(db); continue; }
        fs.copyFileSync(path.join(from, db), dest); copied.push(db);
      }
    }
    this.#writeConfig({ ...this.#readConfig(), databaseDir: target });
    return { ...this.info(), copied, skipped };
  }

  /** Retour au dossier par défaut (les fichiers du dossier personnalisé restent en place). */
  resetDir() {
    this.closeAll();
    const cfg = this.#readConfig(); delete cfg.databaseDir; this.#writeConfig(cfg);
    return this.info();
  }
}

module.exports = { DatabaseManager, defaultAppDataDir, assertWritableDir, DEFAULT_DATABASE };
