/**
 * Protection des champs sensibles (mots de passe, jetons…) avant toute écriture en base.
 *
 * Algorithme : scrypt (module `node:crypto`, aucune dépendance), sel aléatoire de 16 octets par valeur.
 * Format de sortie (inspiré de PHC) : $scrypt$ln=15,r=8,p=3$<sel base64>$<empreinte base64>
 * Les paramètres sont stockés avec l'empreinte : on peut les durcir plus tard sans casser les anciennes valeurs.
 */
import crypto from 'node:crypto';

/** Paramètres OWASP (scrypt N=2^15, r=8, p=3 ≈ 32 Mio de mémoire par calcul). */
export const DEFAULT_SCRYPT = Object.freeze({ ln: 15, r: 8, p: 3 });
export const SECRET_MAX_LENGTH = 1024;
export const SENSITIVE_MODES = Object.freeze(['reject', 'hash', 'discard']);
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;
const PREFIX = '$scrypt$';
// Bornes acceptées à la vérification : une valeur stockée falsifiée ne doit pas pouvoir épuiser la mémoire du serveur.
const LIMITS = { ln: [10, 20], r: [1, 16], p: [1, 16] };

export function normalizeScryptParams(params = {}) {
  const merged = { ...DEFAULT_SCRYPT, ...params };
  for (const [key, [min, max]] of Object.entries(LIMITS)) {
    if (!Number.isInteger(merged[key]) || merged[key] < min || merged[key] > max) throw new RangeError(`Paramètre scrypt ${key} hors limites (${min}–${max}).`);
  }
  return { ln: merged.ln, r: merged.r, p: merged.p };
}

const maxmemFor = ({ ln, r, p }) => 128 * (2 ** ln) * r * (1 + p) + 1024 * 1024;

function derive(secret, salt, params) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(secret.normalize('NFKC'), salt, KEY_LENGTH, { N: 2 ** params.ln, r: params.r, p: params.p, maxmem: maxmemFor(params) }, (error, key) => error ? reject(error) : resolve(key));
  });
}

export const isSecretHash = value => typeof value === 'string' && value.startsWith(PREFIX) && value.split('$').length === 5;

/** Hache une valeur en clair. Ne conserve rien d'autre que l'empreinte salée. */
export async function hashSecret(plain, params) {
  if (typeof plain !== 'string' || plain === '') throw new TypeError('Une valeur non vide est requise.');
  if (plain.length > SECRET_MAX_LENGTH) throw new RangeError(`Valeur trop longue (${SECRET_MAX_LENGTH} caractères maximum).`);
  const p = normalizeScryptParams(params);
  const salt = crypto.randomBytes(SALT_LENGTH);
  const key = await derive(plain, salt, p);
  return `${PREFIX}ln=${p.ln},r=${p.r},p=${p.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

/** Compare en temps constant. Renvoie false (jamais d'exception) pour une empreinte illisible. */
export async function verifySecret(plain, stored) {
  if (typeof plain !== 'string' || !isSecretHash(stored)) return false;
  const [, , paramText, saltText, keyText] = stored.split('$');
  const parsed = Object.fromEntries(paramText.split(',').map(part => part.split('=')).map(([k, v]) => [k, Number(v)]));
  let params;
  try { params = normalizeScryptParams(parsed); } catch { return false; }
  const salt = Buffer.from(saltText, 'base64'); const expected = Buffer.from(keyText, 'base64');
  if (salt.length < 8 || expected.length !== KEY_LENGTH) return false;
  const actual = await derive(plain, salt, params);
  return crypto.timingSafeEqual(actual, expected);
}

/** Convertit une cellule Excel en texte à protéger (sans reformatage : la valeur saisie est la valeur à hacher). */
export function secretText(cell) {
  const v = cell?.v;
  if (v === undefined || v === null) return null;
  if (v instanceof Date) return v.toISOString();
  const text = String(v);
  return text === '' ? null : text;
}
