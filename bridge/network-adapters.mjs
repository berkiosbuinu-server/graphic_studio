/** Adaptateurs réseau génériques du Bridge. Les protocoles dépendant de l'hôte restent injectables. */
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, stat, writeFile, appendFile, rename, rm } from 'node:fs/promises';
import { fail, intArg, textArg, within } from './system-command-support.mjs';
import { parseHttpUrl, safeRequest } from './system-network.mjs';

const MAX_TRANSFER_BYTES = 10 * 1024 * 1024;
const DEFAULT_CHUNK_BYTES = 256 * 1024;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const WEBSOCKETS = new Map();

function objectArg(value) { return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
function validateSocketUrl(value, allowPrivate) {
  let u; try { u = new URL(value); } catch { throw fail('invalid_url', 'URL WebSocket invalide.'); }
  if (!['wss:', 'ws:'].includes(u.protocol) || u.username || u.password) throw fail('invalid_url', 'Une URL ws:// ou wss:// sans identifiants est requise.');
  if (u.protocol === 'ws:' && !allowPrivate && !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) throw fail('insecure_transport', 'ws:// est refusé hors boucle locale; utilisez wss://.');
  if (u.protocol === 'wss:') parseHttpUrl(`https://${u.host}/`, allowPrivate);
  return u;
}
function waitForSocket(socket, eventName, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('Délai WebSocket dépassé.')), timeoutMs);
    const cleanup = () => { clearTimeout(timer); socket.removeEventListener('open', onOpen); socket.removeEventListener('error', onError); socket.removeEventListener('close', onClose); };
    const finish = (err) => { cleanup(); err ? reject(err) : resolve(); };
    const onOpen = () => finish(); const onError = () => finish(new Error('Connexion WebSocket impossible.')); const onClose = () => finish(new Error('WebSocket fermé avant connexion.'));
    socket.addEventListener('open', onOpen, { once: true }); socket.addEventListener('error', onError, { once: true }); socket.addEventListener('close', onClose, { once: true });
  });
}

