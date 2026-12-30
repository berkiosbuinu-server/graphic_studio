/**
 * Client FTP / FTPS en Node pur (aucune dépendance). Mode passif uniquement.
 * Sécurité : TLS explicite (AUTH TLS) par défaut, certificat vérifié, jamais de repli silencieux vers le clair,
 * adresse annoncée par PASV ignorée, adresses privées refusées, aucune injection de commande (CR/LF/NUL refusés),
 * mot de passe jamais repris dans une erreur ni dans un résultat.
 */
import dns from 'node:dns';
import net from 'node:net';
import tls from 'node:tls';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fail } from './errors.mjs';
import { ReplyParser, checkHost, checkLine, isPrivateAddress, parseEpsv, parsePasv, parsePath, parseListing, parseTimeval } from './parse.mjs';

export const SECURITES = Object.freeze(['explicite', 'implicite', 'aucune']);
export const DEFAULT_TIMEOUT_MS = 15000;
export const MAX_LISTING_BYTES = 8 * 1024 * 1024;
export const MAX_TEXT_BYTES = 1024 * 1024;

const blockedPrivate = () => fail('adresse_privee_refusee', 'Adresse locale ou privée refusée (option « autoriserReseauPrive » ou réglage du Bridge requis).', 403);

function guardedLookup(allowPrivate) {
  return (hostname, options, callback) => {
    if (typeof options === 'function') { callback = options; options = {}; }
    dns.lookup(hostname, options, (error, address, family) => {
      if (error) return callback(error);
      const list = Array.isArray(address) ? address : [{ address, family }];
      if (!allowPrivate && list.some((item) => isPrivateAddress(item.address))) return callback(blockedPrivate());
      callback(null, address, family);
    });
  };
}

const withTimeout = (promise, ms, label, onTimeout) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => { try { onTimeout?.(); } catch { /* ignoré */ } reject(fail('delai_depasse', `${label} : délai dépassé (${Math.round(ms / 1000)} s).`, 504)); }, ms);
  promise.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
});

class Limit extends Transform {
  constructor(max) { super(); this.max = max; this.count = 0; }
  _transform(chunk, _enc, cb) {
    this.count += chunk.length;
    if (this.count > this.max) return cb(fail('fichier_trop_volumineux', `Transfert limité à ${Math.round(this.max / 1048576)} Mio.`, 413));
    cb(null, chunk);
  }
}

export class FtpClient {
  /** @param {object} o { hote, port, securite, verifierCertificat, autoriserReseauPrive, timeoutMs } */
  constructor(o = {}) {
    this.host = checkHost(o.hote);
    this.securite = o.securite ?? 'explicite';
    if (!SECURITES.includes(this.securite)) throw fail('securite_invalide', `securite : ${SECURITES.join(', ')}.`);
    const dflt = this.securite === 'implicite' ? 990 : 21;
    this.port = o.port === undefined ? dflt : Number(o.port);
    if (!Number.isInteger(this.port) || this.port < 1 || this.port > 65535) throw fail('port_invalide', 'Port invalide (1 à 65535).');
    this.verify = o.verifierCertificat !== false;
    this.allowPrivate = o.autoriserReseauPrive === true;
    this.timeoutMs = o.timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : Math.min(Math.max(Number(o.timeoutMs) || DEFAULT_TIMEOUT_MS, 500), 120000);
    this.socket = null; this.remote = ''; this.tls = false; this.features = new Set();
    this.replies = []; this.waiters = []; this.parser = new ReplyParser(); this.closedError = null;
    this.user = ''; this.connected = false; this.queue = Promise.resolve();
  }

  get servername() { return net.isIP(this.host) ? undefined : this.host; }

