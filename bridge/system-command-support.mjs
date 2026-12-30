/** Utilitaires partagés par les commandes système du Bridge (erreurs, arguments, confinement des chemins). */
import path from 'node:path';
import { lstatSync, realpathSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';

export const MAX_TEXT_BYTES = 1024 * 1024;
export const fail = (code, message, status = 400) => Object.assign(new Error(message), { code, status });
export const textArg = (v, label = 'argument') => {
  if (typeof v !== 'string' || v.length > 4096 || v.includes('\0')) throw fail('invalid_argument', `${label} invalide.`);
  return v;
};

/** Texte long (contenu de fichier, corps de requête) : limite en octets au lieu des 4096 caractères des arguments courts. */
export const longTextArg = (v, label, maxBytes) => {
  if (typeof v !== 'string' || v.includes('\0')) throw fail('invalid_argument', `${label} invalide.`);
  if (Buffer.byteLength(v) > maxBytes) throw fail('file_too_large', `${label} trop volumineux (${Math.round(maxBytes / 1024)} Kio maximum).`, 413);
  return v;
};

/** Entier borné : accepte un nombre ou une chaîne numérique (les scripts BERKIOS transmettent du texte). */
export function intArg(v, label, min, max) {
  const n = typeof v === 'number' ? v : (typeof v === 'string' && /^[+-]?\d{1,15}$/.test(v.trim()) ? Number(v) : NaN);
  if (!Number.isInteger(n) || n < min || n > max) throw fail('invalid_argument', `${label} doit être un entier compris entre ${min} et ${max}.`);
  return n;
}

function isInside(root, target) {
  const rel = path.relative(root, target);
  return !(rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel));
}

/**
 * Résout un chemin à l'intérieur du dossier autorisé.
 * Refuse la traversée (`..`) ET les liens symboliques qui feraient sortir du dossier (v0.7.137) :
 * le plus proche ancêtre existant du chemin est résolu (realpath) puis comparé à la racine réelle.
 */
export function within(root, input = '.') {
  const target = path.resolve(root, textArg(input, 'chemin'));
  if (!isInside(root, target)) throw fail('path_outside_root', 'Le chemin doit rester dans le dossier système autorisé.', 403);
  let probe = target;
  while (!lstatSync(probe, { throwIfNoEntry: false }) && probe !== root && path.dirname(probe) !== probe) probe = path.dirname(probe);
  let real;
  try { real = realpathSync(probe); } catch { throw fail('path_outside_root', 'Lien symbolique invalide ou hors du dossier système autorisé.', 403); }
  let realRoot;
  try { realRoot = realpathSync(root); } catch { realRoot = root; }
  if (!isInside(realRoot, real)) throw fail('path_outside_root', 'Un lien symbolique mène hors du dossier système autorisé.', 403);
  return target;
}

export async function boundedText(file) {
  const info = await stat(file);
  if (!info.isFile() || info.size > MAX_TEXT_BYTES) throw fail('file_too_large', 'Le fichier doit être un fichier texte de 1 Mio maximum.', 413);
  return readFile(file, 'utf8');
}
