/** Sécurité applicative avancée (v0.7.192) : chiffrement AES-256-GCM, signatures, épinglage TLS, coffre de secrets, jetons JWT (HS256),
 *  sessions, CSRF, limitation de tentatives, verrouillage de compte, RBAC, journal d'audit chaîné et masquage de données personnelles.
 *  Node.js natif uniquement (node:crypto, node:tls). Les états en mémoire (sessions, verrous, limiteurs) sont propres au dossier de travail
 *  et perdus au redémarrage du Bridge ; le coffre et le journal d'audit sont des fichiers de `<workspace>/.berkios/`. */
import { createCipheriv, createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, generateKeyPair, randomBytes,
  scrypt as scryptCallback, sign as cryptoSign, timingSafeEqual, verify as cryptoVerify, constants as cryptoConstants } from 'node:crypto';
import { promisify } from 'node:util';
import dns from 'node:dns';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import { mkdir, open, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { fail, intArg, longTextArg, textArg, within } from './system-command-support.mjs';
import { isPrivateAddress } from './system-network.mjs';

const scrypt = promisify(scryptCallback);
const generateKeyPairAsync = promisify(generateKeyPair);

export const SECURITY_ADVANCED_COMMANDS = Object.freeze([
  'chiffrer-symetrique', 'dechiffrer-symetrique', 'signer-donnee', 'verifier-signature', 'cle-signature-generer', 'certificat-verifier',
  'secret-lire', 'secret-ecrire', 'jeton-generer', 'jeton-verifier', 'jeton-renouveler',
  'session-creer', 'session-detruire', 'session-verifier', 'csrf-generer', 'csrf-verifier',
  'limiter-tentatives', 'verrouiller-compte', 'role-verifier', 'audit-securite', 'masquer-donnee',
]);

const b64u = (buffer) => Buffer.from(buffer).toString('base64url');
const sha256Hex = (value) => createHash('sha256').update(value).digest('hex');
const safeEqual = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const pem = (value) => textArg(value, 'clé').replace(/\\n/g, '\n').trim();
const MIN_SECRET = 16;
const ROLE_RE = /^[\p{L}\p{N}_.:-]{1,64}$/u;
const NAME_RE = /^[\p{L}\p{N}_.:@-]{1,80}$/u;

/** État en mémoire par dossier de travail. */
const STATES = new Map();
function stateFor(root) {
  const key = path.resolve(root);
  if (!STATES.has(key)) STATES.set(key, { sessions: new Map(), locks: new Map(), limits: new Map(), queue: new Map() });
  return STATES.get(key);
}
const MAX_SESSIONS = 10000, MAX_LIMIT_KEYS = 50000, MAX_LOCKS = 10000;

/** Sérialise les écritures de fichier d'un même chemin (le coffre et l'audit sont lus puis réécrits). */
function serialized(state, file, task) {
  const previous = state.queue.get(file) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(task);
  state.queue.set(file, next);
  next.finally(() => { if (state.queue.get(file) === next) state.queue.delete(file); }).catch(() => {});
  return next;
}

// ── Chiffrement symétrique AES-256-GCM, clé dérivée d'une phrase secrète par scrypt ───────────────────────────────────────
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 96 * 1024 * 1024 };
const derive = (secret, salt) => scrypt(Buffer.from(secret, 'utf8'), salt, 32, SCRYPT);
function secretArg(value, label) {
  const secret = textArg(value, label);
  if (Buffer.byteLength(secret, 'utf8') < MIN_SECRET) throw fail('weak_secret', `${label} : ${MIN_SECRET} octets au minimum.`);
  return secret;
}
export async function chiffrer(plaintext, secret, aad = '') {
  const salt = randomBytes(16), iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', await derive(secret, salt), iv);
  if (aad) cipher.setAAD(Buffer.from(aad, 'utf8'));
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `bkx1.${b64u(salt)}.${b64u(iv)}.${b64u(cipher.getAuthTag())}.${b64u(data)}`;
}
export async function dechiffrer(blob, secret, aad = '') {
  const parts = typeof blob === 'string' ? blob.split('.') : [];
  if (parts.length !== 5 || parts[0] !== 'bkx1') throw fail('invalid_ciphertext', 'Texte chiffré invalide.');
  const [, salt, iv, tag, data] = parts.map((part, i) => (i === 0 ? part : Buffer.from(part, 'base64url')));
  if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16) throw fail('invalid_ciphertext', 'Texte chiffré invalide.');
  try {
    const decipher = createDecipheriv('aes-256-gcm', await derive(secret, salt), iv);
    if (aad) decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch { throw fail('decryption_failed', 'Déchiffrement impossible : clé incorrecte ou données altérées.'); }
}

