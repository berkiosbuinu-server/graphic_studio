/**
 * KConnect — transport IP et découverte pour KPartage.
 *
 * Fournit à KPartage un transport conforme à son contrat (`send`, `onReceive`) au-dessus de TCP, et une découverte par
 * balises UDP. Fonctionne sur toute liaison qui donne une adresse IP locale : Wi-Fi, Ethernet, point d'accès mobile,
 * Wi-Fi Direct (une fois le groupe formé par le système), partage de connexion Bluetooth.
 *
 * Sécurité (en plus de celle de KPartage) :
 *   - par défaut, seules les adresses du réseau local sont acceptées (entrant et sortant) ;
 *   - pour un appareil VÉRIFIÉ, chaque trame est scellée en AES-256-GCM : un faux point d'accès ne peut ni lire ni répondre ;
 *   - la découverte est invisible par défaut ; l'échange de cartes exige une fenêtre d'appairage ouverte par l'utilisateur ;
 *   - limites : 32 connexions simultanées, 120 requêtes/min/adresse, trames ≤ 2 Mio, délai 10 s.
 */
import net from 'node:net';
import { EventEmitter } from 'node:events';
import { fail } from '../../kpartage/src/errors.mjs';
import { validateCard } from '../../kpartage/src/identity.mjs';
import { Discovery, DEFAULT_UDP_PORT } from './discovery.mjs';
import { FrameReader, encodeFrame } from './frames.mjs';
import { checkEndpoint, isPrivateAddress, listLiaisons } from './liaisons.mjs';
import { randomBytes } from 'node:crypto';

export const VERSION = '1.0.0';
export const DEFAULT_TCP_PORT = 47600;
const LIMITS = Object.freeze({ maxConnections: 32, perIpPerMinute: 120, timeoutMs: 10000, neighborTtlMs: 20000, pairingMaxMs: 10 * 60 * 1000, pairingMaxExchanges: 10, searchMaxMs: 10000 });

export class KConnect extends EventEmitter {
  #partage; #server = null; #discovery = null; #transport = null; #handler = null;
  #endpoints = new Map(); #neighbors = new Map(); #rate = new Map(); #active = 0;
  #pairingUntil = 0; #pairingLeft = 0; #started = false; #port = 0;

  constructor(partage, { allowPublic = false, now = Date.now, cibles = null, intervalMs } = {}) {
    super();
    this.#partage = partage;
    this.allowPublic = allowPublic; this.now = now; this.cibles = cibles; this.intervalMs = intervalMs;
  }

