/** Accès réseau sûrs des commandes système : http/https seulement, adresses privées refusées par défaut,
 *  pas de redirection suivie, taille et durée bornées. Aucune commande ne lance de processus. */
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import { fail } from './system-command-support.mjs';

export const MAX_RESPONSE_BYTES = 1024 * 1024;
export const DEFAULT_TIMEOUT_MS = 8000;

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

const blockedPrivate = () => fail('private_address_blocked', 'Adresse locale ou privée refusée (définissez BERKIOS_SYSTEM_ALLOW_PRIVATE_NETWORK=1 pour l’autoriser).', 403);

/** Résolution DNS contrôlée au moment de la connexion : ferme la faille de « DNS rebinding ». */
function guardedLookup(allowPrivate) {
  return (hostname, options, callback) => {
    if (typeof options === 'function') { callback = options; options = {}; }
    dns.lookup(hostname, options, (error, address, family) => {
      if (error) return callback(error);
      const list = Array.isArray(address) ? address : [{ address, family }];
      if (!allowPrivate && list.some(item => isPrivateAddress(item.address))) return callback(blockedPrivate());
      callback(null, address, family);
    });
  };
}

export function parseHttpUrl(value, allowPrivate = false) {
  if (typeof value !== 'string' || value.length > 2048 || value.includes('\0')) throw fail('invalid_url', 'Adresse web invalide.');
  let url;
  try { url = new URL(value); } catch { throw fail('invalid_url', 'Adresse web invalide.'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw fail('invalid_url', 'Seules les adresses http et https sont autorisées.');
  if (url.username || url.password) throw fail('invalid_url', 'Les identifiants dans l’adresse sont interdits.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!allowPrivate && net.isIP(host) && isPrivateAddress(host)) throw blockedPrivate();
  return url;
}

function mapNetworkError(error) {
  if (error?.status) return error;
  if (error?.code === 'private_address_blocked') return blockedPrivate();
  return fail('network_error', `Échec réseau : ${String(error?.code || error?.message || 'erreur inconnue').slice(0, 80)}`, 502);
}

/** Requête http(s) bornée. Ne suit jamais les redirections (le statut 3xx et l'en-tête location sont renvoyés). */
export function safeRequest(rawUrl, { method = 'GET', headers = {}, body, timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = MAX_RESPONSE_BYTES, allowPrivate = false, discardBody = false } = {}) {
  const url = parseHttpUrl(rawUrl, allowPrivate);
  const client = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const started = process.hrtime.bigint();
    let finished = false;
    const done = (fn, value) => { if (finished) return; finished = true; clearTimeout(deadline); fn(value); };
    const req = client.request(url, { method, headers: { 'user-agent': 'BERKIOS-Bridge/1', ...headers }, lookup: guardedLookup(allowPrivate) }, (res) => {
      const chunks = []; let size = 0;
      if (discardBody) res.resume();
      res.on('data', (chunk) => {
        if (discardBody) return;
        size += chunk.length;
        if (size > maxBytes) { req.destroy(fail('response_too_large', 'Réponse trop volumineuse.', 413)); return; }
        chunks.push(chunk);
      });
      res.on('end', () => done(resolve, { status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks), elapsedMs: Number((process.hrtime.bigint() - started) / 1000000n) }));
      res.on('error', (error) => done(reject, mapNetworkError(error)));
    });
    const deadline = setTimeout(() => req.destroy(fail('timeout', 'Délai réseau dépassé.', 504)), timeoutMs);
    req.on('error', (error) => done(reject, mapNetworkError(error)));
    if (body !== undefined) req.write(body);
    req.end();
  });
}

/** Teste une connexion TCP (hôte et port explicites, durée bornée). */
export function checkPort(host, port, { timeoutMs = 3000, allowPrivate = false } = {}) {
  if (typeof host !== 'string' || !/^[A-Za-z0-9.:-]{1,253}$/.test(host)) throw fail('invalid_host', 'Nom d’hôte invalide.');
  if (!allowPrivate && net.isIP(host) && isPrivateAddress(host)) throw blockedPrivate();
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port, lookup: guardedLookup(allowPrivate) });
    const timer = setTimeout(() => { socket.destroy(); resolve(false); }, timeoutMs);
    socket.once('connect', () => { clearTimeout(timer); socket.destroy(); resolve(true); });
    socket.once('error', (error) => { clearTimeout(timer); socket.destroy(); if (error?.code === 'private_address_blocked') reject(blockedPrivate()); else resolve(false); });
  });
}

/** Interfaces réseau locales (sans adresse matérielle : donnée d'identification inutile aux scripts). */
export function localInterfaces() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const item of list || []) out.push({ nom: name, adresse: item.address, famille: item.family === 4 || item.family === 'IPv4' ? 'IPv4' : 'IPv6', interne: Boolean(item.internal) });
  }
  return out;
}

/** Variables de proxy en lecture seule ; identifiants retirés des adresses. */
export function readProxySettings(env = process.env) {
  const clean = (value) => {
    if (!value) return '';
    try { const url = new URL(value); url.username = ''; url.password = ''; return url.toString(); } catch { return '[valeur invalide]'; }
  };
  return { http: clean(env.HTTP_PROXY || env.http_proxy), https: clean(env.HTTPS_PROXY || env.https_proxy), aucun: String(env.NO_PROXY || env.no_proxy || '').slice(0, 500) };
}

export async function resolveHost(hostname) {
  if (typeof hostname !== 'string' || !/^[A-Za-z0-9.-]{1,253}$/.test(hostname)) throw fail('invalid_host', 'Nom d’hôte invalide.');
  try { return [...new Set((await dns.promises.lookup(hostname, { all: true })).map(item => item.address))]; }
  catch { throw fail('dns_failed', 'Résolution DNS impossible.', 502); }
}
