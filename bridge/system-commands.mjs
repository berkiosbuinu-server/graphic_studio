/** Commandes système sûres du Bridge BERKIOS. Aucun shell ni code fourni par le projet n'est exécuté. */
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { access, copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile, appendFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { MAX_TEXT_BYTES, boundedText, fail, textArg, within } from './system-command-support.mjs';
import { EXTRA_SYSTEM_COMMANDS, executeExtraSystemCommand } from './system-commands-extra.mjs';
import { DATA_MEDIA_SQL_COMMANDS, tableauCreer, tableauLigne, tableauColonne, tableauTrierParColonne, tableauFiltrer, tableauAgreger, tableauPivoter, stockageCommande, sqlCommande, mediaCommande } from './data-media-sql-commands.mjs';

async function ensureRoot(root) { await mkdir(root, { recursive: true }); return await import('node:fs/promises').then(fs => fs.realpath(root)); }
export const SYSTEM_COMMANDS = Object.freeze([...[
  'disque-existe','disque-type','disque-taille','disque-copier','disque-deplacer','disque-renommer','disque-supprimer-fichier','disque-lire-lignes','disque-ecrire-lignes','disque-ajouter-texte','disque-rechercher','disque-filtrer-extension','disque-compter-fichiers','disque-creer-fichier','disque-vider-fichier',
  'systeme-nom','systeme-version','systeme-architecture','systeme-utilisateur','systeme-langue','systeme-fuseau-horaire','systeme-repertoire','systeme-temporaire','systeme-variable-lire','systeme-memoire','systeme-processeurs','systeme-uptime','systeme-date-heure',
  'fichier-hachage','fichier-checksum','chaine-encoder-base64','chaine-decoder-base64','secret-generer','chemin-normaliser','chemin-securise'
], ...EXTRA_SYSTEM_COMMANDS, ...DATA_MEDIA_SQL_COMMANDS]);

export async function executeSystemCommand(command, args = [], options = {}) {
  if (!SYSTEM_COMMANDS.includes(command)) throw fail('command_unavailable', `Commande système non activée : ${String(command).slice(0, 80)}`, 501);
  if (!Array.isArray(args) || args.length > 8) throw fail('invalid_arguments', 'Fournissez une liste de 0 à 8 arguments.');
  const root = await ensureRoot(path.resolve(options.root || path.join(path.dirname(new URL(import.meta.url).pathname), 'output', 'system-workspace')));
  const p = value => within(root, value);
  const a = (i, label) => textArg(args[i], label);
  if (DATA_MEDIA_SQL_COMMANDS.includes(command)) {
    const data = args[0];
    switch (command) {
      case 'tableau-creer': return { value: tableauCreer(data ?? []) };
      case 'tableau-ligne': return { value: tableauLigne(args[0] ?? [], args[1]) };
      case 'tableau-colonne': return { value: tableauColonne(args[0] ?? [], args[1], args[2] ?? null) };
      case 'tableau-trier-par-colonne': return { value: tableauTrierParColonne(args[0] ?? [], args[1], args[2] ?? 'asc') };
      case 'tableau-filtrer': return { value: tableauFiltrer(args[0] ?? [], args[1], args[2], args[3]) };
      case 'tableau-agreger': return { value: tableauAgreger(args[0] ?? [], args[1], args[2] ?? {}) };
      case 'tableau-pivoter': return { value: tableauPivoter(args[0] ?? [], args[1] ?? {}) };
      case 'stocker': case 'charger': case 'oublier': return await stockageCommande(command, args[0], args[1], options.storage);
      case 'sql-executer': case 'sql-lire': case 'sql-inserer': case 'sql-mettre-a-jour': case 'sql-supprimer': case 'sql-transaction': case 'sql-requete-parametree': return await sqlCommande(command, args, options.db);
      default: return await mediaCommande(command, args, options.media);
    }
  }
  switch (command) {
    case 'disque-existe': { try { await access(p(a(0, 'chemin')), constants.F_OK); return { value: true }; } catch (e) { if (e.code === 'ENOENT') return { value: false }; throw e; } }
    case 'disque-type': { const s = await stat(p(a(0, 'chemin'))); return { value: s.isDirectory() ? 'dossier' : s.isFile() ? 'fichier' : 'autre' }; }
    case 'disque-taille': return { value: (await stat(p(a(0, 'chemin')))).size };
    case 'disque-copier': { const src = p(a(0, 'source')), dst = p(a(1, 'destination')); const s = await stat(src); if (!s.isFile()) throw fail('not_a_file', 'La source doit être un fichier.'); await mkdir(path.dirname(dst), { recursive: true }); await copyFile(src, dst, constants.COPYFILE_EXCL); return { copied: true, path: path.relative(root, dst) }; }
    case 'disque-deplacer': case 'disque-renommer': { const src = p(a(0, 'source')), dst = p(a(1, 'destination')); await mkdir(path.dirname(dst), { recursive: true }); await rename(src, dst); return { moved: true, path: path.relative(root, dst) }; }
    case 'disque-supprimer-fichier': { const file = p(a(0, 'chemin')); const s = await stat(file); if (!s.isFile()) throw fail('not_a_file', 'Cette commande supprime uniquement des fichiers.'); await rm(file); return { deleted: true }; }
    case 'disque-lire-lignes': return { value: (await boundedText(p(a(0, 'chemin')))).split(/\r?\n/) };
    case 'disque-ecrire-lignes': { const file = p(a(0, 'chemin')); const lines = args[1]; if (!Array.isArray(lines) || lines.length > 10000 || lines.some(x => typeof x !== 'string')) throw fail('invalid_lines', 'Le second argument doit être une liste de chaînes.'); const content = lines.join('\n'); if (Buffer.byteLength(content) > MAX_TEXT_BYTES) throw fail('file_too_large', 'Contenu trop volumineux.', 413); await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, content, { flag: 'wx' }); return { written: lines.length }; }
    case 'disque-ajouter-texte': { const file = p(a(0, 'chemin')), content = a(1, 'texte'); if (Buffer.byteLength(content) > MAX_TEXT_BYTES) throw fail('file_too_large', 'Texte trop volumineux.', 413); await mkdir(path.dirname(file), { recursive: true }); let size = 0; try { size = (await stat(file)).size; } catch (e) { if (e.code !== 'ENOENT') throw e; } if (size + Buffer.byteLength(content) > MAX_TEXT_BYTES) throw fail('file_too_large', 'Le fichier dépasserait 1 Mio.', 413); await appendFile(file, content, { flag: 'a' }); return { appended: true }; }
    case 'disque-rechercher': { const dir = p(a(0, 'dossier')), needle = a(1, 'texte').toLocaleLowerCase(); const entries = await readdir(dir, { withFileTypes: true }); const matches = []; for (const e of entries.slice(0, 500)) if (e.isFile()) { try { if ((await boundedText(path.join(dir, e.name))).toLocaleLowerCase().includes(needle)) matches.push(e.name); } catch {} } return { value: matches }; }
    case 'disque-filtrer-extension': { const dir = p(a(0, 'dossier')), ext = a(1, 'extension').toLowerCase(); return { value: (await readdir(dir, { withFileTypes: true })).filter(e => e.isFile() && path.extname(e.name).toLowerCase() === (ext.startsWith('.') ? ext : `.${ext}`)).map(e => e.name) }; }
    case 'disque-compter-fichiers': return { value: (await readdir(p(a(0, 'dossier')), { withFileTypes: true })).filter(e => e.isFile()).length };
    case 'disque-creer-fichier': { const file = p(a(0, 'chemin')); await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, args[1] === undefined ? '' : a(1, 'contenu'), { flag: 'wx' }); return { created: true }; }
    case 'disque-vider-fichier': { const file = p(a(0, 'chemin')); const s = await stat(file); if (!s.isFile()) throw fail('not_a_file', 'Cette commande concerne uniquement les fichiers.'); await writeFile(file, ''); return { emptied: true }; }
    case 'systeme-nom': return { value: os.type() };
    case 'systeme-version': return { value: os.release() };
    case 'systeme-architecture': return { value: os.arch() };
    case 'systeme-utilisateur': return { value: os.userInfo().username };
    case 'systeme-langue': return { value: process.env.LANG || process.env.LANGUAGE || process.env.LC_ALL || (process.platform === 'win32' ? 'fr-FR' : 'C') };
    case 'systeme-fuseau-horaire': return { value: Intl.DateTimeFormat().resolvedOptions().timeZone };
    case 'systeme-repertoire': return { value: root };
    case 'systeme-temporaire': return { value: os.tmpdir() };
    case 'systeme-variable-lire': { const key = a(0, 'nom de variable'); if (!/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(key)) throw fail('invalid_env_name', 'Nom de variable invalide.'); if (/TOKEN|SECRET|PASSWORD|KEY|CREDENTIAL/i.test(key)) throw fail('sensitive_env_blocked', 'La lecture de variables sensibles est interdite.', 403); return { value: process.env[key] ?? null }; }
    case 'systeme-memoire': return { total: os.totalmem(), libre: os.freemem() };
    case 'systeme-processeurs': return { value: os.cpus().length };
    case 'systeme-uptime': return { value: os.uptime() };
    case 'systeme-date-heure': return { value: new Date().toISOString() };
    case 'fichier-hachage': case 'fichier-checksum': { const file = p(a(0, 'chemin')); const s = await stat(file); if (!s.isFile() || s.size > 10 * 1024 * 1024) throw fail('file_too_large', 'Le fichier doit faire 10 Mio maximum.', 413); return { algorithm: 'sha256', value: createHash('sha256').update(await readFile(file)).digest('hex') }; }
    case 'chaine-encoder-base64': return { value: Buffer.from(a(0, 'texte'), 'utf8').toString('base64') };
    case 'chaine-decoder-base64': { const input = a(0, 'base64'); if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(input)) throw fail('invalid_base64', 'Chaîne Base64 invalide.'); return { value: Buffer.from(input, 'base64').toString('utf8') }; }
    case 'secret-generer': { const n = args[0] === undefined ? 32 : Number(args[0]); if (!Number.isInteger(n) || n < 16 || n > 128) throw fail('invalid_length', 'La longueur doit être comprise entre 16 et 128 octets.'); return { value: randomBytes(n).toString('base64url') }; }
    case 'chemin-normaliser': { const input = a(0, 'chemin'); return { value: path.normalize(input).replaceAll('\\', '/') }; }
    case 'chemin-securise': { const input = a(0, 'chemin'); try { return { value: path.relative(root, p(input)).split(path.sep).join('/') || '.' }; } catch (e) { if (e.code === 'path_outside_root') return { value: false }; throw e; } }
    default: return executeExtraSystemCommand(command, args, { root, options });
  }
}

export function systemCommandError(error) {
  return { status: error?.status || 400, body: { error: error?.code || 'system_command_failed', message: error?.message || 'Échec de la commande système.' } };
}
