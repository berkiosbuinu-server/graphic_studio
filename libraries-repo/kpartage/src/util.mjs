/** Utilitaires purs de KPartage (aucune dépendance externe : node:crypto uniquement). */
import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';
import { fail } from './errors.mjs';

const B32 = 'abcdefghijklmnopqrstuvwxyz234567';

export function base32(buffer) {
  let bits = 0, value = 0, out = '';
  for (const byte of buffer) {
    value = ((value << 8) | byte) & 0xfffff;
    bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
export const newId = (prefix, bytes = 9) => `${prefix}_${randomBytes(bytes).toString('base64url')}`;
export const ID_PATTERN = /^[a-z]{2,4}_[A-Za-z0-9_-]{6,40}$/;
export const SHA_PATTERN = /^[0-9a-f]{64}$/;

/** JSON canonique (clés triées) : même texte des deux côtés, base de la signature des enveloppes. */
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v === undefined ? null : v)).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

/** Les arguments des scripts BERKIOS sont souvent du texte : accepte un objet ou sa représentation JSON. */
export function asJson(value, label, maxBytes = 2 * 1024 * 1024) {
  if (typeof value !== 'string') return value;
  if (Buffer.byteLength(value) > maxBytes) throw fail('argument_trop_grand', `${label} trop volumineux.`, 413);
  try { return JSON.parse(value); } catch { throw fail('json_invalide', `${label} n'est pas un JSON valide.`); }
}

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const BIDI = /[‎‏‪-‮⁦-⁩﻿]/g;

/** Nom de fichier ou de dossier sûr sur Windows, macOS, Linux et Android. Ne lève jamais d'erreur. */
export function safeName(value, fallback = 'sans-nom') {
  let s = String(value ?? '').normalize('NFC').replace(BIDI, '').replace(/[\u0000-\u001f\u007f<>:"|?*\\/]/g, '_');
  s = s.replace(/^[\s.]+|[\s.]+$/g, '');
  if (!s) return fallback;
  if (RESERVED.test(s)) s = `_${s}`;
  if (s.length > 200) {
    const ext = path.extname(s);
    const keep = ext.length > 0 && ext.length <= 16 ? ext : '';
    s = s.slice(0, 200 - keep.length) + keep;
  }
  return s;
}

/** Chemin relatif sûr (dossiers partagés) : segments assainis, `.` et `..` neutralisés, profondeur bornée. */
export function safeRelPath(value, maxDepth = 16) {
  const segments = String(value ?? '').split(/[\\/]+/).filter((s) => s !== '' && s !== '.');
  if (!segments.length) throw fail('chemin_invalide', 'Chemin relatif vide.');
  if (segments.length > maxDepth + 1) throw fail('chemin_trop_profond', 'Chemin relatif trop profond.');
  return segments.map((s) => safeName(s, '_')).join('/');
}

/** Texte d'affichage non fiable (nom d'appareil, message) : sans caractères de contrôle, longueur bornée. */
export function displayText(value, max, fallback = '') {
  const s = String(value ?? '').normalize('NFC').replace(BIDI, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return (s.length > max ? s.slice(0, max).trim() : s) || fallback;
}

export function intIn(value, label, min, max) {
  const n = typeof value === 'number' ? value : (typeof value === 'string' && /^[+-]?\d{1,15}$/.test(value.trim()) ? Number(value) : NaN);
  if (!Number.isInteger(n) || n < min || n > max) throw fail('argument_invalide', `${label} doit être un entier compris entre ${min} et ${max}.`);
  return n;
}

export const clone = (value) => structuredClone(value);
