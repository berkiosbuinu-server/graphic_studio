/** Accès disque confiné au dossier de travail : pas de `..`, pas de lien symbolique sortant, pas d'écrasement. */
import path from 'node:path';
import { createReadStream, lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fail } from './errors.mjs';

export function isInside(root, target) {
  const rel = path.relative(root, target);
  return !(rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel));
}

/** Crée le dossier de travail s'il manque et retourne son chemin réel (liens symboliques résolus). */
export function prepareWorkspace(workspace) {
  if (typeof workspace !== 'string' || !workspace || workspace.includes('\0')) throw fail('workspace_invalide', 'Dossier de travail invalide.');
  const abs = path.resolve(workspace);
  mkdirSync(abs, { recursive: true });
  return realpathSync(abs);
}

/**
 * Résout `rel` à l'intérieur de `realRoot`. Le plus proche ancêtre existant est résolu (realpath) puis comparé à la racine :
 * un lien symbolique qui sortirait du dossier est refusé, y compris sur le dernier segment.
 */
export function confine(realRoot, rel) {
  if (typeof rel !== 'string' || !rel || rel.length > 4096 || rel.includes('\0')) throw fail('chemin_invalide', 'Chemin invalide.');
  const target = path.resolve(realRoot, rel);
  if (!isInside(realRoot, target)) throw fail('chemin_hors_workspace', 'Le chemin doit rester dans le dossier de travail.', 403);
  let probe = target;
  while (!lstatSync(probe, { throwIfNoEntry: false }) && probe !== realRoot && path.dirname(probe) !== probe) probe = path.dirname(probe);
  let real;
  try { real = realpathSync(probe); } catch { throw fail('chemin_hors_workspace', 'Lien symbolique invalide.', 403); }
  if (!isInside(realRoot, real)) throw fail('chemin_hors_workspace', 'Un lien symbolique mène hors du dossier de travail.', 403);
  return target;
}

export const relative = (realRoot, abs) => path.relative(realRoot, abs).split(path.sep).join('/') || '.';

/** SHA-256 en flux (mémoire constante). Refuse les fichiers plus gros que `maxBytes`. */
export function hashFile(abs, maxBytes) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    let size = 0;
    const stream = createReadStream(abs);
    stream.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) { stream.destroy(fail('fichier_trop_gros', 'Fichier trop volumineux.', 413)); return; }
      hash.update(chunk);
    });
    stream.on('error', reject);
    stream.on('end', () => resolve({ sha256: hash.digest('hex'), taille: size }));
  });
}

/** Premier nom libre « nom.ext », « nom (1).ext »… dans `dir`, en évitant aussi les noms déjà réservés. */
export function freeName(dir, name, reserved = new Set()) {
  const ext = path.extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  for (let i = 0; i < 10000; i += 1) {
    const candidate = i === 0 ? name : `${stem} (${i})${ext}`;
    if (reserved.has(candidate.toLowerCase())) continue;
    if (!lstatSync(path.join(dir, candidate), { throwIfNoEntry: false })) return candidate;
  }
  throw fail('nom_indisponible', 'Impossible de trouver un nom libre.');
}
