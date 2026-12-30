// Accès disque du Studio pour les projets en dossier (v0.7.298) : File System Access API (Chrome, Edge et Opera),
// avec repli <input webkitdirectory> pour l'ouverture sur les autres navigateurs. Aucune dépendance.
import { diffFolder, isManagedPath, isReadablePath, normalizeProjectFiles, projectFolderName, WORKSPACE_MAX_FILE_BYTES, type FolderDiff, type NormalizedFiles, type Stamps } from "./model/project-workspace.ts";
import type { ProjectFiles } from "./model/project-folder.ts";

// Types minimaux : lib.dom ne décrit pas encore tout (showDirectoryPicker, values, permissions).
export interface DirHandle {
  kind: "directory"; name: string;
  values(): AsyncIterable<DirHandle | FileEntryHandle>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileEntryHandle>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  queryPermission?(descriptor: { mode: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission?(descriptor: { mode: "read" | "readwrite" }): Promise<PermissionState>;
}
export interface FileEntryHandle {
  kind: "file"; name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
}

export function supportsDirectoryAccess(): boolean {
  return typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";
}

/** Boîte de dialogue « choisir un dossier ». Rend `null` si la personne annule. */
export async function pickDirectory(mode: "read" | "readwrite"): Promise<DirHandle | null> {
  try { return await (window as unknown as { showDirectoryPicker(o: object): Promise<DirHandle> }).showDirectoryPicker({ mode, id: "berkios-project" }); }
  catch (error) { if (error instanceof DOMException && error.name === "AbortError") return null; throw error; }
}

export async function ensurePermission(handle: DirHandle, mode: "read" | "readwrite"): Promise<boolean> {
  if (!handle.queryPermission || !handle.requestPermission) return true;
  if ((await handle.queryPermission({ mode })) === "granted") return true;
  return (await handle.requestPermission({ mode })) === "granted";
}

async function hasFile(dir: DirHandle, name: string): Promise<boolean> {
  try { await dir.getFileHandle(name); return true; } catch { return false; }
}

/**
 * Le dossier choisi est-il un projet ? Sinon, s'il contient un seul sous-dossier-projet (ex. on a choisi le dossier parent),
 * on descend dedans. Rend le dossier du projet, ou `null` si ce n'est pas un projet BERKIOS.
 */
export async function findProjectRoot(picked: DirHandle): Promise<DirHandle | null> {
  if (await hasFile(picked, "manifest.json")) return picked;
  const candidates: DirHandle[] = [];
  for await (const entry of picked.values()) if (entry.kind === "directory" && !isIgnoredDir(entry.name) && await hasFile(entry, "manifest.json")) candidates.push(entry);
  return candidates.length === 1 ? candidates[0] : null;
}
const isIgnoredDir = (name: string) => /^(\.git|\.svn|node_modules|__MACOSX|\.idea|\.vscode)$/.test(name);

/** Lit tous les fichiers texte utiles d'un dossier de projet (récursif, bruit ignoré, plafond par fichier). */
export async function readDirectoryFiles(root: DirHandle, limits = { files: 20000 }): Promise<ProjectFiles> {
  const files: ProjectFiles = {}; let count = 0;
  const walk = async (dir: DirHandle, prefix: string): Promise<void> => {
    for await (const entry of dir.values()) {
      if (entry.kind === "directory") { if (!isIgnoredDir(entry.name)) await walk(entry, `${prefix}${entry.name}/`); continue; }
      const path = prefix + entry.name;
      if (!isReadablePath(path)) continue;
      if (++count > limits.files) throw new Error(`Dossier refusé : plus de ${limits.files} fichiers de projet.`);
      const file = await entry.getFile();
      if (file.size > WORKSPACE_MAX_FILE_BYTES) throw new Error(`Fichier trop volumineux (${Math.round(file.size / 1048576)} Mo) : ${path}`);
      files[path] = await file.text();
    }
  };
  await walk(root, "");
  return files;
}

const stampOf = (file: File) => `${file.size}:${file.lastModified}`;

/** Lit les fichiers de projet ET leur « tampon » (taille:date) : base de la détection des modifications faites hors du Studio. */
export async function readDirectoryWithStamps(root: DirHandle, limits = { files: 20000 }): Promise<{ files: ProjectFiles; stamps: Stamps }> {
  const files: ProjectFiles = {}, stamps: Stamps = {}; let count = 0;
  const walk = async (dir: DirHandle, prefix: string): Promise<void> => {
    for await (const entry of dir.values()) {
      if (entry.kind === "directory") { if (!isIgnoredDir(entry.name)) await walk(entry, `${prefix}${entry.name}/`); continue; }
      const path = prefix + entry.name;
      if (!isReadablePath(path)) continue;
      if (++count > limits.files) throw new Error(`Dossier refusé : plus de ${limits.files} fichiers de projet.`);
      const file = await entry.getFile();
      if (file.size > WORKSPACE_MAX_FILE_BYTES) throw new Error(`Fichier trop volumineux (${Math.round(file.size / 1048576)} Mo) : ${path}`);
      files[path] = await file.text(); stamps[path] = stampOf(file);
    }
  };
  await walk(root, "");
  return { files, stamps };
}

/** Tampons de tous les fichiers de projet du dossier, sans les lire : un simple coup d'œil, rapide même pour un gros projet. */
export async function statDirectory(root: DirHandle): Promise<Stamps> {
  const stamps: Stamps = {};
  const walk = async (dir: DirHandle, prefix: string): Promise<void> => {
    for await (const entry of dir.values()) {
      if (entry.kind === "directory") { if (!isIgnoredDir(entry.name)) await walk(entry, `${prefix}${entry.name}/`); continue; }
      const path = prefix + entry.name;
      if (isReadablePath(path)) stamps[path] = stampOf(await entry.getFile());
    }
  };
  await walk(root, "");
  return stamps;
}

/** Repli sans File System Access API : `<input type="file" webkitdirectory>` donne des chemins « dossier/sous/fichier ». */
export async function readFileList(list: FileList | File[]): Promise<NormalizedFiles> {
  const raw: Record<string, string> = {};
  for (const file of Array.from(list)) {
    const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (!isReadablePath(path)) continue;
    if (file.size > WORKSPACE_MAX_FILE_BYTES) throw new Error(`Fichier trop volumineux (${Math.round(file.size / 1048576)} Mo) : ${path}`);
    raw[path] = await file.text();
  }
  return normalizeProjectFiles(raw);
}

async function dirFor(root: DirHandle, path: string, create: boolean): Promise<{ dir: DirHandle; name: string }> {
  const parts = path.split("/"); const name = parts.pop()!; let dir = root;
  for (const part of parts) dir = await dir.getDirectoryHandle(part, { create });
  return { dir, name };
}

/**
 * Choisit où écrire : dans le dossier choisi s'il est vide ou s'il est déjà un projet BERKIOS ; sinon dans un sous-dossier
 * portant le nom du projet (on n'écrit jamais au milieu des fichiers d'une autre personne ou d'un autre logiciel).
 */
export async function resolveSaveTarget(picked: DirHandle, projectName: string): Promise<DirHandle> {
  if (await hasFile(picked, "manifest.json")) return picked;
  let empty = true;
  for await (const _ of picked.values()) { empty = false; break; }
  if (empty) return picked;
  return picked.getDirectoryHandle(projectFolderName(projectName), { create: true });
}

/** Applique un diff : écrit les fichiers modifiés, supprime les fichiers gérés qui ont disparu (jamais les autres). */
export async function applyFolderDiff(root: DirHandle, diff: FolderDiff, next: ProjectFiles): Promise<Stamps> {
  if (!(await ensurePermission(root, "readwrite"))) throw new Error("Accès en écriture au dossier refusé.");
  const written: Stamps = {};
  for (const path of diff.write) {
    const { dir, name } = await dirFor(root, path, true);
    const handle = await dir.getFileHandle(name, { create: true });
    const out = await handle.createWritable();
    await out.write(next[path]); await out.close();
    written[path] = stampOf(await handle.getFile());
  }
  for (const path of diff.remove) {
    if (!isManagedPath(path)) continue;
    try { const { dir, name } = await dirFor(root, path, false); await dir.removeEntry(name); } catch { /* déjà absent */ }
  }
  // Retire les dossiers gérés devenus vides (interfaces/, modules/, data/models/…), sans jamais forcer.
  for (const top of ["interfaces", "modules", "libraries", "excel", "data/models", "data"]) {
    try { const { dir, name } = await dirFor(root, top, false); await dir.removeEntry(name); } catch { /* non vide ou absent : on laisse */ }
  }
  return written;
}

/** Écrit un dossier de projet en ne touchant que ce qui a changé depuis `previous`. */
export async function writeProjectFolder(root: DirHandle, previous: ProjectFiles | undefined, next: ProjectFiles): Promise<FolderDiff> {
  const diff = diffFolder(previous, next);
  await applyFolderDiff(root, diff, next);
  return diff;
}

// ── Mémoire du dossier lié entre deux sessions (IndexedDB : un handle de dossier ne se met pas dans localStorage) ──
const DB_NAME = "berkios-studio", STORE = "folder-handles", KEY = "last";
function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
}
export async function rememberFolder(handle: DirHandle): Promise<void> {
  try { const db = await idb(); await new Promise<void>((res, rej) => { const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).put({ handle, name: handle.name, savedAt: Date.now() }, KEY); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); db.close(); } catch { /* navigateur sans IndexedDB : tant pis */ }
}
export async function recallFolder(): Promise<{ handle: DirHandle; name: string } | null> {
  try { const db = await idb(); const v = await new Promise<{ handle: DirHandle; name: string } | undefined>((res, rej) => { const r = db.transaction(STORE).objectStore(STORE).get(KEY); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); db.close(); return v || null; } catch { return null; }
}
export async function forgetFolder(): Promise<void> {
  try { const db = await idb(); await new Promise<void>((res) => { const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).delete(KEY); tx.oncomplete = () => res(); }); db.close(); } catch { /* rien */ }
}
