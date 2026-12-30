/**
 * Découverte UDP : balises de diffusion contenant la CARTE PUBLIQUE de l'appareil (id, nom, plateforme, clé publique) et son
 * port TCP. Une balise n'est qu'un INDICE d'adresse : elle n'authentifie rien (n'importe qui peut en émettre). La confiance
 * vient de KPartage (identifiant = hachage de la clé, appairage par code, trames chiffrées pour les appareils vérifiés).
 */
import dgram from 'node:dgram';
import { EventEmitter } from 'node:events';
import { validateCard } from '../../kpartage/src/identity.mjs';

export const DEFAULT_UDP_PORT = 47601;
const MAX_DATAGRAM = 1024;

export class Discovery extends EventEmitter {
  #socket = null; #timer = null; #visible = false;

  /**
   * @param {object} o
   * @param {() => object} o.carte      carte publique locale
   * @param {() => number} o.tcpPort    port TCP d'écoute
   * @param {Array<{adresse:string,port:number}>} o.cibles  destinations des balises / recherches
   */
  constructor({ carte, tcpPort, cibles, udpPort = DEFAULT_UDP_PORT, intervalMs = 4000, now = Date.now }) {
    super();
    Object.assign(this, { carte, tcpPort, cibles, udpPort, intervalMs, now });
  }

  get visible() { return this.#visible; }

  async demarrer(host = '0.0.0.0') {
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    this.#socket = socket;
    socket.on('error', (e) => this.emit('erreur', e));
    socket.on('message', (msg, rinfo) => this.#onMessage(msg, rinfo));
    await new Promise((resolve, reject) => { socket.once('error', reject); socket.bind(this.udpPort, host, () => { socket.off('error', reject); resolve(); }); });
    try { socket.setBroadcast(true); } catch { /* interface sans diffusion */ }
    this.udpPort = socket.address().port;
  }

  async arreter() {
    clearInterval(this.#timer); this.#timer = null; this.#visible = false;
    const s = this.#socket; this.#socket = null;
    if (s) await new Promise((r) => s.close(r));
  }

  setVisible(visible) {
    this.#visible = Boolean(visible);
    clearInterval(this.#timer); this.#timer = null;
    if (this.#visible) {
      this.#beacon('balise');
      this.#timer = setInterval(() => this.#beacon('balise'), this.intervalMs);
      this.#timer.unref?.();
    }
  }

  /** Demande aux appareils visibles de répondre par une balise. */
  rechercher() { this.#beacon('recherche'); }

  #packet(kind) { return Buffer.from(JSON.stringify({ kc: 1, k: kind, carte: this.carte(), port: this.tcpPort(), ts: this.now() })); }

  #beacon(kind, only = null) {
    if (!this.#socket) return;
    const data = this.#packet(kind);
    for (const c of only ? [only] : this.cibles()) this.#socket.send(data, c.port, c.adresse, () => {});
  }

  #onMessage(msg, rinfo) {
    if (msg.length > MAX_DATAGRAM) return;
    let m;
    try { m = JSON.parse(msg.toString('utf8')); } catch { return; }
    if (m?.kc !== 1 || !['balise', 'recherche'].includes(m.k) || !Number.isInteger(m.port) || m.port < 1 || m.port > 65535) return;
    let card;
    try { card = validateCard(m.carte); } catch { return; }
    if (card.id === this.carte().id) return;
    if (m.k === 'recherche') { if (this.#visible) this.#beacon('balise', { adresse: rinfo.address, port: rinfo.port }); return; }
    this.emit('voisin', { carte: card, adresse: rinfo.address, port: m.port });
  }
}