// ── Signatures ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const SIGN_ALGORITHMS = ['hmac-sha256', 'hmac-sha512', 'rsa-pss-sha256', 'rsa-sha256', 'ecdsa-p256'];
function signAlgorithm(value) {
  const algorithm = value === undefined ? 'hmac-sha256' : textArg(value, 'algorithme').toLowerCase();
  if (!SIGN_ALGORITHMS.includes(algorithm)) throw fail('invalid_algorithm', `Algorithmes autorisés : ${SIGN_ALGORITHMS.join(', ')}.`);
  return algorithm;
}
function asymmetricKey(text, algorithm, usage) {
  let key;
  try { key = usage === 'sign' ? createPrivateKey(pem(text)) : createPublicKey(pem(text)); }
  catch { throw fail('invalid_key', usage === 'sign' ? 'Clé privée PEM invalide.' : 'Clé publique ou privée PEM invalide.'); }
  const type = key.asymmetricKeyType;
  if (algorithm === 'ecdsa-p256') {
    if (type !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw fail('invalid_key', 'ECDSA P-256 : clé EC prime256v1 attendue.');
  } else if (type !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) throw fail('invalid_key', 'RSA : clé d’au moins 2048 bits attendue.');
  return key;
}
const signOptions = (key, algorithm) => algorithm === 'rsa-pss-sha256'
  ? { key, padding: cryptoConstants.RSA_PKCS1_PSS_PADDING, saltLength: 32 }
  : algorithm === 'ecdsa-p256' ? { key, dsaEncoding: 'ieee-p1363' } : { key };
export function signer(data, keyText, algorithm) {
  if (algorithm.startsWith('hmac-')) return b64u(createHmac(algorithm.slice(5), secretArg(keyText, 'clé HMAC')).update(data, 'utf8').digest());
  return b64u(cryptoSign('sha256', Buffer.from(data, 'utf8'), signOptions(asymmetricKey(keyText, algorithm, 'sign'), algorithm)));
}
export function verifierSignature(data, signature, keyText, algorithm) {
  if (typeof signature !== 'string' || !/^[A-Za-z0-9_-]{1,2048}$/.test(signature)) return false;
  if (algorithm.startsWith('hmac-')) return safeEqual(signer(data, keyText, algorithm), signature);
  return cryptoVerify('sha256', Buffer.from(data, 'utf8'), signOptions(asymmetricKey(keyText, algorithm, 'verify'), algorithm), Buffer.from(signature, 'base64url'));
}

// ── Épinglage de certificat TLS ──────────────────────────────────────────────────────────────────────────────────────────
function pinnedLookup(allowPrivate) {
  return (hostname, options, callback) => {
    if (typeof options === 'function') { callback = options; options = {}; }
    dns.lookup(hostname, options, (error, address, family) => {
      if (error) return callback(error);
      const list = Array.isArray(address) ? address : [{ address, family }];
      if (!allowPrivate && list.some((item) => isPrivateAddress(item.address))) return callback(Object.assign(new Error('private'), { code: 'private_address_blocked' }));
      callback(null, address, family);
    });
  };
}
function parseTarget(raw, portArg) {
  const text = textArg(raw, 'adresse').trim();
  let url;
  try { url = new URL(text.includes('://') ? text : `https://${text}`); } catch { throw fail('invalid_url', 'Adresse invalide.'); }
  if (url.protocol !== 'https:') throw fail('invalid_url', 'Seules les adresses https sont acceptées.');
  if (url.username || url.password) throw fail('invalid_url', 'Les identifiants dans l’adresse sont interdits.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const port = portArg === undefined ? (url.port ? Number(url.port) : 443) : intArg(portArg, 'port', 1, 65535);
  return { host, port };
}
export function certificatVerifier(rawAddress, { pin, port, requireChain = true, allowPrivate = false, timeoutMs = 8000 } = {}) {
  const { host, port: targetPort } = parseTarget(rawAddress, port);
  if (!allowPrivate && net.isIP(host) && isPrivateAddress(host)) throw fail('private_address_blocked', 'Adresse locale ou privée refusée.', 403);
  let expected = null;
  if (pin !== undefined && pin !== '') {
    expected = String(pin).trim().toLowerCase().replace(/^sha-?256[:/]?/, '').replace(/[:\s]/g, '');
    if (!/^[0-9a-f]{64}$/.test(expected)) throw fail('invalid_fingerprint', 'Empreinte SHA-256 attendue (64 caractères hexadécimaux, séparateurs « : » acceptés).');
  }
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port: targetPort, servername: net.isIP(host) ? undefined : host, rejectUnauthorized: false, lookup: pinnedLookup(allowPrivate), minVersion: 'TLSv1.2' });
    const timer = setTimeout(() => { socket.destroy(); reject(fail('network_error', 'Délai dépassé pendant la connexion TLS.', 504)); }, timeoutMs);
    socket.once('secureConnect', () => {
      clearTimeout(timer);
      const cert = socket.getPeerCertificate();
      const fingerprint = cert?.raw ? sha256Hex(cert.raw) : '';
      const authorized = socket.authorized === true;
      const pinMatches = expected === null ? null : (fingerprint !== '' && safeEqual(fingerprint, expected));
      const result = {
        value: (requireChain ? authorized : true) && (pinMatches ?? true) && fingerprint !== '',
        chaineValide: authorized, erreurChaine: authorized ? null : String(socket.authorizationError ?? 'inconnue'),
        epingle: expected !== null, empreinteCorrespond: pinMatches, empreinte: fingerprint,
        sujet: cert?.subject?.CN ?? null, emetteur: cert?.issuer?.CN ?? null, valideDu: cert?.valid_from ?? null, valideJusqu: cert?.valid_to ?? null,
        protocole: socket.getProtocol(),
      };
      socket.end();
      resolve(result);
    });
    socket.once('error', (error) => {
      clearTimeout(timer); socket.destroy();
      reject(error?.code === 'private_address_blocked' ? fail('private_address_blocked', 'Adresse locale ou privée refusée.', 403) : fail('network_error', `Échec TLS : ${String(error?.code || error?.message || 'erreur').slice(0, 80)}`, 502));
    });
  });
}