/** Implémente les commandes pouvant fonctionner sans SDK externe. */
export async function executeBuiltInNetworkAdapter(command, args, { root, options = {}, timeoutMs = 10000, headers = {} }) {
  const allowPrivate = options.allowPrivateNetwork === true;
  const net = { allowPrivate };
  const a = (i, label) => textArg(args[i], label);

  if (command === 'websocket-connecter') {
    if (typeof globalThis.WebSocket !== 'function') throw fail('websocket_unavailable', 'WebSocket natif indisponible dans cette version de Node.js.', 501);
    const url = a(0, 'URL WebSocket');
    validateSocketUrl(url, allowPrivate);
    const config = objectArg(args[1]);
    const timeout = config.timeoutMs === undefined ? timeoutMs : intArg(config.timeoutMs, 'délai WebSocket', 100, 60000);
    const protocols = config.protocols === undefined ? undefined : config.protocols;
    if (protocols !== undefined && !(typeof protocols === 'string' || (Array.isArray(protocols) && protocols.every(x => typeof x === 'string')))) throw fail('invalid_argument', 'protocols doit être une chaîne ou une liste de chaînes.');
    const socket = protocols === undefined ? new WebSocket(url) : new WebSocket(url, protocols);
    try { await waitForSocket(socket, 'open', timeout); } catch (e) { try { socket.close(); } catch {} throw fail('websocket_connect_failed', e.message, 502); }
    const connectionId = randomUUID();
    WEBSOCKETS.set(connectionId, socket);
    socket.addEventListener('close', () => WEBSOCKETS.delete(connectionId), { once: true });
    return { connected: true, connectionId, protocol: socket.protocol || '' };
  }

  if (command === 'websocket-envoyer') {
    const connectionId = a(0, 'identifiant de connexion');
    const socket = WEBSOCKETS.get(connectionId);
    if (!socket || socket.readyState !== WebSocket.OPEN) throw fail('websocket_not_connected', 'Connexion WebSocket inexistante ou fermée.', 404);
    const message = args[1];
    if (message === undefined) throw fail('invalid_argument', 'Le message est obligatoire.');
    const serialized = typeof message === 'string' ? message : JSON.stringify(message);
    if (Buffer.byteLength(serialized, 'utf8') > 256 * 1024) throw fail('payload_too_large', 'Message WebSocket limité à 256 Kio.', 413);
    socket.send(serialized);
    return { sent: true, bytes: Buffer.byteLength(serialized, 'utf8'), connectionId };
  }

  if (command === 'websocket-fermer') {
    const connectionId = a(0, 'identifiant de connexion');
    const socket = WEBSOCKETS.get(connectionId);
    if (!socket) return { closed: false, connectionId, reason: 'not_found' };
    WEBSOCKETS.delete(connectionId);
    try { socket.close(1000, 'Closed by BERKIOS'); } catch {}
    return { closed: true, connectionId };
  }

  if (command === 'sse-connecter') {
    const url = a(0, 'URL SSE');
    parseHttpUrl(url, allowPrivate);
    const config = objectArg(args[1]);
    const maxBytes = config.maxBytes === undefined ? 256 * 1024 : intArg(config.maxBytes, 'limite SSE', 1, 1024 * 1024);
    const r = await safeRequest(url, { headers: { ...headers, accept: 'text/event-stream', ...(config.headers || {}) }, timeoutMs: config.timeoutMs === undefined ? timeoutMs : intArg(config.timeoutMs, 'délai SSE', 100, 60000), maxBytes, ...net });
    const contentType = String(r.headers['content-type'] || '');
    if (r.status < 200 || r.status >= 300) throw fail('http_status', `Échec SSE : HTTP ${r.status}.`, 502);
    if (!contentType.toLowerCase().includes('text/event-stream')) throw fail('invalid_sse_content_type', 'Le serveur ne renvoie pas text/event-stream.');
    const raw = r.body.toString('utf8');
    const events = [];
    for (const block of raw.split(/\r?\n\r?\n/)) {
      if (!block.trim() || block.startsWith(':')) continue;
      const event = { data: [] };
      for (const line of block.split(/\r?\n/)) {
        if (!line || line.startsWith(':')) continue;
        const colon = line.indexOf(':'); const field = colon < 0 ? line : line.slice(0, colon); const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
        if (field === 'data') event.data.push(value); else if (field === 'event') event.event = value; else if (field === 'id') event.id = value; else if (field === 'retry' && /^\d+$/.test(value)) event.retry = Number(value);
      }
      if (event.data.length) { event.data = event.data.join('\n'); events.push(event); }
    }
    return { connected: true, status: r.status, events, bytes: r.body.length, note: 'Lecture bornée: le Bridge retourne les événements reçus dans cette réponse; un flux continu nécessite un adaptateur hôte.' };
  }

  if (command === 'oauth-obtenir-jeton' || command === 'oauth-rafraichir') {
    const provider = a(0, 'nom du fournisseur');
    const config = objectArg(args[1]) && Object.keys(objectArg(args[1])).length ? objectArg(args[1]) : objectArg(args[2]);
    const tokenUrl = config.tokenUrl;
    if (typeof tokenUrl !== 'string') throw fail('invalid_argument', 'options.tokenUrl est obligatoire.');
    parseHttpUrl(tokenUrl, allowPrivate);
    const clientId = config.clientId;
    const clientSecret = config.clientSecret;
    if (typeof clientId !== 'string' || !clientId || typeof clientSecret !== 'string' || !clientSecret) throw fail('invalid_argument', 'clientId et clientSecret sont obligatoires.');
    const form = new URLSearchParams({ grant_type: command === 'oauth-rafraichir' ? 'refresh_token' : (config.grantType || 'client_credentials'), client_id: clientId, client_secret: clientSecret });
    if (command === 'oauth-rafraichir') {
      const refreshToken = (args[1] && typeof args[1] === 'object' ? args[1].refreshToken : (typeof args[1] === 'string' ? args[1] : undefined)) || config.refreshToken;
      if (typeof refreshToken !== 'string' || !refreshToken) throw fail('invalid_argument', 'refreshToken est obligatoire pour rafraîchir le jeton.');
      form.set('refresh_token', refreshToken);
    }
    if (config.scope) form.set('scope', String(config.scope));
    if (config.audience) form.set('audience', String(config.audience));
    const r = await safeRequest(tokenUrl, { method: 'POST', body: form.toString(), headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded', ...headers }, timeoutMs, maxBytes: 64 * 1024, ...net });
    let payload; try { payload = JSON.parse(r.body.toString('utf8')); } catch { payload = {}; }
    if (r.status < 200 || r.status >= 300 || typeof payload.access_token !== 'string') throw fail('oauth_token_failed', `Obtention du jeton OAuth échouée pour ${provider} (HTTP ${r.status}).`, 502);
    return { provider, tokenType: payload.token_type || 'Bearer', expiresIn: Number.isFinite(Number(payload.expires_in)) ? Number(payload.expires_in) : null, scope: payload.scope || config.scope || null, accessToken: payload.access_token, refreshToken: payload.refresh_token || null };
  }

  if (command === 'http-retry') {
    const method = String(args[0] ?? 'GET').toUpperCase();
    if (!/^(GET|POST|PUT|PATCH|DELETE|HEAD)$/.test(method)) throw fail('invalid_argument', 'Méthode HTTP non autorisée.');
    const url = a(1, 'URL');
    const config = args[2] && typeof args[2] === 'object' && !Array.isArray(args[2]) ? args[2] : {};
    const retries = config.retries === undefined ? 2 : intArg(config.retries, 'nombre de tentatives', 0, 5);
    const backoffMs = config.backoffMs === undefined ? 250 : intArg(config.backoffMs, 'délai initial', 0, 10000);
    const requestHeaders = { ...headers, ...(config.headers || {}) };
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const r = await safeRequest(url, { method, body: config.body, headers: requestHeaders, timeoutMs: Math.min(timeoutMs, config.timeoutMs || timeoutMs), maxBytes: 1024 * 1024, ...net });
        if (r.status < 500 || attempt === retries) return { status: r.status, headers: r.headers, body: r.body.toString('utf8'), attempts: attempt + 1 };
        lastError = fail('http_status', `Réponse HTTP ${r.status}; nouvelle tentative.`, 502);
      } catch (error) {
        lastError = error;
        if (['invalid_url', 'private_address_blocked'].includes(error?.code) || attempt === retries) throw error;
      }
      await delay(Math.min(10000, backoffMs * (2 ** attempt)));
    }
    throw lastError;
  }

  if (command === 'download-fichier') {
    const url = a(0, 'URL');
    parseHttpUrl(url, allowPrivate);
    const destination = within(root, a(1, 'chemin de destination'));
    const config = args[2] && typeof args[2] === 'object' && !Array.isArray(args[2]) ? args[2] : {};
    const chunkSize = config.chunkSize === undefined ? DEFAULT_CHUNK_BYTES : intArg(config.chunkSize, 'taille de segment', 16 * 1024, 1024 * 1024);
    const maxBytes = config.maxBytes === undefined ? MAX_TRANSFER_BYTES : intArg(config.maxBytes, 'taille maximale', 1, MAX_TRANSFER_BYTES);
    const partial = `${destination}.part`;
    await mkdir(path.dirname(destination), { recursive: true });
    try { await stat(destination); throw fail('file_exists', 'Le fichier de destination existe déjà.', 409); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    let offset = 0;
    try { offset = (await stat(partial)).size; } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (offset > maxBytes) { await rm(partial, { force: true }); offset = 0; }
    let total = null;
    while (total === null || offset < total) {
      const end = Math.min(offset + chunkSize - 1, maxBytes - 1);
      const r = await safeRequest(url, { headers: { ...headers, ...(offset ? { range: `bytes=${offset}-${end}` } : { range: `bytes=0-${end}` }) }, timeoutMs, maxBytes: chunkSize, ...net });
      if (r.status === 200) {
        if (offset > 0) { await rm(partial, { force: true }); offset = 0; }
        if (r.body.length > maxBytes) throw fail('file_too_large', 'Téléchargement supérieur à la limite autorisée.', 413);
        await writeFile(partial, r.body);
        offset = r.body.length; total = offset;
        break;
      }
      if (r.status !== 206) throw fail('http_status', `Le serveur a répondu ${r.status} au téléchargement.`, 502);
      const range = /^bytes (\d+)-(\d+)\/(\d+|\*)$/i.exec(String(r.headers['content-range'] || ''));
      if (!range || Number(range[1]) !== offset) throw fail('invalid_content_range', 'Réponse Range incohérente; reprise interrompue.');
      const actualEnd = Number(range[2]);
      total = range[3] === '*' ? null : Number(range[3]);
      if (total !== null && total > maxBytes) throw fail('file_too_large', 'Téléchargement supérieur à la limite autorisée.', 413);
      if (r.body.length !== actualEnd - offset + 1 || r.body.length === 0) throw fail('invalid_chunk', 'Segment de téléchargement incomplet.');
      if (offset === 0) await writeFile(partial, r.body); else await appendFile(partial, r.body);
      offset += r.body.length;
      if (total === null && r.body.length < chunkSize) break;
      if (offset >= maxBytes && total !== offset) throw fail('file_too_large', 'Téléchargement supérieur à la limite autorisée.', 413);
    }
    const finalSize = (await stat(partial)).size;
    if (total !== null && finalSize !== total) throw fail('incomplete_download', 'Téléchargement incomplet; le fichier .part est conservé pour reprise.', 502);
    await rename(partial, destination);
    return { downloaded: true, resumed: offset > 0, bytes: finalSize, path: path.relative(root, destination).split(path.sep).join('/') };
  }

  if (command === 'upload-fichier') {
    const url = a(0, 'URL');
    parseHttpUrl(url, allowPrivate);
    const file = within(root, a(1, 'chemin du fichier'));
    const info = await stat(file);
    if (!info.isFile() || info.size > MAX_TRANSFER_BYTES) throw fail('file_too_large', 'Le fichier doit être un fichier de 10 Mio maximum.', 413);
    const body = await readFile(file);
    const config = args[2] && typeof args[2] === 'object' && !Array.isArray(args[2]) ? args[2] : {};
    const method = String(config.method || 'POST').toUpperCase();
    if (!['POST', 'PUT'].includes(method)) throw fail('invalid_argument', 'La méthode d’upload doit être POST ou PUT.');
    const r = await safeRequest(url, { method, body, headers: { ...headers, 'content-type': config.contentType || 'application/octet-stream', 'content-length': String(body.length), ...(config.headers || {}) }, timeoutMs, maxBytes: 1024 * 1024, ...net });
    if (r.status < 200 || r.status >= 300) throw fail('http_status', `Échec de l’upload : HTTP ${r.status}.`, 502);
    return { uploaded: true, bytes: body.length, status: r.status, response: r.body.toString('utf8') };
  }

  return null;
}
