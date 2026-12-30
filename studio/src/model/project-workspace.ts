// Espace de travail d'un projet en dossier (v0.7.298).
// Fonctions pures (sans DOM) : préparer les fichiers lus depuis un dossier ou un .zip, et calculer ce qu'il faut réécrire sur le disque.
// Objectif « gros projets » : on n'écrit que les fichiers qui ont changé, et on ne supprime jamais un fichier que le Studio ne gère pas.
import type { ProjectFiles } from "./project-folder.ts";

/** Extensions lues à l'ouverture d'un dossier : tout le reste (images, binaires…) est ignoré sans être chargé en mémoire. */
const READABLE = /\.(json|bk|md|txt)$/i;
/** Dossiers et fichiers de bruit jamais importés. */
const NOISE = /(^|\/)(\.git|\.svn|node_modules|__MACOSX|\.idea|\.vscode)(\/|$)|(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/;
/** Plafond par fichier lu depuis un dossier (un fichier d'interface ou de code de plus de 32 Mo n'est pas un fichier source). */
export const WORKSPACE_MAX_FILE_BYTES = 32 * 1024 * 1024;

export function isReadablePath(path: string): boolean { return (READABLE.test(path) || path === "pyCode/main.py") && !NOISE.test(path); }

/**
 * Chemins que le Studio possède : lui seul peut les écraser ou les supprimer.
 * Un README, un .gitignore ou un dossier de documentation ajouté à la main n'est jamais touché.
 */
export function isManagedPath(path: string): boolean {
  return path === "manifest.json" || path === "project.json" || path === "CetteApplication.bk"
    || /^(interfaces|modules|data|libraries|excel)\//.test(path);
}

export interface NormalizedFiles { files: ProjectFiles; /** Dossier racine retiré (ex. « mon-projet/ »), sinon chaîne vide. */ root: string; skipped: number }

/**
 * Prépare des fichiers venus d'un dossier ou d'un .zip : chemins en « / », bruit retiré, et dossier racine enveloppant retiré
 * (un .zip créé par l'Explorateur Windows ou macOS contient « mon-projet/manifest.json », pas « manifest.json »).
 * Lève une erreur claire si aucun manifest.json n'est trouvé ou s'il est ambigu.
 */
export function normalizeProjectFiles(input: Record<string, string>): NormalizedFiles {
  const cleaned: ProjectFiles = {}; let skipped = 0;
  for (const [raw, text] of Object.entries(input)) {
    const path = raw.replace(/\\/g, "/").replace(/^\.\//, "");
    if (!path || path.startsWith("/") || path.split("/").includes("..")) throw new Error(`Chemin refusé : ${raw}`);
    if (NOISE.test(path) || !READABLE.test(path)) { skipped++; continue; }
    cleaned[path] = text;
  }
  const manifests = Object.keys(cleaned).filter((p) => p === "manifest.json" || /^[^/]+\/manifest\.json$/.test(p));
  if (manifests.length === 0) throw new Error("Aucun manifest.json trouvé : ce dossier n'est pas un projet BERKIOS (choisissez le dossier qui contient manifest.json).");
  if (cleaned["manifest.json"]) return { files: cleaned, root: "", skipped };
  if (manifests.length > 1) throw new Error(`Plusieurs projets dans ce dossier (${manifests.map((m) => m.split("/")[0]).join(", ")}) : choisissez le dossier d'un seul projet.`);
  const root = manifests[0].slice(0, manifests[0].indexOf("/") + 1);
  const files: ProjectFiles = {};
  for (const [path, text] of Object.entries(cleaned)) if (path.startsWith(root)) files[path.slice(root.length)] = text; else skipped++;
  return { files, root, skipped };
}

export interface FolderDiff { write: string[]; remove: string[]; unchanged: number }

/**
 * Ce qu'il faut faire pour passer de l'état écrit sur le disque (`previous`) à l'état voulu (`next`).
 * `remove` ne contient que des chemins gérés par le Studio (renommer une interface supprime l'ancien fichier, pas vos autres fichiers).
 */
export function diffFolder(previous: ProjectFiles | undefined, next: ProjectFiles): FolderDiff {
  const prev = previous || {};
  const write = Object.keys(next).filter((p) => prev[p] !== next[p]);
  const remove = Object.keys(prev).filter((p) => !(p in next) && isManagedPath(p));
  return { write, remove, unchanged: Object.keys(next).length - write.length };
}

/** Nom de dossier proposé pour un projet (sans accents ni caractères interdits). */
export function projectFolderName(name: string): string {
  const s = name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return s || "projet-berkios";
}

export interface WorkspaceStats { files: number; bytes: number; interfaces: number; modules: number; largest: { path: string; bytes: number }[] }

/** Résumé affiché après une ouverture ou un enregistrement. */
export function workspaceStats(files: ProjectFiles): WorkspaceStats {
  const enc = new TextEncoder();
  const sizes = Object.entries(files).map(([path, text]) => ({ path, bytes: enc.encode(text).length }));
  return {
    files: sizes.length, bytes: sizes.reduce((n, s) => n + s.bytes, 0),
    interfaces: sizes.filter((s) => s.path.endsWith(".interface.json")).length,
    modules: sizes.filter((s) => /^modules\/.+\.bk$/.test(s.path)).length,
    largest: sizes.sort((a, b) => b.bytes - a.bytes).slice(0, 3),
  };
}

export function formatBytes(n: number): string {
  return n < 1024 ? `${n} o` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} Ko` : `${(n / 1024 / 1024).toFixed(1)} Mo`;
}

// ── Empreintes : on retient « ce qui est écrit » sans garder une seconde copie du texte de tout le projet en mémoire ──

/** Empreinte courte et stable d'un texte (cyrb53 + longueur). Sert à détecter un changement, pas à la sécurité. */
export function fingerprint(text: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}.${text.length.toString(36)}`;
}
export type Prints = Record<string, string>;
export function fingerprintFiles(files: ProjectFiles): Prints {
  const out: Prints = {};
  for (const [path, text] of Object.entries(files)) out[path] = fingerprint(text);
  return out;
}

/** Comme `diffFolder`, mais à partir des empreintes de ce qui est déjà écrit. */
export function diffByPrints(written: Prints | undefined, next: ProjectFiles): FolderDiff {
  const prev = written || {};
  const write = Object.keys(next).filter((p) => prev[p] !== fingerprint(next[p]));
  const remove = Object.keys(prev).filter((p) => !(p in next) && isManagedPath(p));
  return { write, remove, unchanged: Object.keys(next).length - write.length };
}

/** « taille:date de modification » d'un fichier : suffit à voir qu'il a été touché hors du Studio, sans le relire. */
export type Stamps = Record<string, string>;
export interface ExternalChanges { modified: string[]; added: string[]; removed: string[] }

/** Compare l'état du disque (`now`) à ce que le Studio a lu ou écrit en dernier (`known`). Ne regarde que les fichiers de projet. */
export function externalChanges(known: Stamps, now: Stamps): ExternalChanges {
  const modified = Object.keys(known).filter((p) => p in now && now[p] !== known[p]);
  const removed = Object.keys(known).filter((p) => !(p in now));
  const added = Object.keys(now).filter((p) => !(p in known));
  return { modified, added, removed };
}
export const hasExternalChanges = (c: ExternalChanges) => c.modified.length + c.added.length + c.removed.length > 0;

/**
 * Parmi ce que le Studio s'apprête à écrire ou supprimer, quels fichiers ont changé sur le disque depuis sa dernière lecture ?
 * Ce sont les seuls que l'enregistrement risque d'écraser : les autres modifications externes ne sont pas concernées.
 */
export function saveConflicts(changes: ExternalChanges, diff: FolderDiff): string[] {
  const touched = new Set([...diff.write, ...diff.remove]);
  return [...changes.modified, ...changes.added, ...changes.removed].filter((p) => touched.has(p) && isManagedPath(p));
}
