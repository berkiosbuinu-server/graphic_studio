/** Analyse des réponses FTP, des listings (MLSD, LIST Unix et DOS) et validation des arguments. Aucune E/S. */
import net from 'node:net';
import { fail } from './errors.mjs';

/** Refuse tout ce qui permettrait d'injecter une seconde commande FTP (CR, LF) ou de tronquer (NUL). */
export function checkLine(value, label, { max = 1024, allowEmpty = false } = {}) {
  if (typeof value !== 'string') throw fail('argument_invalide', `${label} invalide.`);
  if (!allowEmpty && value.length === 0) throw fail('argument_invalide', `${label} vide.`);
  if (value.length > max || /[\r\n\0]/.test(value)) throw fail('argument_invalide', `${label} invalide (retour à la ligne, caractère nul ou trop long).`);
  return value;
}

/** Nom d'hôte ou adresse IP seuls : ni URL, ni identifiants, ni chemin. */
export function checkHost(value) {
  const host = checkLine(value, 'hôte', { max: 253 }).trim();
  if (net.isIP(host)) return host;
  if (!/^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(host)) throw fail('hote_invalide', 'Hôte invalide : fournissez un nom de domaine ou une adresse IP (pas d’URL, ftp://, identifiants ni chemin).');
  return host;
}

/** Vrai pour les adresses locales, privées, de lien local, réservées ou multicast (IPv4 et IPv6). */
export function isPrivateAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const [a, b] = address.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || a >= 224;
  }
  if (family === 6) {
    const v = address.toLowerCase();
    if (v === '::' || v === '::1') return true;
    const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    if (dotted) return isPrivateAddress(dotted[1]);
    const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(v);
    if (hex) { const g1 = parseInt(hex[1], 16), g2 = parseInt(hex[2], 16); return isPrivateAddress(`${g1 >> 8}.${g1 & 255}.${g2 >> 8}.${g2 & 255}`); }
    const first = parseInt(v.split(':')[0] || '0', 16);
    return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00;
  }
  return true;
}

/** Une réponse FTP est « 123 texte » ou un bloc « 123-texte … 123 texte ». */
export class ReplyParser {
  constructor() { this.buffer = ''; this.code = null; this.lines = []; }
  /** Ajoute des données ; retourne les réponses complètes { code, text, lines }. */
  push(chunk) {
    this.buffer += chunk;
    if (this.buffer.length > 256 * 1024) throw fail('reponse_trop_longue', 'Réponse FTP trop longue.', 502);
    const out = [];
    let i;
    while ((i = this.buffer.indexOf('\n')) !== -1) {
      const line = this.buffer.slice(0, i).replace(/\r$/, '');
      this.buffer = this.buffer.slice(i + 1);
      const m = /^(\d{3})([ -])(.*)$/.exec(line);
      if (this.code === null) {
        if (!m) continue; // bruit avant une réponse : ignoré
        this.code = m[1]; this.lines = [m[3]];
        if (m[2] === ' ') { out.push(this.finish()); }
      } else {
        if (m && m[1] === this.code && m[2] === ' ') { this.lines.push(m[3]); out.push(this.finish()); }
        else this.lines.push(m && m[1] === this.code ? m[3] : line);
        if (this.lines.length > 2000) throw fail('reponse_trop_longue', 'Réponse FTP trop longue.', 502);
      }
    }
    return out;
  }
  finish() { const r = { code: Number(this.code), text: this.lines.join('\n'), lines: this.lines }; this.code = null; this.lines = []; return r; }
}

export function parseEpsv(text) {
  const m = /\(\s*(.)\1\1(\d{1,5})\1\s*\)/.exec(text);
  const port = m ? Number(m[2]) : NaN;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw fail('reponse_invalide', 'Réponse EPSV illisible.', 502);
  return port;
}
/** L'adresse annoncée par PASV est volontairement ignorée (anti « FTP bounce » / SSRF) : seul le port compte. */
export function parsePasv(text) {
  const m = /(\d{1,3}),(\d{1,3}),(\d{1,3}),(\d{1,3}),(\d{1,3}),(\d{1,3})/.exec(text);
  if (!m) throw fail('reponse_invalide', 'Réponse PASV illisible.', 502);
  const port = Number(m[5]) * 256 + Number(m[6]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw fail('reponse_invalide', 'Port PASV invalide.', 502);
  return port;
}
/** PWD / MKD : « 257 "/chemin" commentaire » (guillemets doublés = guillemet). */
export function parsePath(text) {
  const m = /^"((?:[^"]|"")*)"/.exec(text.trim());
  return m ? m[1].replace(/""/g, '"') : text.trim();
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const iso = (d) => (Number.isNaN(d.getTime()) ? '' : d.toISOString());