  get actif() { return this.#started; }
  get port() { return this.#port; }

  /* ───────────── Cycle de vie ───────────── */

  async demarrer({ port = DEFAULT_TCP_PORT, udpPort = DEFAULT_UDP_PORT, visible = false, host = '0.0.0.0' } = {}) {
    if (this.#started) throw fail('deja_demarre', 'KConnect est déjà démarré.', 409);
    if (this.#partage.etat().transport === 'memoire') throw fail('transport_actif', 'Des appareils simulés sont actifs : ils utilisent le transport mémoire.', 409);
    if (!Number.isInteger(port) || port < 0 || port > 65535 || !Number.isInteger(udpPort) || udpPort < 0 || udpPort > 65535) throw fail('port_invalide', 'Port invalide.');
    const server = net.createServer((sock) => this.#onConnection(sock));
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => { server.off('error', reject); resolve(); }); });
    this.#server = server; this.#port = server.address().port;
    const discovery = new Discovery({ carte: () => this.#partage.carte(), tcpPort: () => this.#port, cibles: () => this.#targets(udpPort), udpPort, intervalMs: this.intervalMs, now: this.now });
    discovery.on('voisin', (v) => this.#onBeacon(v));
    discovery.on('erreur', () => {});
    try { await discovery.demarrer(host); } catch (e) { server.close(); this.#server = null; throw fail('decouverte_indisponible', `Découverte impossible : ${e.code ?? e.message}`, 503); }
    this.#discovery = discovery;
    this.#transport = this.#makeTransport();
    this.#partage.attacherTransport(this.#transport);
    this.#started = true;
    discovery.setVisible(visible);
    this.emit('demarre', this.etat());
    return this.etat();
  }

  async arreter() {
    if (!this.#started) return this.etat();
    this.#started = false;
    if (this.#partage.etat().transport === 'kconnect') this.#partage.detacherTransport();
    await this.#discovery.arreter();
    await new Promise((r) => { this.#server.close(r); this.#server.closeAllConnections?.(); });
    this.#server = null; this.#discovery = null; this.#pairingUntil = 0; this.#neighbors.clear(); this.#endpoints.clear();
    this.emit('arrete');
    return this.etat();
  }

  setVisible(visible) {
    if (!this.#started) throw fail('non_demarre', 'Démarrez KConnect d\'abord.', 409);
    this.#discovery.setVisible(visible);
    return this.etat();
  }

  /* ───────────── État et voisins ───────────── */

  etat() {
    const now = this.now();
    return {
      actif: this.#started, port: this.#started ? this.#port : null, udp: this.#started ? this.#discovery.udpPort : null,
      visible: this.#started ? this.#discovery.visible : false, appairageOuvert: this.#pairingUntil > now,
      appairageExpire: this.#pairingUntil > now ? this.#pairingUntil : null, voisins: this.voisins().length, reseauLocalSeulement: !this.allowPublic,
    };
  }

  liaisons() { return listLiaisons(); }

  voisins() {
    const t = this.now();
    for (const [id, v] of this.#neighbors) if (t - v.vuLe > LIMITS.neighborTtlMs && v.source === 'balise') this.#neighbors.delete(id);
    const known = new Map(this.#partage.appareils().map((d) => [d.id, d]));
    return [...this.#neighbors.values()].sort((a, b) => a.nom.localeCompare(b.nom)).map((v) => ({
      id: v.id, nom: v.nom, plateforme: v.plateforme, empreinte: v.empreinte, adresse: v.adresse, port: v.port, vuLe: v.vuLe, source: v.source,
      connu: known.has(v.id), confiance: known.get(v.id)?.confiance ?? 'inconnu', carte: { id: v.id, nom: v.nom, plateforme: v.plateforme, cle: v.cle },
    }));
  }

  async rechercher(delaiMs = 1500) {
    if (!this.#started) throw fail('non_demarre', 'Démarrez KConnect d\'abord.', 409);
    const d = Math.min(Math.max(Number(delaiMs) || 0, 100), LIMITS.searchMaxMs);
    this.#discovery.rechercher();
    await new Promise((r) => setTimeout(r, d));
    return this.voisins();
  }

  #targets(udpPort) {
    if (this.cibles) return this.cibles.map((c) => (typeof c === 'string' ? { adresse: c, port: udpPort } : c));
    const list = new Set(['255.255.255.255']);
    for (const l of listLiaisons()) if (l.diffusion) list.add(l.diffusion);
    return [...list].map((adresse) => ({ adresse, port: udpPort }));
  }

  #remember(card, adresse, port, source) {
    const prev = this.#neighbors.get(card.id);
    this.#neighbors.set(card.id, { id: card.id, nom: card.nom, plateforme: card.plateforme, cle: card.cle, empreinte: card.empreinte, adresse, port, vuLe: this.now(), source: prev?.source === 'manuel' ? 'manuel' : source });
  }

  async #onBeacon({ carte, adresse, port }) {
    if (!this.allowPublic && !isPrivateAddress(adresse)) return;
    const known = this.#partage.appareils().find((d) => d.id === carte.id);
    const current = this.#endpoints.get(carte.id);
    if (known?.bloque) return;
    // Appareil vérifié dont l'adresse change : on ne bascule qu'après un ping scellé réussi (une balise est usurpable).
    if (known?.confiance === 'verifie' && current && (current.adresse !== adresse || current.port !== port)) {
      if (!(await this.#probe(carte.id, { adresse, port }))) return;
    }
    this.#endpoints.set(carte.id, { adresse, port });
    const fresh = !this.#neighbors.has(carte.id);
    this.#remember(carte, adresse, port, 'balise');
    if (fresh) this.emit('voisin', this.voisins().find((v) => v.id === carte.id));
  }

  /* ───────────── Appairage réseau ───────────── */

  ouvrirAppairage(dureeSecondes = 120) {
    if (!this.#started) throw fail('non_demarre', 'Démarrez KConnect d\'abord.', 409);
    const ms = Math.min(Math.max(Number(dureeSecondes) * 1000 || 0, 10000), LIMITS.pairingMaxMs);
    this.#pairingUntil = this.now() + ms; this.#pairingLeft = LIMITS.pairingMaxExchanges;
    return this.etat();
  }

  fermerAppairage() { this.#pairingUntil = 0; return this.etat(); }

  /** Échange les cartes avec un voisin (qui doit avoir ouvert l'appairage) et retourne l'appareil + code à comparer. */
  async appairer(voisinId) {
    if (!this.#started) throw fail('non_demarre', 'Démarrez KConnect d\'abord.', 409);
    const v = this.#neighbors.get(voisinId);
    if (!v) throw fail('voisin_inconnu', 'Voisin inconnu : lancez une recherche ou ajoutez son adresse.', 404);
    const res = await this.#request({ adresse: v.adresse, port: v.port }, { t: 'echange', carte: this.#partage.carte(), p: this.#port });
    if (!res.ok) throw fail(res.code ?? 'appairage_refuse', res.code === 'appairage_ferme' ? 'L\'autre appareil n\'a pas ouvert l\'appairage.' : 'Appairage refusé.', 403);
    const card = validateCard(res.carte);
    if (card.id !== voisinId) throw fail('carte_incoherente', 'La carte reçue ne correspond pas au voisin choisi.', 403);
    this.#partage.enregistrerAppareil(card);
    this.#endpoints.set(card.id, { adresse: v.adresse, port: v.port });
    return this.#partage.appareil(card.id);
  }

  /** Ajoute un voisin à partir de son adresse IP (saisie manuelle ou QR code). Il doit être visible ou avoir ouvert l'appairage. */
  async ajouterPoint(adresse, port) {
    if (!this.#started) throw fail('non_demarre', 'Démarrez KConnect d\'abord.', 409);
    const ep = checkEndpoint(adresse, Number(port), { allowPublic: this.allowPublic });
    const res = await this.#request(ep, { t: 'carte' });
    if (!res.ok) throw fail(res.code ?? 'point_refuse', 'Cet appareil ne répond pas aux demandes de carte (invisible ?).', 403);
    const card = validateCard(res.carte);
    if (card.id === this.#partage.id) throw fail('appareil_local', 'C\'est cet appareil.');
    this.#endpoints.set(card.id, ep);
    this.#remember(card, ep.adresse, ep.port, 'manuel');
    return this.voisins().find((v) => v.id === card.id);
  }

  async ping(deviceId) {
    const ep = this.#endpoints.get(deviceId);
    if (!ep) throw fail('point_inconnu', 'Adresse de cet appareil inconnue.', 404);
    const t0 = Date.now();
    const ok = await this.#probe(deviceId, ep);
    return { ok, latenceMs: ok ? Date.now() - t0 : null };
  }

  async #probe(deviceId, ep) {
    const verified = this.#partage.appareils().find((d) => d.id === deviceId)?.confiance === 'verifie';
    try {
      if (!verified) { const r = await this.#request(ep, { t: 'ping' }); return r.ok === true; }
      const n = randomBytes(12).toString('base64url');
      const r = await this.#request(ep, { t: 'ping', de: this.#partage.id, sealed: this.#partage.sceller(deviceId, JSON.stringify({ n })) });
      return typeof r.sealed === 'string' && JSON.parse(this.#partage.desceller(deviceId, r.sealed)).n === n;
    } catch { return false; }
  }

  /* ───────────── Transport pour KPartage ───────────── */

  #makeTransport() {
    const self = this;
    return {
      nom: 'kconnect',
      onReceive(fn) { self.#handler = fn; },
      async send(deviceId, encoded) {
        const ep = self.#endpoints.get(deviceId);
        if (!ep) throw fail('hors_ligne', 'Adresse de l\'appareil inconnue : il n\'a pas été découvert.', 503);
        const verified = self.#partage.appareils().find((d) => d.id === deviceId)?.confiance === 'verifie';
        if (!verified) return self.#request(ep, { t: 'env', d: encoded, p: self.#port });
        const res = await self.#request(ep, { t: 'env', de: self.#partage.id, sealed: self.#partage.sceller(deviceId, JSON.stringify({ d: encoded, p: self.#port })) });
        if (typeof res.sealed !== 'string') throw fail('reponse_non_authentique', 'Réponse non authentifiée : appareil usurpé ?', 502);
        return JSON.parse(self.#partage.desceller(deviceId, res.sealed));
      },
    };
  }

  #request(ep, payload) {
    return new Promise((resolve, reject) => {
      const sock = net.connect({ host: ep.adresse, port: ep.port });
      const reader = new FrameReader();
      let done = false;
      const end = (fn, v) => { if (done) return; done = true; sock.destroy(); fn(v); };
      sock.setTimeout(LIMITS.timeoutMs, () => end(reject, fail('hors_ligne', 'Délai dépassé.', 503)));
      sock.on('connect', () => sock.write(encodeFrame(payload)));
      sock.on('data', (c) => { try { const [f] = reader.push(c); if (f) end(resolve, f); } catch (e) { end(reject, e); } });
      sock.on('error', () => end(reject, fail('hors_ligne', 'Appareil injoignable.', 503)));
      sock.on('close', () => end(reject, fail('hors_ligne', 'Connexion fermée sans réponse.', 503)));
    });
  }

  /* ───────────── Serveur ───────────── */

  #allow(ip) {
    const t = this.now();
    const e = this.#rate.get(ip);
    if (!e || t - e.t0 > 60000) { this.#rate.set(ip, { t0: t, n: 1 }); if (this.#rate.size > 1000) for (const [k, v] of this.#rate) if (t - v.t0 > 60000) this.#rate.delete(k); return true; }
    return ++e.n <= LIMITS.perIpPerMinute;
  }

  #onConnection(sock) {
    const ip = sock.remoteAddress ?? '';
    if ((!this.allowPublic && !isPrivateAddress(ip)) || this.#active >= LIMITS.maxConnections || !this.#allow(ip)) { sock.destroy(); return; }
    this.#active += 1;
    sock.setTimeout(LIMITS.timeoutMs, () => sock.destroy());
    sock.setNoDelay(true);
    const reader = new FrameReader();
    let handled = false;
    sock.on('error', () => {});
    sock.on('close', () => { this.#active -= 1; });
    sock.on('data', async (chunk) => {
      if (handled) return;
      let frames;
      try { frames = reader.push(chunk); } catch { sock.destroy(); return; }
      if (!frames.length) return;
      handled = true;
      let res;
      try { res = await this.#handle(frames[0], ip); } catch (e) { res = { ok: false, code: e?.code ?? 'erreur' }; }
      if (!sock.destroyed) sock.end(encodeFrame(res));
    });
  }

  async #handle(req, ip) {
    switch (req.t) {
      case 'env': return this.#handleEnvelope(req, ip);
      case 'ping': {
        if (typeof req.sealed !== 'string') return { ok: true };
        const inner = JSON.parse(this.#partage.desceller(String(req.de), req.sealed));
        return { sealed: this.#partage.sceller(String(req.de), JSON.stringify({ n: inner.n })) };
      }
      case 'carte':
        if (!this.#discovery?.visible && this.#pairingUntil <= this.now()) return { ok: false, code: 'invisible' };
        return { ok: true, carte: this.#partage.carte() };
      case 'echange': {
        if (this.#pairingUntil <= this.now() || this.#pairingLeft <= 0) return { ok: false, code: 'appairage_ferme' };
        const card = validateCard(req.carte);
        if (card.id === this.#partage.id) return { ok: false, code: 'appareil_local' };
        this.#pairingLeft -= 1;
        this.#partage.enregistrerAppareil(card);
        if (Number.isInteger(req.p) && req.p > 0 && req.p < 65536) { this.#endpoints.set(card.id, { adresse: ip, port: req.p }); this.#remember(card, ip, req.p, 'appairage'); }
        this.emit('appairage-recu', this.#partage.appareil(card.id));
        return { ok: true, carte: this.#partage.carte() };
      }
      default: return { ok: false, code: 'requete_inconnue' };
    }
  }

  async #handleEnvelope(req, ip) {
    let text, port, sealedFor = null;
    if (typeof req.sealed === 'string') {
      sealedFor = String(req.de);
      const inner = JSON.parse(this.#partage.desceller(sealedFor, req.sealed)); // lève si faux : trame ignorée
      text = inner.d; port = inner.p;
    } else { text = req.d; port = req.p; }
    if (typeof text !== 'string') return { ok: false, code: 'enveloppe_invalide' };
    const result = this.#handler ? await this.#handler(text) : await this.#partage.recevoir(text);
    if (result?.ok && !result.doublon && Number.isInteger(port) && port > 0 && port < 65536) {
      let senderId = sealedFor;
      if (!senderId) { try { senderId = JSON.parse(text)?.from?.id; } catch { senderId = null; } }
      // Adresse apprise d'une trame : fiable si scellée ; sinon seulement pour un appareil dont on n'a pas encore d'adresse.
      if (typeof senderId === 'string' && (sealedFor || !this.#endpoints.has(senderId))) this.#endpoints.set(senderId, { adresse: ip, port });
    }
    const safe = { ok: Boolean(result?.ok), ...(result?.code ? { code: result.code } : {}), ...(result?.doublon ? { doublon: true } : {}) };
    return sealedFor ? { sealed: this.#partage.sceller(sealedFor, JSON.stringify(safe)) } : safe;
  }
}