// ── Coffre de secrets (fichier chiffré AES-256-GCM) ──────────────────────────────────────────────────────────────────────
const SECRET_NAME_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const MAX_SECRET_BYTES = 8 * 1024, MAX_VAULT_ENTRIES = 500;
function vaultKey(options) {
  const key = options?.vaultKey ?? process.env.BERKIOS_VAULT_KEY;
  if (typeof key !== 'string' || Buffer.byteLength(key, 'utf8') < 20) throw fail('vault_locked', 'Coffre verrouillé : définissez BERKIOS_VAULT_KEY (20 caractères minimum) dans l’environnement du Bridge.', 403);
  return key;
}
const vaultFile = (root) => within(root, path.join('.berkios', 'vault.json'));
async function readVault(root, key) {
  let raw;
  try { raw = JSON.parse(await readFile(vaultFile(root), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw fail('vault_corrupted', 'Coffre illisible.', 500); }
  if (raw?.format !== 'berkios-vault/1' || typeof raw.data !== 'string') throw fail('vault_corrupted', 'Coffre illisible.', 500);
  let entries;
  try { entries = JSON.parse(await dechiffrer(raw.data, key, 'berkios-vault/1')); } catch (e) { throw fail('vault_locked', 'Clé de coffre incorrecte ou coffre altéré.', 403); }
  return entries && typeof entries === 'object' && !Array.isArray(entries) ? entries : {};
}
async function writeVault(root, key, entries) {
  const file = vaultFile(root);
  await mkdir(path.dirname(file), { recursive: true });
  const body = JSON.stringify({ format: 'berkios-vault/1', data: await chiffrer(JSON.stringify(entries), key, 'berkios-vault/1') });
  const tmp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  await writeFile(tmp, body, { mode: 0o600 });
  await rename(tmp, file);
}

// ── Jetons JWT (HS256 uniquement ; l'algorithme « none » est toujours refusé) ──────────────────────────────────────────
const JWT_HEADER = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
const jwtSignature = (input, secret) => b64u(createHmac('sha256', secret).update(input).digest());
const jsonArg = (value, label) => {
  if (value && typeof value === 'object') return value;
  try { return JSON.parse(longTextArg(value, label, 64 * 1024)); } catch (e) { if (e.code) throw e; throw fail('invalid_argument', `${label} : JSON invalide.`); }
};
export function jetonGenerer(claims, secret, ttlSeconds = 3600, now = Date.now()) {
  if (!claims || typeof claims !== 'object' || Array.isArray(claims)) throw fail('invalid_argument', 'La charge du jeton doit être un objet JSON.');
  const iat = Math.floor(now / 1000);
  const payload = { ...claims, iat, exp: iat + ttlSeconds, jti: randomBytes(12).toString('base64url') };
  const input = `${JWT_HEADER}.${b64u(JSON.stringify(payload))}`;
  const token = `${input}.${jwtSignature(input, secret)}`;
  if (token.length > 4096) throw fail('token_too_large', 'Le jeton dépasserait 4096 caractères : réduisez la charge.');
  return { token, payload };
}
export function jetonVerifier(token, secret, now = Date.now()) {
  const invalid = (raison) => ({ valide: false, raison });
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return invalid('format');
  let header, payload;
  try { header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')); } catch { return invalid('format'); }
  if (header?.alg !== 'HS256' || header?.typ !== 'JWT') return invalid('algorithme');
  if (!safeEqual(jwtSignature(`${parts[0]}.${parts[1]}`, secret), parts[2])) return invalid('signature');
  const seconds = Math.floor(now / 1000);
  if (!Number.isFinite(payload?.exp) || payload.exp <= seconds) return invalid('expire');
  if (payload.nbf !== undefined && (!Number.isFinite(payload.nbf) || payload.nbf > seconds + 5)) return invalid('pas_encore_valide');
  return { valide: true, payload };
}

// ── Sessions applicatives, verrouillage, limitation ─────────────────────────────────────────────────────────────────────
const parseRoles = (value) => {
  if (value === undefined || value === '') return [];
  let list = value;
  if (typeof value === 'string') { const t = value.trim(); list = t.startsWith('[') ? jsonArg(t, 'rôles') : t.split(','); }
  if (!Array.isArray(list) || list.length > 32) throw fail('invalid_argument', 'Rôles : liste de 32 rôles maximum.');
  const roles = [...new Set(list.map((r) => String(r).trim()).filter(Boolean))];
  for (const role of roles) if (!ROLE_RE.test(role)) throw fail('invalid_argument', `Rôle invalide : « ${role.slice(0, 40)} ».`);
  return roles;
}
export function isAccountLocked(root, identifier, now = Date.now()) {
  const locks = stateFor(root).locks, key = String(identifier).trim().toLowerCase(), lock = locks.get(key);
  if (!lock) return false;
  if (lock.until <= now) { locks.delete(key); return false; }
  return true;
}
const findSession = (state, token, now) => {
  if (typeof token !== 'string' || token.length < 32 || token.length > 256) return null;
  const hash = sha256Hex(token), session = state.sessions.get(hash);
  if (!session) return null;
  if (session.expiresAt <= now) { state.sessions.delete(hash); return null; }
  return session;
};
function expandRoles(roles, hierarchy) {
  const out = new Set(), stack = [...roles];
  while (stack.length && out.size < 256) {
    const role = stack.pop();
    if (out.has(role)) continue;
    out.add(role);
    const inherited = hierarchy?.[role];
    if (Array.isArray(inherited)) for (const r of inherited) if (typeof r === 'string' && ROLE_RE.test(r)) stack.push(r);
  }
  return out;
}

// ── Masquage de données personnelles ─────────────────────────────────────────────────────────────────────────────────────
const luhn = (digits) => { let sum = 0, alt = false; for (let i = digits.length - 1; i >= 0; i--) { let n = Number(digits[i]); if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; } return sum % 10 === 0; };
const ibanOk = (value) => {
  const iban = value.replace(/\s/g, '').toUpperCase();
  if (iban.length < 15 || iban.length > 34) return false;
  const numeric = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0; for (const ch of numeric) rest = (rest * 10 + Number(ch)) % 97;
  return rest === 1;
};
const PII_RULES = [
  { type: 'jeton', label: '[JETON]', re: /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g },
  { type: 'secret', label: '[SECRET]', re: /\b(?:Bearer\s+[A-Za-z0-9._~+/=-]{16,}|(?:sk|pk|api|key|token|ghp|gho|xox[abp])[-_][A-Za-z0-9_-]{16,})/gi },
  { type: 'email', label: '[EMAIL]', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g },
  { type: 'iban', label: '[IBAN]', re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g, valid: ibanOk },
  { type: 'nir', label: '[NIR]', re: /\b[12] ?\d{2} ?(?:0[1-9]|1[0-2]|[2-9]\d) ?(?:\d{2}|2[AB]) ?\d{3} ?\d{3}(?: ?\d{2})?\b/g },
  { type: 'carte', label: '[CARTE]', re: /\b\d(?:[ -]?\d){12,18}\b/g, valid: (m) => { const d = m.replace(/\D/g, ''); return d.length >= 13 && d.length <= 19 && luhn(d); } },
  { type: 'ip', label: '[IP]', re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g },
  { type: 'telephone', label: '[TELEPHONE]', re: /(?<![\w.])(?:\+|00)?\d(?:[\d .()-]{6,18})\d(?![\w.])/g, valid: (m) => { const t = m.trim(); if (/^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(t) || /^\d{1,2}[-./]\d{1,2}[-./]\d{2,4}$/.test(t)) return false; const n = t.replace(/\D/g, '').length; return n >= 8 && n <= 15; } },
];
export function masquerDonnee(text, types) {
  const wanted = types ? new Set(types) : null;
  const counts = {}; let value = text;
  for (const rule of PII_RULES) {
    if (wanted && !wanted.has(rule.type)) continue;
    value = value.replace(rule.re, (match) => { if (rule.valid && !rule.valid(match)) return match; counts[rule.type] = (counts[rule.type] ?? 0) + 1; return rule.label; });
  }
  return { value, masques: counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}
const SENSITIVE_KEY = /pass(word|wd)?|secret|token|jeton|cle|key|authorization|cookie|mot.?de.?passe|iban|carte|card/i;
function redactDeep(value, depth = 0) {
  if (depth > 6) return '[TRONQUE]';
  if (typeof value === 'string') return masquerDonnee(value).value;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redactDeep(v, depth + 1));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).slice(0, 50).map(([k, v]) => [k, SENSITIVE_KEY.test(k) ? '[MASQUE]' : redactDeep(v, depth + 1)]));
  return value;
}

// ── Journal d'audit chaîné (JSON Lines, chaque entrée contient l'empreinte de la précédente) ────────────────────────────
const AUDIT_LEVELS = ['info', 'warn', 'alert', 'critical'];
const MAX_AUDIT_BYTES = 5 * 1024 * 1024, GENESIS = '0'.repeat(64);
const auditFile = (root) => within(root, path.join('.berkios', 'audit-securite.jsonl'));
const entryHash = (entry) => sha256Hex(JSON.stringify([entry.n, entry.t, entry.niveau, entry.evenement, entry.details ?? null, entry.prev]));
async function auditTail(file) {
  let handle;
  try { handle = await open(file, 'r'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  try {
    const { size } = await handle.stat();
    if (size === 0) return null;
    if (size > MAX_AUDIT_BYTES) throw fail('audit_full', 'Journal d’audit plein (5 Mio) : archivez-le avant de continuer.', 507);
    const length = Math.min(size, 16384), buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, size - length);
    const lines = buffer.toString('utf8').split('\n').filter(Boolean);
    return JSON.parse(lines[lines.length - 1]);
  } finally { await handle.close(); }
}
async function auditEntries(file) {
  let info;
  try { info = await stat(file); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  if (info.size > MAX_AUDIT_BYTES) throw fail('audit_full', 'Journal d’audit plein (5 Mio) : archivez-le avant de continuer.', 507);
  return (await readFile(file, 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line));
}
export function auditVerifier(entries) {
  let prev = GENESIS;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.n !== i + 1 || e.prev !== prev || e.hash !== entryHash(e)) return { value: false, entrees: entries.length, premiereErreur: i + 1 };
    prev = e.hash;
  }
  return { value: true, entrees: entries.length, premiereErreur: null };
}

// ── Exécution ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function executeSecurityAdvancedCommand(command, args, { root, options = {} } = {}) {
  const a = (i, label) => textArg(args[i], label);
  const opt = (i, label) => (args[i] === undefined || args[i] === '' ? undefined : a(i, label));
  const state = stateFor(root);
  const now = Date.now();
  switch (command) {
    case 'chiffrer-symetrique': {
      const text = longTextArg(args[0], 'texte', 256 * 1024), secret = secretArg(args[1], 'clé');
      return { value: await chiffrer(text, secret, opt(2, 'contexte') ?? ''), algorithme: 'aes-256-gcm+scrypt' };
    }
    case 'dechiffrer-symetrique': return { value: await dechiffrer(longTextArg(args[0], 'texte chiffré', 400 * 1024), secretArg(args[1], 'clé'), opt(2, 'contexte') ?? '') };
    case 'signer-donnee': {
      const algorithm = signAlgorithm(args[2]);
      return { value: signer(longTextArg(args[0], 'donnée', 256 * 1024), args[1], algorithm), algorithme: algorithm };
    }
    case 'verifier-signature': {
      const algorithm = signAlgorithm(args[3]);
      return { value: verifierSignature(longTextArg(args[0], 'donnée', 256 * 1024), args[1], args[2], algorithm), algorithme: algorithm };
    }
    case 'cle-signature-generer': {
      const type = args[0] === undefined ? 'ecdsa' : a(0, 'type').toLowerCase();
      if (!['ecdsa', 'rsa'].includes(type)) throw fail('invalid_algorithm', 'Type de clé : ecdsa ou rsa.');
      const encodings = { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } };
      const pair = type === 'rsa' ? await generateKeyPairAsync('rsa', { modulusLength: 3072, ...encodings }) : await generateKeyPairAsync('ec', { namedCurve: 'prime256v1', ...encodings });
      return { value: pair.publicKey, publique: pair.publicKey, privee: pair.privateKey, algorithme: type === 'rsa' ? 'rsa-pss-sha256' : 'ecdsa-p256' };
    }
    case 'certificat-verifier': {
      const requireChain = !(typeof args[3] === 'string' && /^(non|no|false|0)$/i.test(args[3].trim()));
      return certificatVerifier(a(0, 'adresse'), { pin: opt(1, 'empreinte'), port: opt(2, 'port'), requireChain, allowPrivate: options.allowPrivateNetwork === true });
    }
    case 'secret-lire': {
      const name = a(0, 'nom'); if (!SECRET_NAME_RE.test(name)) throw fail('invalid_argument', 'Nom de secret : 1 à 64 caractères (lettres, chiffres, . _ -).');
      const key = vaultKey(options);
      const entries = await readVault(root, key);
      if (!Object.hasOwn(entries, name)) throw fail('secret_not_found', 'Secret introuvable.', 404);
      return { value: entries[name] };
    }
    case 'secret-ecrire': {
      const name = a(0, 'nom'); if (!SECRET_NAME_RE.test(name)) throw fail('invalid_argument', 'Nom de secret : 1 à 64 caractères (lettres, chiffres, . _ -).');
      const value = longTextArg(args[1], 'valeur', MAX_SECRET_BYTES), key = vaultKey(options), file = vaultFile(root);
      return serialized(state, file, async () => {
        const entries = await readVault(root, key);
        if (!Object.hasOwn(entries, name) && Object.keys(entries).length >= MAX_VAULT_ENTRIES) throw fail('vault_full', `Coffre plein (${MAX_VAULT_ENTRIES} secrets).`, 507);
        const replaced = Object.hasOwn(entries, name);
        entries[name] = value;
        await writeVault(root, key, entries);
        return { value: true, remplace: replaced };
      });
    }
    case 'jeton-generer': {
      const secret = textArg(args[1], 'secret'); if (Buffer.byteLength(secret) < 32) throw fail('weak_secret', 'Secret JWT : 32 octets au minimum.');
      const ttl = args[2] === undefined ? 3600 : intArg(args[2], 'durée (secondes)', 1, 2592000);
      const { token, payload } = jetonGenerer(jsonArg(args[0], 'charge'), secret, ttl, now);
      return { value: token, expiresAt: payload.exp };
    }
    case 'jeton-verifier': {
      const secret = textArg(args[1], 'secret'); if (Buffer.byteLength(secret) < 32) throw fail('weak_secret', 'Secret JWT : 32 octets au minimum.');
      const r = jetonVerifier(textArg(args[0], 'jeton'), secret, now);
      return r.valide ? { value: true, charge: r.payload } : { value: false, raison: r.raison };
    }
    case 'jeton-renouveler': {
      const secret = textArg(args[1], 'secret'); if (Buffer.byteLength(secret) < 32) throw fail('weak_secret', 'Secret JWT : 32 octets au minimum.');
      const r = jetonVerifier(textArg(args[0], 'jeton'), secret, now);
      if (!r.valide) return { value: false, raison: r.raison };
      const { iat, exp, jti, nbf, ...claims } = r.payload;
      const ttl = args[2] === undefined ? Math.min(Math.max(exp - iat, 1), 2592000) : intArg(args[2], 'durée (secondes)', 1, 2592000);
      const renewed = jetonGenerer(claims, secret, ttl, now);
      return { value: renewed.token, expiresAt: renewed.payload.exp };
    }
    case 'session-creer': {
      const user = a(0, 'utilisateur'); if (!NAME_RE.test(user)) throw fail('invalid_argument', 'Identifiant : 1 à 80 caractères (lettres, chiffres, . _ : @ -).');
      if (isAccountLocked(root, user, now)) throw fail('account_locked', 'Compte verrouillé.', 423);
      const roles = parseRoles(args[1]);
      const ttl = args[2] === undefined || args[2] === '' ? 3600 : intArg(args[2], 'durée (secondes)', 1, 86400);
      for (const [h, s] of state.sessions) if (s.expiresAt <= now) state.sessions.delete(h);
      if (state.sessions.size >= MAX_SESSIONS) throw fail('too_many_sessions', 'Trop de sessions actives.', 429);
      const token = randomBytes(32).toString('base64url');
      state.sessions.set(sha256Hex(token), { utilisateur: user, roles, createdAt: now, expiresAt: now + ttl * 1000 });
      return { value: token, utilisateur: user, roles, expiresAt: now + ttl * 1000 };
    }
    case 'session-detruire': {
      const token = a(0, 'session');
      return { value: typeof token === 'string' && state.sessions.delete(sha256Hex(token)) };
    }
    case 'session-verifier': {
      const session = findSession(state, a(0, 'session'), now);
      if (!session) return { value: false, raison: 'inconnue_ou_expiree' };
      if (isAccountLocked(root, session.utilisateur, now)) return { value: false, raison: 'compte_verrouille' };
      return { value: true, utilisateur: session.utilisateur, roles: session.roles, expiresAt: session.expiresAt };
    }
    case 'csrf-generer': {
      const context = a(0, 'contexte'), ts = Math.floor(now / 1000).toString(36), nonce = randomBytes(16).toString('base64url');
      return { value: `${ts}.${nonce}.${b64u(createHmac('sha256', csrfSecret()).update(`${ts}.${nonce}.${sha256Hex(context)}`).digest())}` };
    }
    case 'csrf-verifier': {
      const token = a(0, 'jeton'), context = a(1, 'contexte'), maxAge = args[2] === undefined ? 7200 : intArg(args[2], 'durée de validité (secondes)', 1, 86400);
      const parts = token.split('.');
      if (parts.length !== 3 || !/^[0-9a-z]{1,10}$/.test(parts[0])) return { value: false };
      const age = Math.floor(now / 1000) - parseInt(parts[0], 36);
      const expected = b64u(createHmac('sha256', csrfSecret()).update(`${parts[0]}.${parts[1]}.${sha256Hex(context)}`).digest());
      return { value: safeEqual(expected, parts[2]) && age >= -5 && age <= maxAge };
    }
    case 'limiter-tentatives': {
      const key = a(0, 'clé'); if (key.length > 200) throw fail('invalid_argument', 'Clé trop longue (200 caractères).');
      const max = intArg(args[1], 'maximum', 1, 100000), windowMs = intArg(args[2], 'fenêtre (secondes)', 1, 86400) * 1000;
      const hits = (state.limits.get(key) ?? []).filter((t) => now - t < windowMs);
      const allowed = hits.length < max;
      if (allowed) hits.push(now);
      if (hits.length) {
        if (!state.limits.has(key) && state.limits.size >= MAX_LIMIT_KEYS) { for (const [k, v] of state.limits) if (!v.length || now - v[v.length - 1] >= 86400000) state.limits.delete(k); if (state.limits.size >= MAX_LIMIT_KEYS) throw fail('too_many_keys', 'Trop de clés de limitation actives.', 429); }
        state.limits.set(key, hits);
      } else state.limits.delete(key);
      return { value: allowed, restant: Math.max(0, max - hits.length), reinitialiseDansSecondes: hits.length ? Math.ceil((hits[0] + windowMs - now) / 1000) : 0 };
    }
    case 'verrouiller-compte': {
      const id = a(0, 'identifiant'); if (!NAME_RE.test(id)) throw fail('invalid_argument', 'Identifiant : 1 à 80 caractères (lettres, chiffres, . _ : @ -).');
      const action = args[1] === undefined || args[1] === '' ? 'verrouiller' : a(1, 'action').toLowerCase(), key = id.toLowerCase();
      if (!['verrouiller', 'deverrouiller', 'statut'].includes(action)) throw fail('invalid_argument', 'Action : verrouiller, deverrouiller ou statut.');
      if (action === 'deverrouiller') return { value: state.locks.delete(key) };
      if (action === 'verrouiller') {
        const seconds = args[2] === undefined || args[2] === '' ? 900 : intArg(args[2], 'durée (secondes)', 1, 2592000);
        if (!state.locks.has(key) && state.locks.size >= MAX_LOCKS) throw fail('too_many_locks', 'Trop de comptes verrouillés.', 429);
        state.locks.set(key, { until: now + seconds * 1000, raison: (opt(3, 'raison') ?? '').slice(0, 200), depuis: now });
        for (const [h, s] of state.sessions) if (s.utilisateur.toLowerCase() === key) state.sessions.delete(h);
      }
      const locked = isAccountLocked(root, id, now), lock = state.locks.get(key);
      return { value: locked, jusqua: locked ? lock.until : null, raison: locked ? lock.raison : null };
    }
    case 'role-verifier': {
      const subject = a(0, 'sujet'), required = a(1, 'rôle'); if (!ROLE_RE.test(required)) throw fail('invalid_argument', 'Rôle invalide.');
      const hierarchy = args[2] === undefined || args[2] === '' ? undefined : jsonArg(args[2], 'hiérarchie');
      const session = findSession(state, subject, now);
      if (session && isAccountLocked(root, session.utilisateur, now)) return { value: false, raison: 'compte_verrouille' };
      const roles = session ? session.roles : parseRoles(subject);
      return { value: expandRoles(roles, hierarchy).has(required), roles: [...expandRoles(roles, hierarchy)] };
    }
    case 'audit-securite': {
      const action = args[0] === undefined || args[0] === '' ? 'ecrire' : a(0, 'action').toLowerCase(), file = auditFile(root);
      if (!['ecrire', 'lire', 'verifier'].includes(action)) throw fail('invalid_argument', 'Action : ecrire, lire ou verifier.');
      if (action === 'verifier') return serialized(state, file, async () => auditVerifier(await auditEntries(file)));
      if (action === 'lire') {
        const count = args[2] === undefined ? 20 : intArg(args[2], 'nombre', 1, 200);
        return serialized(state, file, async () => ({ value: (await auditEntries(file)).slice(-count) }));
      }
      const evenement = a(1, 'événement'); if (!NAME_RE.test(evenement)) throw fail('invalid_argument', 'Événement : 1 à 80 caractères (lettres, chiffres, . _ : @ -).');
      const niveau = args[3] === undefined || args[3] === '' ? 'info' : a(3, 'niveau').toLowerCase();
      if (!AUDIT_LEVELS.includes(niveau)) throw fail('invalid_argument', `Niveau : ${AUDIT_LEVELS.join(', ')}.`);
      let details = args[2];
      if (details !== undefined && details !== '') {
        if (typeof details === 'string') { try { details = JSON.parse(details); } catch { /* texte brut */ } }
        details = redactDeep(details);
        if (JSON.stringify(details).length > 2000) throw fail('details_too_large', 'Détails : 2000 caractères maximum.');
      } else details = undefined;
      return serialized(state, file, async () => {
        await mkdir(path.dirname(file), { recursive: true });
        const last = await auditTail(file);
        const entry = { n: (last?.n ?? 0) + 1, t: new Date(now).toISOString(), niveau, evenement, ...(details !== undefined ? { details } : {}), prev: last?.hash ?? GENESIS };
        entry.hash = entryHash(entry);
        const handle = await open(file, 'a', 0o600);
        try { await handle.write(`${JSON.stringify(entry)}\n`); } finally { await handle.close(); }
        return { value: true, numero: entry.n, empreinte: entry.hash };
      });
    }
    case 'masquer-donnee': {
      const text = longTextArg(args[0], 'texte', 256 * 1024);
      const known = new Set(PII_RULES.map((r) => r.type));
      const types = args[1] === undefined || args[1] === '' ? null : a(1, 'types').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
      if (types) for (const t of types) if (!known.has(t)) throw fail('invalid_argument', `Type inconnu « ${t.slice(0, 20)} ». Types : ${[...known].join(', ')}.`);
      return masquerDonnee(text, types);
    }
    default: throw fail('unknown_command', 'Commande de sécurité inconnue.', 404);
  }
}

let CSRF_SECRET;
function csrfSecret() { return CSRF_SECRET ??= randomBytes(32); }
