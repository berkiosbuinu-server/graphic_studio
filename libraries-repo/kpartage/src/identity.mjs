/**
 * Identité et appairage des appareils.
 *
 * - Chaque appareil possède une paire X25519. Son identifiant est AUTO-CERTIFIANT : `kp_` + base32(SHA-256(clé publique)),
 *   donc personne ne peut annoncer l'identifiant d'un autre appareil avec une autre clé.
 * - Deux appareils qui échangent leurs cartes dérivent la même clé de lien (ECDH + HKDF-SHA256).
 * - Le CODE D'APPAIRAGE (6 chiffres) est dérivé de cette clé : les deux écrans affichent le même nombre si, et seulement si,
 *   aucun intermédiaire n'a substitué une clé (comparaison numérique, comme Bluetooth). L'utilisateur le confirme à la main.
 */
import { createHmac, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, timingSafeEqual, createHash } from 'node:crypto';
import { fail } from './errors.mjs';
import { PLATFORMS } from './constants.mjs';
import { base32, displayText } from './util.mjs';

const SPKI_X25519_BYTES = 44;

export const deviceIdFromPublicKey = (publicKeyB64) => `kp_${base32(createHash('sha256').update(Buffer.from(publicKeyB64, 'base64url')).digest()).slice(0, 20)}`;

export function fingerprint(publicKeyB64) {
  const hex = createHash('sha256').update(Buffer.from(publicKeyB64, 'base64url')).digest('hex').slice(0, 32);
  return hex.match(/.{4}/g).join(' ');
}

export function currentPlatform() {
  return { win32: 'windows', darwin: 'macos', linux: 'linux', android: 'android' }[process.platform] ?? 'inconnue';
}

export function createIdentity({ nom, plateforme, now }) {
  const { publicKey, privateKey } = generateKeyPairSync('x25519');
  const clePublique = publicKey.export({ type: 'spki', format: 'der' }).toString('base64url');
  const clePrivee = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64url');
  return {
    id: deviceIdFromPublicKey(clePublique), nom, plateforme: PLATFORMS.includes(plateforme) ? plateforme : 'inconnue',
    clePublique, clePrivee, creeLe: now,
  };
}

/** Importe et contrôle une clé publique X25519 reçue (DER SPKI en base64url). */
function importPublicKey(publicKeyB64) {
  if (typeof publicKeyB64 !== 'string' || publicKeyB64.length > 120 || !/^[A-Za-z0-9_-]+$/.test(publicKeyB64)) throw fail('carte_invalide', 'Clé publique invalide.');
  const der = Buffer.from(publicKeyB64, 'base64url');
  if (der.length !== SPKI_X25519_BYTES) throw fail('carte_invalide', 'Clé publique invalide.');
  let key;
  try { key = createPublicKey({ key: der, format: 'der', type: 'spki' }); } catch { throw fail('carte_invalide', 'Clé publique invalide.'); }
  if (key.asymmetricKeyType !== 'x25519') throw fail('carte_invalide', 'Seules les clés X25519 sont acceptées.');
  return key;
}

/** Valide une « carte d'appareil » reçue (non fiable) et retourne sa forme normalisée. */
export function validateCard(raw, maxName = 64) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw fail('carte_invalide', 'La carte d\'appareil doit être un objet.');
  const cle = raw.cle ?? raw.clePublique;
  importPublicKey(cle);
  const id = deviceIdFromPublicKey(cle);
  if (raw.id !== id) throw fail('carte_invalide', 'L\'identifiant ne correspond pas à la clé publique.');
  return {
    id, cle,
    nom: displayText(raw.nom, maxName, 'Appareil'),
    plateforme: PLATFORMS.includes(raw.plateforme) ? raw.plateforme : 'inconnue',
    empreinte: fingerprint(cle),
  };
}

/** Clé de lien symétrique partagée avec un pair (32 octets), identique des deux côtés. */
export function deriveLinkKey(identity, peerPublicKeyB64) {
  const privateKey = createPrivateKey({ key: Buffer.from(identity.clePrivee, 'base64url'), format: 'der', type: 'pkcs8' });
  const shared = diffieHellman({ privateKey, publicKey: importPublicKey(peerPublicKeyB64) });
  const peerId = deviceIdFromPublicKey(peerPublicKeyB64);
  const salt = Buffer.from([identity.id, peerId].sort().join('|'));
  return Buffer.from(hkdfSync('sha256', shared, salt, 'kpartage/link/v1', 32)).toString('base64url');
}

/** Code d'appairage « 123 456 » affiché sur les deux appareils. */
export function pairingCode(linkKeyB64) {
  const mac = createHmac('sha256', Buffer.from(linkKeyB64, 'base64url')).update('kpartage/sas/v1').digest();
  const digits = String(mac.readUInt32BE(0) % 1_000_000).padStart(6, '0');
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function samePairingCode(expected, typed) {
  const a = Buffer.from(String(expected).replace(/\D/g, '').padEnd(6, ' '));
  const b = Buffer.from(String(typed ?? '').replace(/\D/g, '').slice(0, 12).padEnd(6, ' '));
  return a.length === b.length && timingSafeEqual(a, b) && String(typed ?? '').replace(/\D/g, '').length === 6;
}
