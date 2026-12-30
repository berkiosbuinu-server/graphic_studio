/**
 * Éléments partageables : fichier, dossier, texte, presse-papiers, application.
 *
 * Côté émetteur, un élément décrit (nom, taille, SHA-256) sans jamais révéler son chemin local : `source` reste interne.
 * Côté récepteur, tout descripteur reçu est NON FIABLE et reconstruit champ par champ (`sanitizeIncomingItem`).
 */
import path from 'node:path';
import { lstatSync, readdirSync } from 'node:fs';
import { fail } from './errors.mjs';
import { ID_PATTERN, SHA_PATTERN, newId, safeName, safeRelPath, sha256Hex } from './util.mjs';
import { confine, hashFile, relative } from './fs-safe.mjs';
import { ITEM_TYPES, PLATFORMS } from './constants.mjs';

const MIME = {
  txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', xml: 'application/xml', html: 'text/html',
  pdf: 'application/pdf', zip: 'application/zip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', mkv: 'video/x-matroska',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  apk: 'application/vnd.android.package-archive', berkios: 'application/json',
};
const APP_PLATFORM = { apk: 'android', aab: 'android', exe: 'windows', msi: 'windows', msix: 'windows', appx: 'windows', dmg: 'macos', pkg: 'macos', deb: 'linux', rpm: 'linux', appimage: 'linux', ipa: 'ios' };

export const mimeOf = (name) => MIME[path.extname(name).slice(1).toLowerCase()] ?? 'application/octet-stream';

const textItem = (type, contenu, limits, nom) => {
  if (typeof contenu !== 'string' || contenu.includes('\0')) throw fail('texte_invalide', 'Le texte doit être une chaîne sans caractère nul.');
  const taille = Buffer.byteLength(contenu);
  if (!taille) throw fail('texte_vide', 'Le texte est vide.');
  if (taille > limits.maxTextBytes) throw fail('texte_trop_gros', `Texte trop volumineux (${Math.round(limits.maxTextBytes / 1024)} Kio maximum). Partagez-le comme fichier.`, 413);
  return { id: newId('it', 7), type, nom, contenu, taille, sha256: sha256Hex(contenu) };
};

export const describeText = (contenu, limits) => textItem('texte', contenu, limits, 'texte');
export const describeClipboard = (contenu, limits) => textItem('presse-papiers', contenu, limits, 'presse-papiers');

async function fileDescriptor(abs, name, limits) {
  const info = lstatSync(abs, { throwIfNoEntry: false });
  if (!info) throw fail('fichier_introuvable', 'Fichier introuvable.', 404);
  if (info.isSymbolicLink()) throw fail('lien_refuse', 'Les liens symboliques ne sont pas partagés.', 403);
  if (!info.isFile()) throw fail('pas_un_fichier', 'Ce chemin n\'est pas un fichier.');
  if (info.size > limits.maxFileBytes) throw fail('fichier_trop_gros', 'Fichier trop volumineux.', 413);
  const { sha256, taille } = await hashFile(abs, limits.maxFileBytes);
  return { nom: safeName(name), taille, sha256, mime: mimeOf(name), modifie: new Date(info.mtimeMs).toISOString(), _mtimeMs: info.mtimeMs };
}

export async function describeFile(realRoot, rel, limits) {
  const abs = confine(realRoot, rel);
  const d = await fileDescriptor(abs, path.basename(abs), limits);
  const { _mtimeMs, ...pub } = d;
  return { item: { id: newId('it', 7), type: 'fichier', ...pub }, source: { chemin: relative(realRoot, abs), mtimeMs: _mtimeMs } };
}

export async function describeApplication(realRoot, rel, limits, { nom, version, plateforme } = {}) {
  const abs = confine(realRoot, rel);
  const d = await fileDescriptor(abs, path.basename(abs), limits);
  const { _mtimeMs, ...fichier } = d;
  const ext = path.extname(abs).slice(1).toLowerCase();
  const plat = PLATFORMS.includes(plateforme) ? plateforme : (APP_PLATFORM[ext] ?? 'inconnue');
  return {
    item: {
      id: newId('it', 7), type: 'application', nom: safeName(nom || path.basename(abs, path.extname(abs))),
      version: typeof version === 'string' ? version.replace(/[^\w.+-]/g, '').slice(0, 40) : '', plateforme: plat, fichier, taille: fichier.taille,
    },
    source: { chemin: relative(realRoot, abs), mtimeMs: _mtimeMs },
  };
}

