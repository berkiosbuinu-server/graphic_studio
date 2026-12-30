/** 50 commandes système supplémentaires (v0.7.137) : réseau, système, sécurité, données, terminal, fichiers.
 *  Aucune commande n'exécute de shell ni de processus ; les fichiers restent confinés au workspace autorisé. */
import os from 'node:os';
import path from 'node:path';
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rmdir, stat, lstat, writeFile } from 'node:fs/promises';
import { MAX_TEXT_BYTES, boundedText, fail, intArg, longTextArg, textArg, within } from './system-command-support.mjs';
import { checkPort, localInterfaces, parseHttpUrl, readProxySettings, resolveHost, safeRequest } from './system-network.mjs';
import { executeBuiltInNetworkAdapter } from './network-adapters.mjs';
import { executeNativeHostNetworkAdapter } from './network-host-adapters.mjs';
import { executeConcurrencyCommand } from './concurrency-adapter.mjs';
import { SECURITY_ADVANCED_COMMANDS, executeSecurityAdvancedCommand, isAccountLocked } from './security-advanced.mjs';
import { PROJECT_BUILD_COMMANDS, executeProjectBuildCommand } from './project-build-commands.mjs';
import { KPARTAGE_COMMANDS, executeKPartageBridgeCommand } from './kpartage-commands.mjs';
import { KCONNECT_COMMANDS, executeKConnectBridgeCommand } from './kconnect-commands.mjs';
import { FTPLAB_COMMANDS, executeFtpLabBridgeCommand } from './ftplab-commands.mjs';

export const EXTRA_SYSTEM_COMMANDS = Object.freeze([
  'async-executer', 'await-resultat', 'promesse-creer', 'promesse-attendre', 'tache-lancer', 'tache-annuler', 'parallele-executer', 'verrou-acquerir', 'verrou-liberer', 'semaphore', 'atomique-incrementer', 'file-attente-creer', 'file-attente-ajouter', 'file-attente-traiter', 'evenement-emettre', 'evenement-ecouter', 'debounce', 'throttle',
  'reseau-connecte', 'reseau-url-accessible', 'reseau-latence', 'reseau-ip-locale', 'reseau-nom-hote', 'reseau-dns-resoudre', 'reseau-http-get',
  'reseau-http-post', 'reseau-telecharger', 'reseau-entetes', 'reseau-port-verifier', 'reseau-interface-lister', 'reseau-proxy-lire', 'reseau-statut',
  'systeme-demarrage', 'systeme-plateforme', 'systeme-modele-processeur', 'systeme-charge', 'systeme-memoire-utilisee', 'systeme-pid', 'systeme-version-runtime', 'systeme-separateur-chemin',
  'permission-verifier', 'secret-masquer', 'chaine-hachage', 'chaine-hmac', 'berkrypt-hasher', 'berkrypt-verifier', 'berkrypt-sel-generer', 'berkrypt-empreinte-valider', 'berkrypt-cout-lire', 'berkrypt-mise-a-jour-requise', 'mot-de-passe-hacher', 'mot-de-passe-verifier', 'mot-de-passe-hacher-pbkdf2', 'mot-de-passe-verifier-sans-erreur', 'empreinte-mot-de-passe-valider', 'empreinte-mot-de-passe-inspecter', 'mot-de-passe-mise-a-jour-requise', 'passo-algorithmes', 'passo-version', 'passo-utilisateur-enregistrer', 'passo-authentifier', 'passo-session-verifier', 'passo-session-revoquer', 'passo-mot-de-passe-changer', 'passo-sessions-purger', 'uuid-generer', 'session-id', 'nombre-aleatoire-securise',
  'chaine-encoder-hex', 'chaine-decoder-hex', 'chaine-encoder-url', 'chaine-decoder-url', 'terminal-valider-commande',
  'disque-lire-texte', 'disque-ecrire-texte', 'disque-lister', 'disque-creer-dossier', 'disque-supprimer-dossier', 'disque-compter-lignes', 'disque-modifie-le',
  'disque-est-vide', 'disque-lire-json', 'disque-ecrire-json', 'disque-premieres-lignes', 'disque-dernieres-lignes', 'disque-remplacer-texte',
  'disque-taille-dossier', 'disque-lister-recursif', 'fichier-comparer',
  'gps-position', 'gps-suivre', 'gps-distance', 'camera-ouvrir', 'video-enregistrer', 'scan-code-barres', 'scan-qr', 'nfc-lire', 'nfc-emettre', 'bluetooth-connecter', 'bluetooth-lire', 'usb-lire', 'imprimante-connecter', 'imprimante-imprimer', 'balance-lire', 'biometrie-verifier', 'vibrer', 'luminosite', 'orientation-ecran', 'notifications-locales-planifier', 'mode-avion-verifier',
  'etat-observer', 'etat-notifier', 'etat-derive', 'etat-persister', 'store-creer', 'store-dispatch', 'undo', 'redo', 'historique-annuler', 'http-post', 'http-put', 'http-delete', 'http-patch', 'http-entete', 'http-query-param', 'http-timeout', 'http-retry', 'http-backoff', 'graphql-requete', 'grpc-appeler', 'websocket-connecter', 'websocket-envoyer', 'websocket-fermer', 'sse-connecter', 'upload-fichier', 'download-fichier', 'oauth-obtenir-jeton', 'oauth-rafraichir', 'webhook-recevoir', 'webhook-lire', 'webhook-fermer', 'rate-limit-respecter',
  ...SECURITY_ADVANCED_COMMANDS,
  ...PROJECT_BUILD_COMMANDS,
  ...KPARTAGE_COMMANDS,
  ...KCONNECT_COMMANDS,
  ...FTPLAB_COMMANDS,
]);

