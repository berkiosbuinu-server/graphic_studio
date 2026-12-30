import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);

export const sha256 = value => createHash('sha256').update(value).digest('hex');
export const newRefreshToken = () => randomBytes(48).toString('base64url');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$16384$8$1$${salt.toString('base64url')}$${Buffer.from(derived).toString('base64url')}`;
}

export async function verifyPassword(password, encoded) {
  try {
    const [algorithm, n, r, p, saltText, hashText] = encoded.split('$');
    if (algorithm !== 'scrypt' || Number(n) !== 16384 || Number(r) !== 8 || Number(p) !== 1) return false;
    const expected = Buffer.from(hashText, 'base64url');
    const actual = Buffer.from(await scrypt(password, Buffer.from(saltText, 'base64url'), expected.length, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }));
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch { return false; }
}

const b64 = value => Buffer.from(value).toString('base64url');
export function signAccessToken(user, config) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64(JSON.stringify({ sub: user.id, email: user.email, iat: now, exp: now + config.accessTokenTtlSeconds, iss: 'berkios-excel-sync', aud: 'berkios-excel-sync-api' }));
  const input = `${header}.${payload}`;
  const signature = createHmac('sha256', config.jwtSecret).update(input).digest('base64url');
  return `${input}.${signature}`;
}

export function verifyAccessToken(token, config) {
  if (typeof token !== 'string' || token.length > 4096) throw new Error('INVALID_TOKEN');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('INVALID_TOKEN');
  const [headerPart, payloadPart, signaturePart] = parts;
  let header, payload;
  try { header = JSON.parse(Buffer.from(headerPart, 'base64url').toString()); payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString()); }
  catch { throw new Error('INVALID_TOKEN'); }
  if (header.alg !== 'HS256' || header.typ !== 'JWT') throw new Error('INVALID_TOKEN');
  const expected = createHmac('sha256', config.jwtSecret).update(`${headerPart}.${payloadPart}`).digest();
  const actual = Buffer.from(signaturePart, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error('INVALID_TOKEN');
  const now = Math.floor(Date.now() / 1000);
  if (!payload.sub || payload.iss !== 'berkios-excel-sync' || payload.aud !== 'berkios-excel-sync-api' || !Number.isInteger(payload.exp) || payload.exp <= now) throw new Error('INVALID_TOKEN');
  return payload;
}