  // ── Canal de contrôle ───────────────────────────────────────────────────────────────────────
  attach(socket) {
    this.socket = socket; this.parser = new ReplyParser();
    socket.on('data', (buf) => {
      let replies;
      try { replies = this.parser.push(buf.toString('utf8')); } catch (e) { return this.destroy(e); }
      for (const r of replies) { const w = this.waiters.shift(); if (w) w.resolve(r); else this.replies.push(r); }
    });
    const lost = () => this.destroy(fail('connexion_perdue', 'Connexion FTP perdue.', 502));
    socket.on('close', lost);
    socket.on('error', (e) => this.destroy(fail('connexion_perdue', `Connexion FTP perdue : ${e.code ?? e.message}`, 502)));
  }
  destroy(error) {
    if (!this.closedError) this.closedError = error ?? fail('session_fermee', 'Session FTP fermée.', 409);
    this.connected = false;
    try { this.socket?.destroy(); } catch { /* ignoré */ }
    for (const w of this.waiters.splice(0)) w.reject(this.closedError);
  }
  readReply(ms = this.timeoutMs) {
    if (this.replies.length) return Promise.resolve(this.replies.shift());
    if (this.closedError) return Promise.reject(this.closedError);
    return withTimeout(new Promise((resolve, reject) => this.waiters.push({ resolve, reject })), ms, 'Réponse FTP', () => this.destroy(fail('delai_depasse', 'Réponse FTP : délai dépassé.', 504)));
  }
  /** Envoie une ligne de commande (la ligne n'est jamais reprise dans les erreurs : PASS y est transmis). */
  write(line) {
    if (this.closedError) throw this.closedError;
    checkLine(line, 'commande FTP', { max: 4096 });
    this.socket.write(`${line}\r\n`, 'utf8');
  }
  async final(verb, expected) {
    let r = await this.readReply();
    while (r.code >= 100 && r.code < 200) r = await this.readReply(); // réponses préliminaires
    if (!expected.includes(Math.floor(r.code / 100)) && !expected.includes(r.code)) {
      throw fail('reponse_ftp', `${verb} : ${r.code} ${r.text.split('\n')[0]}`.slice(0, 300), r.code >= 500 ? 502 : 503);
    }
    return r;
  }
  async cmd(verb, arg, expected) {
    this.write(arg === undefined ? verb : `${verb} ${arg}`);
    return this.final(verb, expected);
  }
  /** Sérialise les opérations : un seul échange à la fois sur le canal de contrôle. */
  run(fn) {
    const next = this.queue.then(() => { if (this.closedError) throw this.closedError; return fn(); });
    this.queue = next.catch(() => {});
    return next;
  }