/** Identifiant de session du Bridge : unique par démarrage, sans lien avec l'utilisateur ni la machine. */
export const SESSION_ID = randomUUID();
const MAX_DOWNLOAD_BYTES = 10 * 1024 * 1024;
const MAX_POST_BYTES = 256 * 1024;
const SAFE_PROGRAMS = new Set(['node', 'npm', 'npx', 'git', 'flutter', 'dart', 'python', 'python3', 'pip', 'berkios']);
const HASHES = new Set(['sha256', 'sha384', 'sha512']);
const STATE = new Map();
const STATE_HISTORY = [];
const STATE_REDO = [];
const STORE = new Map();
const HTTP_CONFIG = { timeoutMs: 10000, headers: {} };
const RATE_LIMITS = new Map();
const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const linesOf = (text) => { const lines = text.split(/\r\n|\r|\n/); if (lines.length && lines[lines.length - 1] === '') lines.pop(); return lines; };
const iso = (date) => date.toISOString();

function parseCommandLine(line) {
  const tokens = []; let current = ''; let quote = null; let started = false;
  for (const ch of line) {
    if (quote) { if (ch === quote) quote = null; else current += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; started = true; continue; }
    if (/\s/.test(ch)) { if (started || current) { tokens.push(current); current = ''; started = false; } continue; }
    current += ch;
  }
  if (quote) return null;
  if (started || current) tokens.push(current);
  return tokens;
}

async function walk(root, start, { limit, files = true, onFile }) {
  const stack = [start]; let seen = 0;
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      if (++seen > limit) throw fail('too_many_entries', `Plus de ${limit} éléments : opération refusée.`, 413);
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile() && files) await onFile(full);
    }
  }
}

let berkryptModulePromise;
async function getBerkrypt() {
  if (!berkryptModulePromise) berkryptModulePromise = import('../libraries-repo/berkrypt/src/index.mjs').then(m => m.berkrypt ?? m.default);
  return berkryptModulePromise;
}

let passoModulePromise;
async function getPasso() {
  if (!passoModulePromise) passoModulePromise = import('../libraries-repo/passo/src/index.mjs').then(m => m.passo ?? m.default);
  return passoModulePromise;
}

const PASSO_AUTH_STORES = new Map();
async function getPassoAuthStore(root) {
  const key = path.resolve(root);
  if (!PASSO_AUTH_STORES.has(key)) {
    const [{ default: PassoAuthStore }] = await Promise.all([import('../libraries-repo/passo/src/auth-store.mjs')]);
    const dir = path.join(key, '.berkios');
    await mkdir(dir, { recursive: true });
    PASSO_AUTH_STORES.set(key, new PassoAuthStore({ filename: path.join(dir, 'passo-auth.sqlite') }));
  }
  return PASSO_AUTH_STORES.get(key);
}

