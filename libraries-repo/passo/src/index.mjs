import { randomBytes, pbkdf2 as pbkdf2Callback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const pbkdf2Async = promisify(pbkdf2Callback);
const DEFAULTS = Object.freeze({ iterations: 600000, digest: 'sha256', keyLength: 32, saltLength: 16 });
const PREFIX = '$passo$pbkdf2-sha256$';
const MIN_ITERATIONS = 100000;
const MAX_ITERATIONS = 5000000;

function passwordString(password) {
  if (typeof password !== 'string' || password.length === 0) throw new TypeError('Passo : le mot de passe doit être une chaîne non vide.');
  if (Buffer.byteLength(password, 'utf8') > 1024) throw new RangeError('Passo : maximum 1024 octets UTF-8.');
  return password;
}
function parse(encoded) {
  if (typeof encoded !== 'string' || encoded.length > 2048 || !encoded.startsWith(PREFIX)) throw new TypeError('Passo : empreinte invalide.');
  const parts = encoded.split('$');
  if (parts.length !== 6 || parts[1] !== 'passo' || parts[2] !== 'pbkdf2-sha256') throw new TypeError('Passo : format non pris en charge.');
  let params, salt, hash;
  try {
    params = JSON.parse(Buffer.from(parts[3], 'base64url').toString('utf8'));
    salt = Buffer.from(parts[4], 'base64url');
    hash = Buffer.from(parts[5], 'base64url');
  } catch { throw new TypeError('Passo : encodage invalide.'); }
  if (!params || !Number.isInteger(params.iterations) || params.iterations < MIN_ITERATIONS || params.iterations > MAX_ITERATIONS ||
      params.digest !== 'sha256' || !Number.isInteger(params.keyLength) || params.keyLength < 16 || params.keyLength > 64 ||
      salt.length < 16 || salt.length > 64 || hash.length !== params.keyLength) throw new TypeError('Passo : paramètres d’empreinte invalides.');
  return { params, salt, hash };
}
function pack(params, salt, hash) {
  return `${PREFIX}${Buffer.from(JSON.stringify(params)).toString('base64url')}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}
export const passo = Object.freeze({
  version: '2.0.1-native',
  algorithmes: () => ['pbkdf2-hmac-sha256'],
  async hacher(password, options = {}) {
    password = passwordString(password);
    if (options.algorithm && !['pbkdf2-sha256', 'pbkdf2-hmac-sha256'].includes(options.algorithm)) throw new TypeError('Passo natif accepte uniquement PBKDF2-HMAC-SHA256.');
    const params = { iterations: options.params?.iterations ?? DEFAULTS.iterations, digest: 'sha256', keyLength: options.params?.keyLength ?? DEFAULTS.keyLength };
    if (!Number.isInteger(params.iterations) || params.iterations < MIN_ITERATIONS || params.iterations > MAX_ITERATIONS ||
        !Number.isInteger(params.keyLength) || params.keyLength < 16 || params.keyLength > 64) throw new RangeError('Passo : paramètres PBKDF2 hors limites.');
    const salt = randomBytes(DEFAULTS.saltLength);
    const hash = await pbkdf2Async(password, salt, params.iterations, params.keyLength, 'sha256');
    return pack(params, salt, hash);
  },
  async verifier(password, encoded) {
    password = passwordString(password);
    const { params, salt, hash } = parse(encoded);
    const candidate = await pbkdf2Async(password, salt, params.iterations, params.keyLength, 'sha256');
    return candidate.length === hash.length && timingSafeEqual(candidate, hash);
  },
  async verifierSansErreur(password, encoded) {
    try { return await this.verifier(password, encoded); } catch { return false; }
  },
  besoinMiseAJour(encoded) {
    try { return parse(encoded).params.iterations < DEFAULTS.iterations; } catch { return true; }
  },
  async hacherSiNecessaire(password, encoded) {
    if (await this.verifierSansErreur(password, encoded) && this.besoinMiseAJour(encoded)) return { empreinte: await this.hacher(password), miseAJour: true };
    return { empreinte: encoded, miseAJour: false };
  },
  inspecter(encoded) {
    const { params } = parse(encoded);
    return Object.freeze({ algorithme: 'pbkdf2-hmac-sha256', parametres: { ...params }, selAleatoire: true, format: 'Passo/2' });
  },
  validerEmpreinte(encoded) { try { parse(encoded); return true; } catch { return false; } },
});
export default passo;