  // ── Connexion ───────────────────────────────────────────────────────────────────────────────
  async connect({ utilisateur, motDePasse } = {}) {
    if (net.isIP(this.host) && !this.allowPrivate && isPrivateAddress(this.host)) throw blockedPrivate();
    const lookup = guardedLookup(this.allowPrivate);
    const tlsOpts = () => ({ servername: this.servername, rejectUnauthorized: this.verify, minVersion: 'TLSv1.2' });
    const socket = await withTimeout(new Promise((resolve, reject) => {
      const s = this.securite === 'implicite'
        ? tls.connect({ host: this.host, port: this.port, lookup, ...tlsOpts() })
        : net.connect({ host: this.host, port: this.port, lookup });
      s.once(this.securite === 'implicite' ? 'secureConnect' : 'connect', () => resolve(s));
      s.once('error', (e) => reject(e.code === 'ERR_BLOCKED' || e.code === 'adresse_privee_refusee' ? e : fail('connexion_impossible', `Connexion impossible à ${this.host}:${this.port} (${e.code ?? e.message}).`, 502)));
    }), this.timeoutMs, 'Connexion', () => {});
    this.remote = socket.remoteAddress; this.tls = this.securite === 'implicite';
    if (!this.allowPrivate && isPrivateAddress(this.remote)) { socket.destroy(); throw blockedPrivate(); }
    this.attach(socket);
    try {
      await this.final('accueil', [2]);
      if (this.securite === 'explicite') {
        try { await this.cmd('AUTH', 'TLS', [2]); } catch (e) {
          if (e.code === 'reponse_ftp') throw fail('tls_refuse', 'Le serveur refuse FTPS (AUTH TLS). Aucun repli en clair : utilisez securite="aucune" seulement si vous acceptez que le mot de passe circule en clair.', 495);
          throw e;
        }
        this.socket.removeAllListeners('data'); this.socket.removeAllListeners('close'); this.socket.removeAllListeners('error');
        const secured = await withTimeout(new Promise((resolve, reject) => {
          const t = tls.connect({ socket: this.socket, ...tlsOpts() });
          t.once('secureConnect', () => resolve(t));
          t.once('error', (e) => reject(fail('tls_echec', `Échec TLS : ${e.code ?? e.message}`, 495)));
        }), this.timeoutMs, 'TLS', () => this.socket.destroy());
        this.attach(secured); this.tls = true;
      }
      if (this.tls) { await this.cmd('PBSZ', '0', [2]); await this.cmd('PROT', 'P', [2]); }
      const user = utilisateur === undefined || utilisateur === '' ? 'anonymous' : checkLine(utilisateur, 'utilisateur', { max: 256 });
      const pass = utilisateur === undefined || utilisateur === '' ? 'anonymous@' : checkLine(motDePasse ?? '', 'mot de passe', { max: 512, allowEmpty: true });
      this.user = user;
      let r = await this.cmd('USER', user, [2, 3]);
      if (r.code === 331 || r.code === 332) {
        if (r.code === 332) throw fail('compte_requis', 'Ce serveur demande un compte (ACCT), non pris en charge.', 501);
        this.write(`PASS ${pass}`);
        try { r = await this.final('PASS', [2]); } catch (e) { throw e.code === 'reponse_ftp' ? fail('authentification_refusee', `Authentification refusée (${e.message.replace(/^PASS : /, '')}).`, 401) : e; }
      }
      try { const f = await this.cmd('FEAT', undefined, [2]); for (const l of f.lines.slice(1)) { const t = l.trim().toUpperCase(); if (t) this.features.add(t.split(' ')[0]); } } catch (e) { if (e.code !== 'reponse_ftp') throw e; }
      await this.cmd('TYPE', 'I', [2]);
      if (this.features.has('UTF8')) { try { await this.cmd('OPTS', 'UTF8 ON', [2]); } catch (e) { if (e.code !== 'reponse_ftp') throw e; } }
    } catch (e) { this.destroy(e); throw e; }
    this.connected = true;
    return this;
  }
  async disconnect() {
    if (this.closedError) return;
    try { this.write('QUIT'); await Promise.race([this.readReply(2000).catch(() => {}), new Promise((r) => setTimeout(r, 2000))]); } catch { /* ignoré */ }
    this.destroy(fail('session_fermee', 'Session FTP fermée.', 409));
  }

  // ── Canal de données ────────────────────────────────────────────────────────────────────────
  async openData() {
    let port;
    try { port = parseEpsv((await this.cmd('EPSV', undefined, [229])).text); } catch (e) {
      if (e.code !== 'reponse_ftp' && e.code !== 'reponse_invalide') throw e;
      if (net.isIPv6(this.remote)) throw fail('passif_indisponible', 'Mode passif étendu (EPSV) refusé en IPv6.', 502);
      port = parsePasv((await this.cmd('PASV', undefined, [227])).text);
    }
    return withTimeout(new Promise((resolve, reject) => {
      // Toujours l'adresse du canal de contrôle (déjà contrôlée) : jamais celle annoncée par le serveur.
      const s = this.tls
        ? tls.connect({ host: this.remote, port, servername: this.servername, rejectUnauthorized: this.verify, minVersion: 'TLSv1.2', session: this.socket.getSession?.() })
        : net.connect({ host: this.remote, port });
      s.once(this.tls ? 'secureConnect' : 'connect', () => { s.setTimeout(this.timeoutMs, () => s.destroy(fail('delai_depasse', 'Transfert : délai d’inactivité dépassé.', 504))); resolve(s); });
      s.once('error', (e) => reject(fail('donnees_impossibles', `Canal de données impossible (${e.code ?? e.message}).`, 502)));
    }), this.timeoutMs, 'Canal de données', () => {});
  }
  /** Ouvre le canal de données puis envoie `verb arg` ; exécute `transfer(data)` puis lit la réponse finale. */
  async withData(verb, arg, transfer) {
    const data = await this.openData();
    try {
      this.write(arg === undefined ? verb : `${verb} ${arg}`);
      let r = await this.readReply();
      if (r.code >= 400) throw fail('reponse_ftp', `${verb} : ${r.code} ${r.text.split('\n')[0]}`.slice(0, 300), r.code >= 500 ? 502 : 503);
      if (r.code >= 200) { /* certains serveurs répondent directement 2xx */ }
      const result = await transfer(data);
      if (r.code < 200) r = await this.final(verb, [2]);
      return result;
    } catch (e) {
      data.destroy();
      // Un transfert interrompu laisse le canal de contrôle dans un état incertain : on ferme la session.
      if (e.code !== 'reponse_ftp') this.destroy(e);
      throw e;
    }
  }