export async function executeExtraSystemCommand(command, args, { root, options = {} }) {
  const p = (value) => within(root, value);
  const a = (i, label) => textArg(args[i], label);
  const allowPrivate = options.allowPrivateNetwork === true;
  const net = { allowPrivate };
  if (['async-executer','await-resultat','promesse-creer','promesse-attendre','tache-lancer','tache-annuler','parallele-executer','verrou-acquerir','verrou-liberer','semaphore','atomique-incrementer','file-attente-creer','file-attente-ajouter','file-attente-traiter','evenement-emettre','evenement-ecouter','debounce','throttle'].includes(command)) {
    return await executeConcurrencyCommand(command, args);
  }
  if (SECURITY_ADVANCED_COMMANDS.includes(command)) return await executeSecurityAdvancedCommand(command, args, { root, options });
  if (PROJECT_BUILD_COMMANDS.includes(command)) return await executeProjectBuildCommand(command, args, { root, options });
  switch (command) {
    // ── Réseau ──
    case 'reseau-connecte': return { value: localInterfaces().some(i => !i.interne) };
    case 'reseau-url-accessible': {
      const url = a(0, 'adresse');
      try {
        let r = await safeRequest(url, { method: 'HEAD', discardBody: true, timeoutMs: 5000, ...net });
        if (r.status === 405 || r.status === 501) r = await safeRequest(url, { method: 'GET', discardBody: true, timeoutMs: 5000, ...net });
        return { value: r.status < 400, status: r.status };
      } catch (e) { if (['private_address_blocked', 'invalid_url'].includes(e.code)) throw e; return { value: false }; }
    }
    case 'reseau-latence': { const r = await safeRequest(a(0, 'adresse'), { method: 'HEAD', discardBody: true, timeoutMs: 5000, ...net }); return { value: r.elapsedMs, status: r.status }; }
    case 'reseau-ip-locale': return { value: localInterfaces().find(i => !i.interne && i.famille === 'IPv4')?.adresse ?? '' };
    case 'reseau-nom-hote': return { value: os.hostname() };
    case 'reseau-dns-resoudre': return { value: await resolveHost(a(0, 'nom d’hôte')) };
    case 'reseau-http-get': { const r = await safeRequest(a(0, 'adresse'), net); return { status: r.status, contentType: String(r.headers['content-type'] || ''), body: r.body.toString('utf8') }; }
    case 'reseau-http-post': {
      const body = longTextArg(args[1], 'Corps de requête', MAX_POST_BYTES);
      const contentType = args[2] === undefined ? 'text/plain; charset=utf-8' : a(2, 'type de contenu');
      if (!/^[\w.+-]+\/[\w.+-]+(;[^\r\n]*)?$/.test(contentType)) throw fail('invalid_argument', 'Type de contenu invalide.');
      const r = await safeRequest(a(0, 'adresse'), { method: 'POST', body, headers: { 'content-type': contentType, 'content-length': String(Buffer.byteLength(body)) }, ...net });
      return { status: r.status, contentType: String(r.headers['content-type'] || ''), body: r.body.toString('utf8') };
    }
    case 'reseau-telecharger': {
      parseHttpUrl(a(0, 'adresse'), allowPrivate); const file = p(a(1, 'chemin'));
      const r = await safeRequest(args[0], { maxBytes: MAX_DOWNLOAD_BYTES, timeoutMs: 20000, ...net });
      if (r.status < 200 || r.status > 299) throw fail('http_status', `Le serveur a répondu avec le statut ${r.status}.`, 502);
      await mkdir(path.dirname(file), { recursive: true });
      try { await writeFile(file, r.body, { flag: 'wx' }); } catch (e) { if (e.code === 'EEXIST') throw fail('file_exists', 'Le fichier de destination existe déjà (aucun écrasement).', 409); throw e; }
      return { downloaded: true, bytes: r.body.length, path: path.relative(root, file).split(path.sep).join('/') };
    }
    case 'reseau-entetes': {
      const r = await safeRequest(a(0, 'adresse'), { method: 'HEAD', discardBody: true, timeoutMs: 5000, ...net }); const headers = {};
      for (const [k, v] of Object.entries(r.headers)) if (k !== 'set-cookie') headers[k] = Array.isArray(v) ? v.join(', ') : String(v);
      return { status: r.status, value: headers };
    }
    case 'reseau-port-verifier': return { value: await checkPort(a(0, 'hôte'), intArg(args[1], 'port', 1, 65535), net) };
    case 'reseau-interface-lister': return { value: localInterfaces() };
    case 'reseau-proxy-lire': return { value: readProxySettings() };
    case 'reseau-statut': { const list = localInterfaces(); const external = list.filter(i => !i.interne); return { hostname: os.hostname(), connected: external.length > 0, interfaces: external.length, ipv4: external.find(i => i.famille === 'IPv4')?.adresse ?? '' }; }
    // ── Système ──
    case 'systeme-demarrage': return { value: iso(new Date(Date.now() - os.uptime() * 1000)) };
    case 'systeme-plateforme': return { value: process.platform };
    case 'systeme-modele-processeur': return { value: (os.cpus()[0]?.model ?? '').trim() };
    case 'systeme-charge': { const [m1, m5, m15] = os.loadavg(); return { value: { m1: round2(m1), m5: round2(m5), m15: round2(m15) } }; }
    case 'systeme-memoire-utilisee': return { value: round1((1 - os.freemem() / os.totalmem()) * 100) };
    case 'systeme-pid': return { value: process.pid };
    case 'systeme-version-runtime': return { value: process.version };
    case 'systeme-separateur-chemin': return { value: path.sep };
    // ── Sécurité, session, génération ──
    case 'permission-verifier': { const wanted = a(0, 'permission'); if (!/^[a-z][a-z0-9.]{1,63}$/.test(wanted)) throw fail('invalid_argument', 'Nom de permission invalide.'); return { value: Array.isArray(options.grantedPermissions) && options.grantedPermissions.includes(wanted) }; }
    case 'secret-masquer': {
      const text = a(0, 'secret'); const visible = args[1] === undefined ? 4 : intArg(args[1], 'nombre de caractères visibles', 0, 8);
      const chars = Array.from(text);
      return { value: chars.length > visible * 2 ? '*'.repeat(chars.length - visible) + chars.slice(chars.length - visible).join('') : '*'.repeat(chars.length) };
    }
    case 'chaine-hachage': { const algorithm = args[1] === undefined ? 'sha256' : a(1, 'algorithme').toLowerCase(); if (!HASHES.has(algorithm)) throw fail('invalid_algorithm', 'Algorithme autorisé : sha256, sha384, sha512.'); return { algorithm, value: createHash(algorithm).update(a(0, 'texte'), 'utf8').digest('hex') }; }
    case 'chaine-hmac': {
      const algorithm = args[2] === undefined ? 'sha256' : a(2, 'algorithme').toLowerCase(); if (!HASHES.has(algorithm)) throw fail('invalid_algorithm', 'Algorithme autorisé : sha256, sha384, sha512.');
      const key = a(1, 'clé'); if (!key) throw fail('invalid_argument', 'La clé est vide.');
      return { algorithm, value: createHmac(algorithm, key).update(a(0, 'texte'), 'utf8').digest('hex') };
    }
    case 'berkrypt-hasher': { const api = await getBerkrypt(); const cost = args[1] === undefined ? 12 : intArg(args[1], 'coût', 4, 15); return { value: await api.hash(a(0, 'mot de passe'), cost) }; }
    case 'berkrypt-verifier': return { value: await (await getBerkrypt()).checkpw(a(0, 'mot de passe'), a(1, 'empreinte')) };
    case 'berkrypt-sel-generer': { const cost = args[0] === undefined ? 12 : intArg(args[0], 'coût', 4, 15); return { value: (await getBerkrypt()).gensalt(cost) }; }
    case 'berkrypt-empreinte-valider': return { value: (await getBerkrypt()).validateHash(a(0, 'empreinte')) };
    case 'berkrypt-cout-lire': return { value: (await getBerkrypt()).getRounds(a(0, 'empreinte')) };
    case 'berkrypt-mise-a-jour-requise': { const cost = args[1] === undefined ? 12 : intArg(args[1], 'coût cible', 4, 15); return { value: (await getBerkrypt()).needsRehash(a(0, 'empreinte'), cost) }; }
    case 'mot-de-passe-hacher': { const api = await getPasso(); return { value: await api.hacher(a(0, 'mot de passe')) }; }
    case 'mot-de-passe-verifier': return { value: await (await getPasso()).verifier(a(0, 'mot de passe'), a(1, 'empreinte')) };
    case 'mot-de-passe-hacher-pbkdf2': return { value: await (await getPasso()).hacher(a(0, 'mot de passe'), { algorithm: 'pbkdf2-sha256' }) };
    case 'mot-de-passe-verifier-sans-erreur': return { value: await (await getPasso()).verifierSansErreur(a(0, 'mot de passe'), a(1, 'empreinte')) };
    case 'empreinte-mot-de-passe-valider': return { value: (await getPasso()).validerEmpreinte(a(0, 'empreinte')) };
    case 'empreinte-mot-de-passe-inspecter': return { value: (await getPasso()).inspecter(a(0, 'empreinte')) };
    case 'mot-de-passe-mise-a-jour-requise': return { value: (await getPasso()).besoinMiseAJour(a(0, 'empreinte')) };
    case 'passo-algorithmes': return { value: (await getPasso()).algorithmes() };
    case 'passo-version': return { value: (await getPasso()).version };
    case 'passo-utilisateur-enregistrer': return { value: await (await getPassoAuthStore(root)).enregistrer(a(0, 'identifiant'), a(1, 'mot de passe')) };
    case 'passo-authentifier': if (isAccountLocked(root, a(0, 'identifiant'))) return { value: { ok: false, message: 'Identifiants incorrects ou accès temporairement limité.' } };
      return { value: await (await getPassoAuthStore(root)).authentifier(a(0, 'identifiant'), a(1, 'mot de passe'), { ip: options.clientIp ?? 'unknown' }) };
    case 'passo-session-verifier': return { value: (await getPassoAuthStore(root)).verifierSession(a(0, 'jeton')) };
    case 'passo-mot-de-passe-changer': if (isAccountLocked(root, a(0, 'identifiant'))) return { value: { ok: false, message: 'Identifiants incorrects ou accès temporairement limité.' } };
      return { value: await (await getPassoAuthStore(root)).changerMotDePasse(a(0, 'identifiant'), a(1, 'ancien mot de passe'), a(2, 'nouveau mot de passe'), { ip: options.clientIp ?? 'unknown' }) };
    case 'passo-sessions-purger': return { value: (await getPassoAuthStore(root)).purgerSessions() };
    case 'passo-session-revoquer': return { value: (await getPassoAuthStore(root)).revoquerSession(a(0, 'jeton')) };
    case 'uuid-generer': return { value: randomUUID() };
    case 'session-id': return { value: SESSION_ID };
    case 'nombre-aleatoire-securise': {
      const min = intArg(args[0], 'minimum', -(2 ** 47), 2 ** 47), max = intArg(args[1], 'maximum', -(2 ** 47), 2 ** 47);
      if (min >= max) throw fail('invalid_range', 'Le minimum doit être inférieur au maximum.'); return { value: randomInt(min, max + 1) };
    }
    // ── Données ──
    case 'chaine-encoder-hex': return { value: Buffer.from(a(0, 'texte'), 'utf8').toString('hex') };
    case 'chaine-decoder-hex': {
      const hex = a(0, 'hexadécimal'); if (!/^(?:[0-9a-fA-F]{2})*$/.test(hex)) throw fail('invalid_hex', 'Chaîne hexadécimale invalide.');
      try { return { value: new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(hex, 'hex')) }; } catch { throw fail('invalid_utf8', 'Les octets ne forment pas un texte UTF-8 valide.'); }
    }
    case 'chaine-encoder-url': return { value: encodeURIComponent(a(0, 'texte')) };
    case 'chaine-decoder-url': try { return { value: decodeURIComponent(a(0, 'texte')) }; } catch { throw fail('invalid_url_encoding', 'Encodage d’adresse invalide.'); }
    case 'terminal-valider-commande': {
      const line = a(0, 'commande');
      if (/[\u0000-\u0008\u000a-\u001f]/.test(line)) return { value: false, valid: false, allowed: false, reason: 'control_character' };
      const forbidden = /[;&|<>`$(){}\\]/.exec(line);
      if (forbidden) return { value: false, valid: false, allowed: false, reason: 'forbidden_character', character: forbidden[0] };
      const tokens = parseCommandLine(line);
      if (!tokens) return { value: false, valid: false, allowed: false, reason: 'unterminated_quote' };
      if (!tokens.length) return { value: false, valid: false, allowed: false, reason: 'empty_command' };
      const program = path.basename(tokens[0]).toLowerCase().replace(/\.(exe|cmd|bat)$/, ''); const allowed = !tokens[0].includes('/') && SAFE_PROGRAMS.has(program);
      return { value: allowed, valid: true, allowed, program, args: tokens.slice(1), ...(allowed ? {} : { reason: 'program_not_allowed' }) };
    }
    // ── Fichiers (workspace confiné) ──
    case 'disque-lire-texte': return { value: await boundedText(p(a(0, 'chemin'))) };
    case 'disque-ecrire-texte': {
      const file = p(a(0, 'chemin')), content = longTextArg(args[1], 'Texte', MAX_TEXT_BYTES);
      await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, content, 'utf8'); return { written: true, bytes: Buffer.byteLength(content) };
    }
    case 'disque-lister': {
      const entries = (await readdir(p(args[0] === undefined ? '.' : a(0, 'dossier')), { withFileTypes: true })).map(e => e.name + (e.isDirectory() ? '/' : '')).sort();
      return { value: entries.slice(0, 1000), truncated: entries.length > 1000 };
    }
    case 'disque-creer-dossier': await mkdir(p(a(0, 'chemin')), { recursive: true }); return { created: true };
    case 'disque-supprimer-dossier': {
      const dir = p(a(0, 'chemin')); if (dir === root) throw fail('root_protected', 'Le dossier racine ne peut pas être supprimé.', 403);
      const s = await lstat(dir); if (!s.isDirectory()) throw fail('not_a_directory', 'Cette commande supprime uniquement des dossiers.');
      try { await rmdir(dir); } catch (e) { if (e.code === 'ENOTEMPTY' || e.code === 'EEXIST') throw fail('directory_not_empty', 'Le dossier n’est pas vide.', 409); throw e; }
      return { deleted: true };
    }
    case 'disque-compter-lignes': return { value: linesOf(await boundedText(p(a(0, 'chemin')))).length };
    case 'disque-modifie-le': return { value: iso((await stat(p(a(0, 'chemin')))).mtime) };
    case 'disque-est-vide': { const target = p(a(0, 'chemin')); const s = await stat(target); return { value: s.isDirectory() ? (await readdir(target)).length === 0 : s.size === 0 }; }
    case 'disque-lire-json': { const text = await boundedText(p(a(0, 'chemin'))); try { return { value: JSON.parse(text) }; } catch { throw fail('invalid_json', 'Le fichier ne contient pas un JSON valide.', 422); } }
    case 'disque-ecrire-json': {
      const file = p(a(0, 'chemin')); const text = JSON.stringify(args[1], null, 2);
      if (text === undefined) throw fail('invalid_argument', 'La valeur à écrire n’est pas sérialisable en JSON.');
      if (Buffer.byteLength(text) > MAX_TEXT_BYTES) throw fail('file_too_large', 'JSON trop volumineux.', 413);
      await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, `${text}\n`, 'utf8'); return { written: true, bytes: Buffer.byteLength(text) + 1 };
    }
    case 'disque-premieres-lignes': return { value: linesOf(await boundedText(p(a(0, 'chemin')))).slice(0, intArg(args[1], 'nombre de lignes', 1, 1000)) };
    case 'disque-dernieres-lignes': return { value: linesOf(await boundedText(p(a(0, 'chemin')))).slice(-intArg(args[1], 'nombre de lignes', 1, 1000)) };
    case 'disque-remplacer-texte': {
      const file = p(a(0, 'chemin')), search = a(1, 'texte cherché'), replacement = a(2, 'remplacement'); if (!search) throw fail('invalid_argument', 'Le texte cherché est vide.');
      const parts = (await boundedText(file)).split(search); const next = parts.join(replacement);
      if (Buffer.byteLength(next) > MAX_TEXT_BYTES) throw fail('file_too_large', 'Résultat trop volumineux.', 413);
      if (parts.length > 1) await writeFile(file, next, 'utf8'); return { replaced: parts.length - 1 };
    }
    case 'disque-taille-dossier': {
      const dir = p(args[0] === undefined ? '.' : a(0, 'dossier')); let total = 0;
      await walk(root, dir, { limit: 10000, onFile: async (file) => { total += (await lstat(file)).size; } }); return { value: total };
    }
    case 'disque-lister-recursif': {
      const dir = p(args[0] === undefined ? '.' : a(0, 'dossier')); const found = [];
      await walk(root, dir, { limit: 10000, onFile: async (file) => { found.push(path.relative(dir, file).split(path.sep).join('/')); } }); found.sort();
      return { value: found.slice(0, 2000), truncated: found.length > 2000 };
    }
    case 'fichier-comparer': {
      const hash = async (file) => { const s = await stat(file); if (!s.isFile() || s.size > MAX_DOWNLOAD_BYTES) throw fail('file_too_large', 'Chaque fichier doit faire 10 Mio maximum.', 413); return createHash('sha256').update(await readFile(file)).digest('hex'); };
      const [x, y] = [await hash(p(a(0, 'premier chemin'))), await hash(p(a(1, 'second chemin')))]; return { value: x === y, algorithm: 'sha256' };
    }
    // Appareil & capteurs : délégation explicite à l'adaptateur natif fourni par l'hôte.
    // Le Bridge serveur ne simule jamais un GPS, une caméra ou un périphérique physique.
    case 'gps-position': case 'gps-suivre': case 'gps-distance':
    case 'camera-ouvrir': case 'photo-prendre': case 'video-enregistrer':
    case 'scan-code-barres': case 'scan-qr': case 'nfc-lire': case 'nfc-emettre':
    case 'bluetooth-connecter': case 'bluetooth-lire': case 'usb-lire':
    case 'imprimante-connecter': case 'imprimante-imprimer': case 'balance-lire':
    case 'biometrie-verifier': case 'vibrer': case 'luminosite': case 'orientation-ecran':
    case 'notifications-locales-planifier': case 'mode-avion-verifier': {
      const adapter = options.deviceAdapter;
      if (typeof adapter !== 'function') {
        throw fail('device_adapter_unavailable',
          `La commande ${command} nécessite un adaptateur natif Android/iOS autorisé.`, 501);
      }
      const result = await adapter(command, args);
      return result === undefined ? { ok: true } : result;
    }
    // ── Gestion d’état et réactivité ──
    case 'etat-observer': { const key = a(0, 'clé'); const item = STATE.get(key); return { key, value: item?.value ?? null, revision: item?.revision ?? 0, exists: STATE.has(key) }; }
    case 'etat-notifier': { const key = a(0, 'clé'); const previous = STATE.get(key); STATE_HISTORY.push({ key, previous: previous ? structuredClone(previous) : null, next: { value: args[1], revision: (previous?.revision ?? 0) + 1 } }); STATE_REDO.length = 0; const next = { value: args[1], revision: (previous?.revision ?? 0) + 1 }; STATE.set(key, next); return { key, ...next }; }
    case 'etat-derive': { const key = a(0, 'clé'), op = a(1, 'opération'); const sources = Array.isArray(args[2]) ? args[2].map(String) : [String(args[2] ?? '')]; const values = sources.map(k => STATE.get(k)?.value); let value; if (op === 'somme') value = values.reduce((n,v)=>n+Number(v||0),0); else if (op === 'concatener') value = values.map(v=>v ?? '').join(''); else if (op === 'et') value = values.every(Boolean); else if (op === 'ou') value = values.some(Boolean); else if (op === 'egal') value = values.every(v=>JSON.stringify(v)===JSON.stringify(values[0])); else throw fail('invalid_operation','Opération autorisée : somme, concatener, et, ou, egal.'); STATE.set(key,{value,revision:(STATE.get(key)?.revision??0)+1,derivedFrom:sources}); return {key,value,sources}; }
    case 'etat-persister': { const key = a(0,'clé'); const mode = args[1] === undefined ? 'sauver' : a(1,'mode'); const file = p('.berkios-state.json'); let data = {}; try { data = JSON.parse(await readFile(file,'utf8')); } catch (e) { if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e; } if (mode === 'charger') { if (Object.hasOwn(data,key)) STATE.set(key,{value:data[key],revision:(STATE.get(key)?.revision??0)+1}); return {key,loaded:Object.hasOwn(data,key),value:data[key]??null}; } if (mode !== 'sauver') throw fail('invalid_argument','Mode attendu : sauver ou charger.'); if (!STATE.has(key)) throw fail('state_not_found',`État inconnu : ${key}`,404); data[key]=STATE.get(key).value; await writeFile(file,JSON.stringify(data,null,2),'utf8'); return {key,persisted:true}; }
    case 'store-creer': { const name=a(0,'nom du store'); if(STORE.has(name)) throw fail('store_exists',`Le store ${name} existe déjà.`,409); const state=args[1]??{}; if(!state||typeof state!=='object'||Array.isArray(state)) throw fail('invalid_argument','L’état initial doit être un objet JSON.'); STORE.set(name,structuredClone(state)); return {name,state:STORE.get(name)}; }
    case 'store-dispatch': { const name=a(0,'nom du store'); if(!STORE.has(name)) throw fail('store_not_found',`Store inconnu : ${name}`,404); const action=args[1]; if(!action||typeof action!=='object'||typeof action.type!=='string') throw fail('invalid_argument','Action attendue : objet avec type.'); const old=STORE.get(name), next=structuredClone(old); if(action.type==='set'&&typeof action.key==='string') next[action.key]=action.value; else if(action.type==='increment'&&typeof action.key==='string') next[action.key]=Number(next[action.key]??0)+Number(action.amount??1); else if(action.type==='merge'&&action.payload&&typeof action.payload==='object'&&!Array.isArray(action.payload)) Object.assign(next,action.payload); else if(action.type==='delete'&&typeof action.key==='string') delete next[action.key]; else throw fail('invalid_action','Actions autorisées : set, increment, merge, delete.'); STATE_HISTORY.push({store:name,previous:old,next}); STATE_REDO.length=0; STORE.set(name,next); return {name,state:next}; }
    case 'undo': case 'historique-annuler': { const h=STATE_HISTORY.pop(); if(!h) return {undone:false}; STATE_REDO.push(h); if(h.store) STORE.set(h.store,structuredClone(h.previous)); else if(h.previous===null) STATE.delete(h.key); else STATE.set(h.key,structuredClone(h.previous)); return {undone:true}; }
    case 'redo': { const h=STATE_REDO.pop(); if(!h) return {redone:false}; STATE_HISTORY.push(h); if(h.store) STORE.set(h.store,structuredClone(h.next)); else STATE.set(h.key,structuredClone(h.next)); return {redone:true}; }
    // ── HTTP avancé ──
    case 'http-timeout': { HTTP_CONFIG.timeoutMs=intArg(args[0],'délai',1,120000); return {timeoutMs:HTTP_CONFIG.timeoutMs}; }
    case 'http-entete': { const name=a(0,'nom d’en-tête'), value=a(1,'valeur'); if(!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)||/[\r\n]/.test(value)) throw fail('invalid_argument','En-tête HTTP invalide.'); HTTP_CONFIG.headers[name.toLowerCase()]=value; return {configured:true,name:name.toLowerCase()}; }
    case 'http-query-param': { const url=parseHttpUrl(a(0,'URL'),allowPrivate); url.searchParams.set(a(1,'nom'),a(2,'valeur')); return {value:url.toString()}; }
    case 'http-backoff': { const attempt=intArg(args[0],'tentative',0,20), base=args[1]===undefined?250:intArg(args[1],'base',1,60000), max=args[2]===undefined?30000:intArg(args[2],'maximum',1,120000); return {value:Math.min(max,base*(2**attempt))}; }
    case 'http-post': case 'http-put': case 'http-patch': case 'http-delete': {
      const method=command.slice(5).toUpperCase(), url=a(0,'URL'); const body=method==='DELETE'?undefined:longTextArg(args[1],'Corps HTTP',MAX_POST_BYTES); let extra={}; const opt=args[method==='DELETE'?1:2]; if(opt&&typeof opt==='object'&&!Array.isArray(opt)) extra=opt; const headers={...HTTP_CONFIG.headers,...(extra.headers||{})}; if(body!==undefined&&!headers['content-type']) headers['content-type']='application/json'; const r=await safeRequest(url,{method,body,headers,timeoutMs:Math.min(HTTP_CONFIG.timeoutMs,extra.timeoutMs||HTTP_CONFIG.timeoutMs),...net}); return {status:r.status,contentType:String(r.headers['content-type']||''),body:r.body.toString('utf8')};
    }
    case 'graphql-requete': { const url=a(0,'URL'), query=a(1,'requête GraphQL'); const body=JSON.stringify({query,variables:args[2]??{}}); const r=await safeRequest(url,{method:'POST',body,headers:{...HTTP_CONFIG.headers,'content-type':'application/json'},timeoutMs:HTTP_CONFIG.timeoutMs,...net}); let data; try{data=JSON.parse(r.body.toString('utf8'));}catch{data={raw:r.body.toString('utf8')}} return {status:r.status,...data}; }
    case 'rate-limit-respecter': { const key=a(0,'clé'), limit=intArg(args[1],'limite',1,100000), windowMs=intArg(args[2],'fenêtre',1,3600000), now=Date.now(), timestamps=(RATE_LIMITS.get(key)||[]).filter(t=>now-t<windowMs); if(timestamps.length>=limit) return {allowed:false,retryAfterMs:Math.max(0,windowMs-(now-timestamps[0]))}; timestamps.push(now); RATE_LIMITS.set(key,timestamps); return {allowed:true,remaining:limit-timestamps.length}; }
    // Protocoles et transferts avancés : ils nécessitent une implémentation native ou un service de confiance.
    case 'http-retry': case 'grpc-appeler': case 'websocket-connecter': case 'websocket-envoyer': case 'websocket-fermer': case 'sse-connecter': case 'upload-fichier': case 'download-fichier': case 'oauth-obtenir-jeton': case 'oauth-rafraichir': case 'webhook-recevoir': case 'webhook-lire': case 'webhook-fermer': {
      // L’hôte peut remplacer les adaptateurs intégrés; les transferts HTTP sûrs ont un fallback natif.
      if (typeof options.networkAdapter === 'function') return await options.networkAdapter(command,args,{timeoutMs:HTTP_CONFIG.timeoutMs,headers:{...HTTP_CONFIG.headers}});
      const nativeHost = await executeNativeHostNetworkAdapter(command, args, { root, options, timeoutMs: HTTP_CONFIG.timeoutMs, headers: { ...HTTP_CONFIG.headers } });
      if (nativeHost !== null) return nativeHost;
      const builtIn = await executeBuiltInNetworkAdapter(command,args,{root,options,timeoutMs:HTTP_CONFIG.timeoutMs,headers:{...HTTP_CONFIG.headers}});
      if (builtIn !== null) return builtIn;
      throw fail('network_adapter_unavailable',`La commande ${command} nécessite un adaptateur réseau de l’hôte.`,501);
    }
    default:
      if (KPARTAGE_COMMANDS.includes(command)) return executeKPartageBridgeCommand(command, args, { root, options });
      if (KCONNECT_COMMANDS.includes(command)) return executeKConnectBridgeCommand(command, args, { root, options });
      if (FTPLAB_COMMANDS.includes(command)) return executeFtpLabBridgeCommand(command, args, { root, options });
      throw fail('command_unavailable', `Commande système non activée : ${String(command).slice(0, 80)}`, 501);
  }
}
