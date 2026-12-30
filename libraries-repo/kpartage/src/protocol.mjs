/**
 * Protocole KPartage v1 : enveloppes JSON signées.
 *
 *   { v:1, type, id, ts, from:{id,nom,plateforme,cle}, to, payload, mac? }
 *
 * `mac` = HMAC-SHA256 (clé de lien) du JSON canonique de l'enveloppe sans `mac`. Pour un pair vérifié, une enveloppe
 * sans MAC valide est rejetée. Le transport (KConnect / KTransfer) ne voit que du texte opaque et n'a rien à valider.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { fail } from './errors.mjs';
import { DEFAULT_LIMITS, PROTOCOL_VERSION } from './constants.mjs';
import { ID_PATTERN, newId, stableStringify } from './util.mjs';
import { validateCard } from './identity.mjs';

export const ENVELOPE_TYPES = Object.freeze(['offre', 'acceptation', 'refus', 'annulation', 'accuse']);

export function buildEnvelope({ type, from, to = null, payload, now }) {
  if (!ENVELOPE_TYPES.includes(type)) throw fail('type_invalide', `Type d'enveloppe inconnu : ${type}`);
  return { v: PROTOCOL_VERSION, type, id: newId('ev'), ts: now, from: { id: from.id, nom: from.nom, plateforme: from.plateforme, cle: from.cle }, to, payload };
}

const mac = (envelope, linkKeyB64) => {
  const { mac: _ignored, _card: _card, ...body } = envelope;
  return createHmac('sha256', Buffer.from(linkKeyB64, 'base64url')).update(stableStringify(body)).digest('base64url');
};

export function signEnvelope(envelope, linkKeyB64) {
  return { ...envelope, mac: mac(envelope, linkKeyB64) };
}

export function verifyEnvelope(envelope, linkKeyB64) {
  if (typeof envelope?.mac !== 'string' || !linkKeyB64) return false;
  const expected = Buffer.from(mac(envelope, linkKeyB64));
  const given = Buffer.from(envelope.mac);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function encodeEnvelope(envelope, limits = DEFAULT_LIMITS) {
  const text = JSON.stringify(envelope);
  if (Buffer.byteLength(text) > limits.maxEnvelopeBytes) throw fail('enveloppe_trop_grande', 'Enveloppe trop volumineuse.', 413);
  return text;
}

/** Décode et valide une enveloppe reçue (non fiable). Lève `KPartageError` si elle est mal formée. */
export function decodeEnvelope(encoded, limits = DEFAULT_LIMITS) {
  if (typeof encoded !== 'string' || !encoded || Buffer.byteLength(encoded) > limits.maxEnvelopeBytes) throw fail('enveloppe_invalide', 'Enveloppe absente ou trop volumineuse.');
  let env;
  try { env = JSON.parse(encoded); } catch { throw fail('enveloppe_invalide', 'Enveloppe illisible.'); }
  if (!env || typeof env !== 'object' || Array.isArray(env)) throw fail('enveloppe_invalide', 'Enveloppe invalide.');
  if (env.v !== PROTOCOL_VERSION) throw fail('protocole_non_supporte', `Version de protocole non prise en charge : ${String(env.v).slice(0, 10)}.`);
  if (!ENVELOPE_TYPES.includes(env.type)) throw fail('enveloppe_invalide', 'Type d\'enveloppe inconnu.');
  if (typeof env.id !== 'string' || !ID_PATTERN.test(env.id)) throw fail('enveloppe_invalide', 'Identifiant d\'enveloppe invalide.');
  if (!Number.isFinite(env.ts)) throw fail('enveloppe_invalide', 'Horodatage invalide.');
  if (env.to !== null && (typeof env.to !== 'string' || !/^kp_[a-z2-7]{20}$/.test(env.to))) throw fail('enveloppe_invalide', 'Destinataire invalide.');
  if (!env.payload || typeof env.payload !== 'object' || Array.isArray(env.payload)) throw fail('enveloppe_invalide', 'Contenu invalide.');
  // `from` reste tel qu'envoyé (la signature le couvre) ; la version assainie est dans `_card`, seule utilisée pour l'affichage.
  return { ...env, _card: validateCard(env.from, limits.maxDeviceNameLength) };
}