  // ── Opérations ──────────────────────────────────────────────────────────────────────────────
  static path(p, label = 'chemin') { return checkLine(p, label); }
  async pwd() { return parsePath((await this.cmd('PWD', undefined, [257])).text); }
  async cwd(p) { await this.cmd('CWD', FtpClient.path(p), [2]); return this.pwd(); }
  async noop() { const t = Date.now(); await this.cmd('NOOP', undefined, [2]); return Date.now() - t; }
  async size(p) { const r = await this.cmd('SIZE', FtpClient.path(p), [213]); const n = Number(r.text.trim()); if (!Number.isInteger(n) || n < 0) throw fail('reponse_invalide', 'Réponse SIZE illisible.', 502); return n; }
  async mdtm(p) { const r = await this.cmd('MDTM', FtpClient.path(p), [213]); return parseTimeval(r.text.trim().split(/\s+/).pop()); }
  async mkdir(p) { return parsePath((await this.cmd('MKD', FtpClient.path(p), [257])).text); }
  async rmdir(p) { await this.cmd('RMD', FtpClient.path(p), [2]); }
  async remove(p) { await this.cmd('DELE', FtpClient.path(p), [2]); }
  async rename(from, to) { await this.cmd('RNFR', FtpClient.path(from, 'ancien nom'), [3]); await this.cmd('RNTO', FtpClient.path(to, 'nouveau nom'), [2]); }

  async list(p) {
    let arg = p === undefined || p === '' ? undefined : FtpClient.path(p);
    if (arg && arg.startsWith('-')) arg = `./${arg}`; // jamais pris pour des options de LIST
    const mlsd = this.features.has('MLST') || this.features.has('MLSD');
    const verb = mlsd ? 'MLSD' : 'LIST';
    const chunks = []; let total = 0;
    await this.withData(verb, arg, async (data) => {
      for await (const c of data) { total += c.length; if (total > MAX_LISTING_BYTES) throw fail('listing_trop_gros', 'Listing trop volumineux (8 Mio maximum).', 413); chunks.push(c); }
    });
    return parseListing(Buffer.concat(chunks).toString('utf8'), mlsd ? 'mlsd' : 'list');
  }
  /** Télécharge vers un flux d'écriture ; retourne le nombre d'octets. */
  async download(remote, writable, maxBytes) {
    const p = FtpClient.path(remote, 'fichier distant'); let count = 0;
    await this.withData('RETR', p, async (data) => {
      const limit = new Limit(maxBytes);
      await pipeline(data, limit, writable); count = limit.count;
    });
    return count;
  }
  /** Envoie un flux de lecture ; retourne le nombre d'octets. */
  async upload(readable, remote, maxBytes) {
    const p = FtpClient.path(remote, 'fichier distant'); let count = 0;
    await this.withData('STOR', p, async (data) => {
      const limit = new Limit(maxBytes);
      await pipeline(readable, limit, data); count = limit.count;
    });
    return count;
  }
}