/** MDTM / modify= : AAAAMMJJhhmmss[.sss] en UTC. */
export function parseTimeval(value) {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.\d+)?$/.exec(String(value).trim());
  if (!m) return '';
  return iso(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])));
}

const entry = (nom, type, taille, modifie, extra = {}) => ({ nom, type, taille, modifie, ...extra });

function parseMlsdLine(line) {
  const sp = line.indexOf(' ');
  if (sp < 1) return null;
  const facts = {};
  for (const part of line.slice(0, sp).split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) facts[part.slice(0, eq).toLowerCase()] = part.slice(eq + 1);
  }
  const name = line.slice(sp + 1);
  const type = (facts.type ?? '').toLowerCase();
  if (type === 'cdir' || type === 'pdir' || name === '.' || name === '..') return null;
  const kind = type === 'dir' ? 'dossier' : type === 'file' ? 'fichier' : type.includes('slink') ? 'lien' : 'autre';
  const size = facts.size !== undefined && /^\d+$/.test(facts.size) ? Number(facts.size) : (kind === 'dossier' ? 0 : null);
  return entry(name, kind, size, parseTimeval(facts.modify ?? ''), facts.perm ? { droits: facts.perm } : {});
}

const UNIX = /^([-dlbcpsDLBCPS])([rwxsStTlL?-]{9})[+@.]?\s+\d+\s+(\S+)\s+(?:(\S+)\s+)?(\d+(?:,\s*\d+)?)\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4}|\d{1,2}:\d{2})\s+(.+)$/;
const DOS = /^(\d{2})-(\d{2})-(\d{2,4})\s+(\d{1,2}):(\d{2})\s*([AaPp][Mm])?\s+(<DIR>|\d+)\s+(.+)$/;

function parseListLine(line, now) {
  let m = UNIX.exec(line);
  if (m) {
    const [, t, perms, , , size, mon, day, yt, rawName] = m;
    let name = rawName; let target;
    const kind = t === 'd' || t === 'D' ? 'dossier' : t === 'l' || t === 'L' ? 'lien' : t === '-' ? 'fichier' : 'autre';
    if (kind === 'lien') { const i = name.indexOf(' -> '); if (i > 0) { target = name.slice(i + 4); name = name.slice(0, i); } }
    if (name === '.' || name === '..') return null;
    let date;
    const month = MONTHS[mon.toLowerCase()];
    if (month === undefined) date = new Date(NaN);
    else if (yt.includes(':')) {
      const [h, mi] = yt.split(':').map(Number);
      date = new Date(Date.UTC(now.getUTCFullYear(), month, +day, h, mi));
      if (date.getTime() - now.getTime() > 86400000) date = new Date(Date.UTC(now.getUTCFullYear() - 1, month, +day, h, mi));
    } else date = new Date(Date.UTC(+yt, month, +day));
    const extra = { droits: perms }; if (target !== undefined) extra.cible = target;
    return entry(name, kind, kind === 'dossier' ? 0 : Number(String(size).replace(/\D.*$/, '')), iso(date), extra);
  }
  m = DOS.exec(line);
  if (m) {
    let [, mm, dd, yy, hh, mi, ap, size, name] = m;
    let year = +yy; if (yy.length === 2) year += year < 70 ? 2000 : 1900;
    let hour = +hh; if (ap) { const pm = ap.toLowerCase() === 'pm'; if (pm && hour < 12) hour += 12; if (!pm && hour === 12) hour = 0; }
    const dir = size === '<DIR>';
    return entry(name, dir ? 'dossier' : 'fichier', dir ? 0 : Number(size), iso(new Date(Date.UTC(year, +mm - 1, +dd, hour, +mi))));
  }
  return null;
}

/** Transforme le texte d'un listing en entrées { nom, type, taille, modifie }. `format` : 'mlsd' ou 'list'. */
export function parseListing(text, format, now = new Date()) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line || /^total\s+\d+/i.test(line)) continue;
    const e = format === 'mlsd' ? parseMlsdLine(line) : parseListLine(line, now);
    if (e && e.nom) out.push(e);
  }
  return out;
}
