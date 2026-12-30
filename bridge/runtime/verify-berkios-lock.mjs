#!/usr/bin/env node
// Vérification autonome du verrou des extensions dans un projet Flutter généré.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const root = process.cwd();
const fail = message => { console.error(`[BERKIOS LOCK] ERREUR : ${message}`); process.exitCode = 1; };
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

try {
  const lock = JSON.parse(await readFile(path.join(root, 'berkios.lock'), 'utf8'));
  if (lock?.format !== 'berkios-lock/1' || lock.target !== 'flutter' || !Array.isArray(lock.extensions) || !lock.dependencies || typeof lock.dependencies !== 'object' || Array.isArray(lock.dependencies) || !Array.isArray(lock.files)) {
    throw new Error('format berkios.lock invalide.');
  }
  const ids = new Set();
  const declaredDependencies = {};
  const declaredFiles = new Map();
  for (const file of lock.files) {
    if (!file || typeof file.path !== 'string' || file.path.length > 300 || path.isAbsolute(file.path) || /^[a-zA-Z]:/.test(file.path) || file.path.split(/[\\/]/).some(part => !part || part === '..' || part === '.') || !/^berkios-extensions\//.test(file.path) || !/^[0-9a-f]{64}$/.test(file.sha256)) throw new Error('fichier d’extension invalide dans berkios.lock.');
    if (declaredFiles.has(file.path)) throw new Error(`fichier dupliqué dans berkios.lock : ${file.path}`);
    declaredFiles.set(file.path, file.sha256);
  }
  for (const entry of lock.extensions) {
    if (!entry || !/^[a-z][a-z0-9._-]{1,79}$/.test(entry.id) || !/^\d+\.\d+\.\d+$/.test(entry.version) || !/^[0-9a-f]{64}$/.test(entry.sha256)) throw new Error('entrée d’extension invalide dans berkios.lock.');
    if (ids.has(entry.id)) throw new Error(`extension dupliquée dans berkios.lock : ${entry.id}`);
    ids.add(entry.id);
    const bytes = await readFile(path.join(root, 'berkios-extensions', entry.id, 'berkios-extension.json'));
    if (sha256(bytes) !== entry.sha256) throw new Error(`empreinte du manifeste modifiée : ${entry.id}`);
    const manifest = JSON.parse(bytes.toString('utf8'));
    if (manifest.format !== 'berkios-extension/1' || manifest.id !== entry.id || manifest.version !== entry.version) throw new Error(`identité/version du manifeste incohérente : ${entry.id}`);
    const adapterPath = manifest.targets?.flutter?.dartAdapterFile;
    if (adapterPath) {
      const relative = `berkios-extensions/${entry.id}/${String(adapterPath).replace(/\\/g, '/')}`;
      const expected = declaredFiles.get(relative);
      if (!expected) throw new Error(`adaptateur absent du verrou : ${entry.id}`);
      const adapterBytes = await readFile(path.join(root, relative));
      if (sha256(adapterBytes) !== expected) throw new Error(`empreinte de l’adaptateur modifiée : ${entry.id}`);
      declaredFiles.delete(relative);
    }
    const deps = manifest.targets?.flutter?.dependencies || {};
    for (const [name, range] of Object.entries(deps)) {
      if (declaredDependencies[name] && declaredDependencies[name] !== range) throw new Error(`conflit de dépendance dans les manifestes : ${name}`);
      declaredDependencies[name] = range;
    }
  }
  if (declaredFiles.size) throw new Error(`fichier verrouillé non déclaré par un adaptateur : ${[...declaredFiles.keys()].join(', ')}`);
  const lockDeps = Object.fromEntries(Object.entries(lock.dependencies).sort(([a], [b]) => a.localeCompare(b)));
  const manifestDeps = Object.fromEntries(Object.entries(declaredDependencies).sort(([a], [b]) => a.localeCompare(b)));
  if (JSON.stringify(lockDeps) !== JSON.stringify(manifestDeps)) throw new Error('les dépendances verrouillées ne correspondent plus aux manifestes d’extensions.');
  const pubspec = await readFile(path.join(root, 'pubspec.yaml'), 'utf8');
  for (const [name, range] of Object.entries(lock.dependencies)) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = pubspec.match(new RegExp(`^  ${escaped}:\\s*(.*?)\\s*$`, 'm'));
    if (!match || match[1] !== range) throw new Error(`pubspec.yaml ne respecte pas le verrou pour ${name} (${range}).`);
  }
  console.log(`[BERKIOS LOCK] OK : ${lock.extensions.length} extension(s), ${lock.files.length} fichier(s) d’adaptateur vérifié(s), ${Object.keys(lock.dependencies).length} dépendance(s), cible ${lock.target}.`);
} catch (error) {
  fail(error?.message || String(error));
}