export async function describeFolder(realRoot, rel, limits) {
  const root = confine(realRoot, rel);
  const top = lstatSync(root, { throwIfNoEntry: false });
  if (!top) throw fail('dossier_introuvable', 'Dossier introuvable.', 404);
  if (top.isSymbolicLink() || !top.isDirectory()) throw fail('pas_un_dossier', 'Ce chemin n\'est pas un dossier.');
  const files = []; const sources = {}; let ignores = 0; let total = 0;
  const stack = [{ dir: root, depth: 0 }];
  while (stack.length) {
    const { dir, depth } = stack.pop();
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) { ignores += 1; continue; }
      if (entry.isDirectory()) { if (depth + 1 > limits.maxFolderDepth) throw fail('dossier_trop_profond', 'Dossier trop profond.', 413); stack.push({ dir: full, depth: depth + 1 }); continue; }
      if (!entry.isFile()) { ignores += 1; continue; }
      if (files.length >= limits.maxFolderEntries) throw fail('dossier_trop_gros', `Plus de ${limits.maxFolderEntries} fichiers : partagez une archive.`, 413);
      const d = await fileDescriptor(full, entry.name, limits);
      const chemin = path.relative(root, full).split(path.sep).join('/');
      total += d.taille;
      files.push({ chemin: safeRelPath(chemin, limits.maxFolderDepth), taille: d.taille, sha256: d.sha256 });
      sources[chemin] = d._mtimeMs;
    }
  }
  if (!files.length) throw fail('dossier_vide', 'Le dossier ne contient aucun fichier à partager.');
  files.sort((a, b) => a.chemin.localeCompare(b.chemin));
  return {
    item: { id: newId('it', 7), type: 'dossier', nom: safeName(path.basename(root)), fichiers: files, nombre: files.length, taille: total, ignores },
    source: { chemin: relative(realRoot, root), mtimes: sources },
  };
}

/** Retire les champs internes avant publication. */
export const publicItem = (item) => structuredClone(item);

/* ───────────── Réception : reconstruction stricte d'un descripteur non fiable ───────────── */

const isInt = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;

function sanitizeFileDescriptor(raw, limits) {
  if (!raw || typeof raw !== 'object') throw fail('element_invalide', 'Descripteur de fichier invalide.');
  if (!isInt(raw.taille, limits.maxFileBytes)) throw fail('element_invalide', 'Taille de fichier invalide.');
  if (typeof raw.sha256 !== 'string' || !SHA_PATTERN.test(raw.sha256)) throw fail('element_invalide', 'Empreinte SHA-256 invalide.');
  const nom = safeName(raw.nom);
  const mime = typeof raw.mime === 'string' && /^[\w.+-]{1,60}\/[\w.+-]{1,100}$/.test(raw.mime) ? raw.mime : mimeOf(nom);
  const modifie = typeof raw.modifie === 'string' && !Number.isNaN(Date.parse(raw.modifie)) ? new Date(raw.modifie).toISOString() : null;
  return { nom, taille: raw.taille, sha256: raw.sha256, mime, modifie };
}

export function sanitizeIncomingItem(raw, limits) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw fail('element_invalide', 'Élément invalide.');
  if (!ITEM_TYPES.includes(raw.type)) throw fail('element_invalide', 'Type d\'élément inconnu.');
  if (typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id)) throw fail('element_invalide', 'Identifiant d\'élément invalide.');
  const base = { id: raw.id, type: raw.type, statut: 'en-attente' };
  switch (raw.type) {
    case 'texte': case 'presse-papiers': {
      // Taille et empreinte sont recalculées localement : on ne croit jamais celles annoncées.
      const t = textItem(raw.type, raw.contenu, limits, raw.type);
      return { ...base, nom: t.nom, contenu: t.contenu, taille: t.taille, sha256: t.sha256 };
    }
    case 'fichier': return { ...base, ...sanitizeFileDescriptor(raw, limits) };
    case 'application': {
      const fichier = sanitizeFileDescriptor(raw.fichier, limits);
      return {
        ...base, nom: safeName(raw.nom, fichier.nom), version: typeof raw.version === 'string' ? raw.version.replace(/[^\w.+-]/g, '').slice(0, 40) : '',
        plateforme: PLATFORMS.includes(raw.plateforme) ? raw.plateforme : 'inconnue', fichier, taille: fichier.taille,
      };
    }
    default: { // dossier
      if (!Array.isArray(raw.fichiers) || !raw.fichiers.length || raw.fichiers.length > limits.maxFolderEntries) throw fail('element_invalide', 'Liste de fichiers du dossier invalide.');
      const seen = new Set(); const fichiers = []; let total = 0;
      for (const f of raw.fichiers) {
        if (!f || typeof f !== 'object' || !isInt(f.taille, limits.maxFileBytes) || typeof f.sha256 !== 'string' || !SHA_PATTERN.test(f.sha256)) throw fail('element_invalide', 'Fichier de dossier invalide.');
        const chemin = safeRelPath(f.chemin, limits.maxFolderDepth);
        if (seen.has(chemin.toLowerCase())) throw fail('element_invalide', 'Chemin dupliqué dans le dossier.');
        seen.add(chemin.toLowerCase());
        total += f.taille;
        fichiers.push({ chemin, taille: f.taille, sha256: f.sha256 });
      }
      return { ...base, nom: safeName(raw.nom, 'dossier'), fichiers, nombre: fichiers.length, taille: total };
    }
  }
}
