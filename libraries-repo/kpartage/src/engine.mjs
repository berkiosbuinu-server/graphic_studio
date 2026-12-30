/**
 * KPartage — moteur de partage BERKIOS.
 *
 * Ce moteur gère tout ce qui est commun à une application de partage : identité, appareils connus (appairés, favoris,
 * bloqués), mode de réception, offres envoyées/reçues, boîte de réception, historique. Il ne déplace aucun octet de
 * fichier lui-même : l'acheminement est délégué à un `transport` (KConnect pour la découverte et la connexion,
 * KTransfer pour les transferts). Texte et presse-papiers voyagent directement dans l'enveloppe.
 *
 * Contrat du transport (tous les membres sont optionnels sauf `send`) :
 *   send(deviceId, enveloppeTexte, { appareil }) → { ok:boolean, code? }   (peut aussi lever une erreur : hors ligne)
 *   onReceive(handler)                              le moteur s'y abonne ; handler(enveloppeTexte, meta) → Promise<{ok}>
 *   fetch({ offre, de, element, cibleAbs, workspace }) → Promise<void>      écrit l'élément à `cibleAbs` (sans écraser)
 *   nom                                                                      libellé affiché dans `etat()`
 */
import { EventEmitter } from 'node:events';
import os from 'node:os';
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import path from 'node:path';
import { lstatSync, mkdirSync } from 'node:fs';
import { fail } from './errors.mjs';
import { DEFAULT_LIMITS, PROTOCOL_VERSION, RECEPTION_MODES, STATE_FORMAT, VERSION } from './constants.mjs';
import { asJson, displayText, ID_PATTERN, newId, safeName } from './util.mjs';
import { confine, freeName, hashFile, prepareWorkspace, relative } from './fs-safe.mjs';
import { createIdentity, currentPlatform, deriveLinkKey, fingerprint, pairingCode, samePairingCode, validateCard } from './identity.mjs';
import { buildEnvelope, decodeEnvelope, encodeEnvelope, signEnvelope, verifyEnvelope } from './protocol.mjs';
import { MemoryStore } from './store.mjs';
import { describeApplication, describeClipboard, describeFile, describeFolder, describeText, sanitizeIncomingItem } from './items.mjs';

const DEVICE_ID = /^kp_[a-z2-7]{20}$/;
const FINAL_OUT = new Set(['refusee', 'annulee', 'expiree', 'terminee', 'echec']);
const FINAL_IN = new Set(['refusee', 'annulee', 'expiree', 'terminee']);
const clone = (v) => structuredClone(v);

export class KPartage extends EventEmitter {
  #s; #store; #root; #now; #limits; #transport = null;

  constructor({ workspace, store = new MemoryStore(), nom, plateforme, transport = null, now = Date.now, limits = {}, dossierReception = 'partage-recus' } = {}) {
    super();
    this.#root = prepareWorkspace(workspace);
    this.#store = store;
    this.#now = now;
    this.#limits = Object.freeze({ ...DEFAULT_LIMITS, ...limits });
    const loaded = store.load();
    if (loaded) {
      this.#s = loaded;
    } else {
      this.#s = {
        format: STATE_FORMAT,
        identity: createIdentity({ nom: displayText(nom, this.#limits.maxDeviceNameLength, displayText(os.hostname(), 64, 'Appareil')), plateforme: plateforme ?? currentPlatform(), now: now() }),
        settings: { reception: 'inactif', dossierReception: safeName(dossierReception, 'partage-recus') },
        devices: {}, offers: {}, elements: {}, history: [], seen: [],
      };
      this.#commit();
    }
    this.purger();
    if (transport) this.attacherTransport(transport);
  }

  get id() { return this.#s.identity.id; }
  get workspace() { return this.#root; }
  get limites() { return this.#limits; }

  /* ───────────── Aides internes ───────────── */

  #commit() { this.#store.save(this.#s); }

  #log(evenement, { offre = null, appareil = null, details = null } = {}) {
    this.#s.history.push({ id: newId('hi', 6), ts: this.#now(), evenement, offre, appareil, details });
    if (this.#s.history.length > this.#limits.maxHistory) this.#s.history.splice(0, this.#s.history.length - this.#limits.maxHistory);
  }

  #card() { const i = this.#s.identity; return { id: i.id, nom: i.nom, plateforme: i.plateforme, cle: i.clePublique }; }

  #device(id) {
    if (typeof id !== 'string' || !DEVICE_ID.test(id)) throw fail('appareil_invalide', 'Identifiant d\'appareil invalide.');
    const d = this.#s.devices[id];
    if (!d) throw fail('appareil_inconnu', 'Appareil inconnu.', 404);
    return d;
  }

  #viewDevice(d, { code = false } = {}) {
    const v = { id: d.id, nom: d.nom, plateforme: d.plateforme, cle: d.cle, empreinte: d.empreinte, confiance: d.confiance, favori: d.favori, bloque: d.bloque, ajouteLe: d.ajouteLe, vuLe: d.vuLe };
    if (code && d.confiance === 'non-verifie' && d.linkKey) v.codeAppairage = pairingCode(d.linkKey);
    return v;
  }

  #offer(id, sens) {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw fail('offre_invalide', 'Identifiant d\'offre invalide.');
    const o = this.#s.offers[id];
    if (!o || o.sens !== sens) throw fail('offre_inconnue', 'Offre inconnue.', 404);
    return o;
  }

  #viewOffer(o) { const { sources, ...rest } = o; return clone(rest); }

  #expire(o) {
    const t = this.#now();
    const finals = o.sens === 'sortante' ? FINAL_OUT : FINAL_IN;
    if (!finals.has(o.statut) && o.expireLe <= t && !(o.sens === 'entrante' && o.statut === 'acceptee')) {
      o.statut = 'expiree';
      this.#log('offre-expiree', { offre: o.id, appareil: o.sens === 'sortante' ? o.vers : o.de.id });
      return true;
    }
    return false;
  }

  async #send(deviceId, type, payload) {
    const d = this.#s.devices[deviceId];
    if (!this.#transport) return { ok: false, code: 'aucun_transport' };
    let envelope = buildEnvelope({ type, from: this.#card(), to: deviceId, payload, now: this.#now() });
    if (d?.confiance === 'verifie') envelope = signEnvelope(envelope, d.linkKey);
    try {
      const res = await this.#transport.send(deviceId, encodeEnvelope(envelope, this.#limits), { appareil: d ? this.#viewDevice(d) : null });
      return res && typeof res === 'object' ? res : { ok: true };
    } catch (e) {
      return { ok: false, code: e?.code ?? 'transport_indisponible', message: String(e?.message ?? e).slice(0, 200) };
    }
  }

  /* ───────────── Identité et état ───────────── */

  identite() {
    const c = this.#card();
    return { ...c, empreinte: fingerprint(c.cle), version: VERSION, protocole: PROTOCOL_VERSION };
  }

  /** Carte à transmettre à un autre appareil pour l'appairage (alias lisible de `identite()` sans métadonnées). */
  carte() { return this.#card(); }

  definirNom(nom) {
    const n = displayText(nom, this.#limits.maxDeviceNameLength);
    if (!n) throw fail('nom_invalide', 'Le nom de l\'appareil est vide.');
    this.#s.identity.nom = n;
    this.#log('nom-modifie');
    this.#commit();
    return this.identite();
  }

  etat() {
    const devices = Object.values(this.#s.devices);
    const count = (sens) => Object.values(this.#s.offers).filter((o) => o.sens === sens).reduce((acc, o) => { acc[o.statut] = (acc[o.statut] ?? 0) + 1; return acc; }, {});
    return {
      identite: this.identite(),
      reception: { mode: this.#s.settings.reception, dossier: this.#s.settings.dossierReception },
      appareils: { total: devices.length, verifies: devices.filter((d) => d.confiance === 'verifie').length, favoris: devices.filter((d) => d.favori).length, bloques: devices.filter((d) => d.bloque).length },
      offres: { sortantes: count('sortante'), entrantes: count('entrante') },
      enAttente: Object.values(this.#s.offers).filter((o) => o.sens === 'entrante' && o.statut === 'en-attente').length,
      transport: this.#transport ? String(this.#transport.nom ?? 'personnalise') : null,
    };
  }

  /* ───────────── Transport ───────────── */

  attacherTransport(transport) {
    if (!transport || typeof transport.send !== 'function') throw fail('transport_invalide', 'Un transport doit fournir send().');
    this.#transport = transport;
    transport.onReceive?.((encoded, meta) => this.recevoir(encoded, meta));
    return this;
  }

  detacherTransport() { this.#transport = null; }

  /* ───────────── Mode de réception ───────────── */

  activerReception(mode = 'tous') {
    if (!RECEPTION_MODES.includes(mode) || mode === 'inactif') throw fail('mode_invalide', 'Mode de réception : « tous » ou « favoris ». Utilisez desactiverReception() pour couper la réception.');
    this.#s.settings.reception = mode;
    this.#log('reception-activee', { details: { mode } });
    this.#commit();
    this.emit('reception-changee', { mode });
    return { mode, ecoute: Boolean(this.#transport) };
  }

  desactiverReception() {
    this.#s.settings.reception = 'inactif';
    this.#log('reception-desactivee');
    this.#commit();
    this.emit('reception-changee', { mode: 'inactif' });
    return { mode: 'inactif', ecoute: false };
  }

  modeReception() { return this.#s.settings.reception; }

  /* ───────────── Éléments à partager ───────────── */

  #register({ item, source = null }) {
    const t = this.#now();
    const elements = this.#s.elements;
    for (const [id, e] of Object.entries(elements)) if (t - e.creeLe > this.#limits.elementTtlMs) delete elements[id];
    if (Object.keys(elements).length >= this.#limits.maxElements) throw fail('trop_d_elements', 'Trop d\'éléments préparés : créez une offre ou attendez leur expiration.', 429);
    elements[item.id] = { item, source, creeLe: t };
    this.#commit();
    return clone(item);
  }

  async elementFichier(chemin) { return this.#register(await describeFile(this.#root, chemin, this.#limits)); }
  async elementDossier(chemin) { return this.#register(await describeFolder(this.#root, chemin, this.#limits)); }
  async elementApplication(chemin, options = {}) { return this.#register(await describeApplication(this.#root, chemin, this.#limits, asJson(options ?? {}, 'options') ?? {})); }
  async elementTexte(texte) { return this.#register({ item: describeText(texte, this.#limits) }); }
  async elementPressePapiers(texte) { return this.#register({ item: describeClipboard(texte, this.#limits) }); }

  /* ───────────── Appareils, appairage, favoris, blocage ───────────── */

  enregistrerAppareil(carte) {
    const card = validateCard(asJson(carte, 'carte'), this.#limits.maxDeviceNameLength);
    if (card.id === this.id) throw fail('appareil_local', 'Cette carte est celle de cet appareil.');
    let d = this.#s.devices[card.id];
    if (!d) {
      if (Object.keys(this.#s.devices).length >= this.#limits.maxDevices) throw fail('trop_d_appareils', 'Nombre maximal d\'appareils atteint.', 429);
      d = this.#s.devices[card.id] = { ...card, linkKey: null, confiance: 'non-verifie', favori: false, bloque: false, ajouteLe: this.#now(), vuLe: null, tentatives: 0, verrouJusqua: 0 };
      this.#log('appareil-ajoute', { appareil: card.id });
    } else {
      d.nom = card.nom; d.plateforme = card.plateforme;
      if (!d.cle) { d.cle = card.cle; d.empreinte = card.empreinte; d.confiance = 'non-verifie'; }
    }
    if (!d.linkKey) d.linkKey = deriveLinkKey(this.#s.identity, card.cle);
    this.#commit();
    const view = this.#viewDevice(d, { code: true });
    this.emit('appareil-ajoute', view);
    return view;
  }

  /** Un appareil, avec son code d'appairage s'il n'est pas encore vérifié (à afficher pour comparaison). */
  appareil(id) { return this.#viewDevice(this.#device(id), { code: true }); }

  /**
   * Scelle un texte pour un appareil VÉRIFIÉ (AES-256-GCM, clé dérivée de la clé de lien, direction liée à l'AAD).
   * Utilisé par les transports pour chiffrer leurs trames ; seul le vrai pair peut les ouvrir.
   */
  sceller(deviceId, texte) {
    const d = this.#device(deviceId);
    if (d.confiance !== 'verifie') throw fail('appareil_non_verifie', 'Seul un appareil vérifié peut recevoir des trames chiffrées.', 403);
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.#frameKey(d), iv);
    c.setAAD(Buffer.from(`${this.id}>${d.id}`));
    const ct = Buffer.concat([c.update(String(texte), 'utf8'), c.final()]);
    return Buffer.concat([iv, ct, c.getAuthTag()]).toString('base64url');
  }

  desceller(deviceId, scelle) {
    const d = this.#device(deviceId);
    if (d.confiance !== 'verifie') throw fail('appareil_non_verifie', 'Appareil non vérifié.', 403);
    try {
      const raw = Buffer.from(String(scelle), 'base64url');
      if (raw.length < 12 + 16) throw new Error('court');
      const x = createDecipheriv('aes-256-gcm', this.#frameKey(d), raw.subarray(0, 12));
      x.setAAD(Buffer.from(`${d.id}>${this.id}`));
      x.setAuthTag(raw.subarray(raw.length - 16));
      return Buffer.concat([x.update(raw.subarray(12, raw.length - 16)), x.final()]).toString('utf8');
    } catch { throw fail('dechiffrement_impossible', 'Trame illisible ou falsifiée.', 403); }
  }

  #frameKey(d) { return Buffer.from(hkdfSync('sha256', Buffer.from(d.linkKey, 'base64url'), Buffer.alloc(0), 'kconnect/frame/v1', 32)); }

  confirmerAppareil(id, code) {
    const d = this.#device(id);
    if (!d.linkKey) throw fail('appareil_sans_cle', 'Enregistrez d\'abord la carte de cet appareil.');
    if (d.confiance === 'verifie') return { verifie: true, appareil: this.#viewDevice(d), essaisRestants: this.#limits.pairingMaxAttempts };
    const t = this.#now();
    if (d.verrouJusqua > t) throw fail('appairage_verrouille', 'Trop d\'essais : réessayez plus tard.', 429);
    if (samePairingCode(pairingCode(d.linkKey), code)) {
      d.confiance = 'verifie'; d.tentatives = 0; d.verrouJusqua = 0;
      this.#log('appareil-verifie', { appareil: id });
      this.#commit();
      const view = this.#viewDevice(d);
      this.emit('appareil-verifie', view);
      return { verifie: true, appareil: view, essaisRestants: this.#limits.pairingMaxAttempts };
    }
    d.tentatives += 1;
    const restants = Math.max(0, this.#limits.pairingMaxAttempts - d.tentatives);
    if (d.tentatives >= this.#limits.pairingMaxAttempts) { d.verrouJusqua = t + this.#limits.pairingLockMs; d.tentatives = 0; }
    this.#log('appairage-echec', { appareil: id });
    this.#commit();
    return { verifie: false, appareil: this.#viewDevice(d), essaisRestants: restants };
  }

  oublierAppareil(id) {
    this.#device(id);
    delete this.#s.devices[id];
    this.#log('appareil-oublie', { appareil: id });
    this.#commit();
    return true;
  }

  appareils({ filtre } = {}) {
    let list = Object.values(this.#s.devices);
    if (filtre === 'verifies') list = list.filter((d) => d.confiance === 'verifie');
    else if (filtre === 'favoris') list = list.filter((d) => d.favori);
    else if (filtre === 'bloques') list = list.filter((d) => d.bloque);
    else if (filtre !== undefined && filtre !== null && filtre !== '' && filtre !== 'tous') throw fail('filtre_invalide', 'Filtre : tous, verifies, favoris ou bloques.');
    return list.sort((a, b) => a.nom.localeCompare(b.nom)).map((d) => this.#viewDevice(d));
  }

  favoriAjouter(id) {
    const d = this.#device(id);
    if (d.confiance !== 'verifie') throw fail('appareil_non_verifie', 'Seul un appareil dont le code d\'appairage a été confirmé peut devenir favori.', 403);
    if (d.bloque) throw fail('appareil_bloque', 'Débloquez d\'abord cet appareil.', 403);
    d.favori = true;
    this.#log('favori-ajoute', { appareil: id });
    this.#commit();
    return this.#viewDevice(d);
  }

  favoriRetirer(id) {
    const d = this.#device(id);
    d.favori = false;
    this.#log('favori-retire', { appareil: id });
    this.#commit();
    return this.#viewDevice(d);
  }

  favoris() { return this.appareils({ filtre: 'favoris' }); }

  bloquerAppareil(id, bloquer = true) {
    if (typeof id !== 'string' || !DEVICE_ID.test(id)) throw fail('appareil_invalide', 'Identifiant d\'appareil invalide.');
    const flag = bloquer === true || bloquer === 'true' || bloquer === 'vrai' || bloquer === 1 || bloquer === '1';
    let d = this.#s.devices[id];
    if (!d) {
      if (!flag) throw fail('appareil_inconnu', 'Appareil inconnu.', 404);
      if (Object.keys(this.#s.devices).length >= this.#limits.maxDevices) throw fail('trop_d_appareils', 'Nombre maximal d\'appareils atteint.', 429);
      const seen = Object.values(this.#s.offers).find((o) => o.sens === 'entrante' && o.de.id === id);
      d = this.#s.devices[id] = { id, nom: seen?.de.nom ?? 'Appareil', plateforme: seen?.de.plateforme ?? 'inconnue', cle: null, empreinte: seen?.de.empreinte ?? null, linkKey: null, confiance: 'inconnu', favori: false, bloque: false, ajouteLe: this.#now(), vuLe: null, tentatives: 0, verrouJusqua: 0 };
    }
    d.bloque = flag;
    if (flag) d.favori = false;
    this.#log(flag ? 'appareil-bloque' : 'appareil-debloque', { appareil: id });
    this.#commit();
    return this.#viewDevice(d);
  }

  /* ───────────── Offres sortantes ───────────── */

  creerOffre({ items, message = '', vers = null } = {}) {
    this.purger();
    let list = asJson(items, 'items');
    if (!Array.isArray(list)) list = [list];
    if (!list.length) throw fail('offre_vide', 'Une offre doit contenir au moins un élément.');
    if (list.length > this.#limits.maxItems) throw fail('offre_trop_grande', `Une offre contient au plus ${this.#limits.maxItems} éléments.`, 413);
    const elements = []; const sources = {}; const seen = new Set();
    for (const ref of list) {
      const id = typeof ref === 'string' ? ref : ref?.id;
      if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw fail('element_invalide', 'Élément invalide : fournissez un élément créé par partage-element-*.');
      if (seen.has(id)) continue;
      seen.add(id);
      const e = this.#s.elements[id];
      if (!e) throw fail('element_inconnu', 'Élément inconnu ou expiré : recréez-le.', 404);
      elements.push(clone(e.item));
      if (e.source) sources[id] = clone(e.source);
    }
    if (vers !== null && vers !== undefined && vers !== '') this.#device(vers);
    if (Object.values(this.#s.offers).length >= this.#limits.maxOffers) throw fail('trop_d_offres', 'Trop d\'offres conservées : purgez ou attendez leur expiration.', 429);
    const t = this.#now();
    const offer = {
      id: newId('of', 9), sens: 'sortante', statut: 'brouillon', vers: vers || null,
      message: displayText(message, this.#limits.maxMessageLength), elements, sources,
      taille: elements.reduce((n, i) => n + i.taille, 0), creeLe: t, expireLe: t + this.#limits.offerTtlMs, envoyeLe: null, repondueLe: null, raison: null, derniereErreur: null,
    };
    this.#s.offers[offer.id] = offer;
    for (const id of seen) delete this.#s.elements[id];
    this.#log('offre-creee', { offre: offer.id, appareil: offer.vers });
    this.#commit();
    return this.#viewOffer(offer);
  }

  #checkSources(o) {
    for (const item of o.elements) {
      const src = o.sources[item.id];
      if (!src) continue;
      const changed = () => fail('element_modifie', `« ${item.nom} » a changé depuis sa préparation : recréez l'élément.`, 409);
      if (item.type === 'dossier') {
        for (const f of item.fichiers) {
          const st = lstatSync(path.join(confine(this.#root, src.chemin), f.chemin), { throwIfNoEntry: false });
          if (!st || !st.isFile() || st.size !== f.taille || st.mtimeMs !== src.mtimes[f.chemin]) throw changed();
        }
      } else {
        const st = lstatSync(confine(this.#root, src.chemin), { throwIfNoEntry: false });
        if (!st || !st.isFile() || st.mtimeMs !== src.mtimeMs) throw changed();
      }
    }
  }

  async envoyerOffre(offerId, deviceId = null) {
    const o = this.#offer(offerId, 'sortante');
    if (this.#expire(o) || o.statut === 'expiree') { this.#commit(); throw fail('offre_expiree', 'Cette offre a expiré.', 410); }
    if (!['brouillon', 'en-file'].includes(o.statut)) throw fail('etat_invalide', `Impossible d'envoyer une offre « ${o.statut} ».`, 409);
    const target = deviceId || o.vers;
    if (!target) throw fail('destinataire_manquant', 'Indiquez l\'appareil destinataire.');
    const d = this.#device(target);
    if (d.bloque) throw fail('appareil_bloque', 'Cet appareil est bloqué.', 403);
    this.#checkSources(o);
    o.vers = target;
    const wire = { id: o.id, creeLe: o.creeLe, expireLe: o.expireLe, message: o.message, elements: o.elements };
    const res = await this.#send(target, 'offre', { offre: wire });
    if (res.ok === false) {
      o.statut = 'en-file'; o.derniereErreur = res.code ?? 'non_livree';
      this.#log('offre-en-file', { offre: o.id, appareil: target, details: { code: o.derniereErreur } });
    } else if (['brouillon', 'en-file'].includes(o.statut)) {
      o.statut = 'envoyee'; o.envoyeLe = this.#now(); o.derniereErreur = null;
      this.#log('offre-envoyee', { offre: o.id, appareil: target });
    }
    this.#commit();
    return { ...this.#viewOffer(o), livree: res.ok !== false, livraison: res.ok === false ? { code: res.code ?? 'non_livree' } : null };
  }

  async annulerOffre(offerId) {
    const o = this.#offer(offerId, 'sortante');
    if (FINAL_OUT.has(o.statut)) throw fail('etat_invalide', `Offre déjà « ${o.statut} ».`, 409);
    const wasSent = ['envoyee', 'acceptee'].includes(o.statut);
    o.statut = 'annulee'; o.repondueLe = this.#now();
    this.#log('offre-annulee', { offre: o.id, appareil: o.vers });
    this.#commit();
    this.emit('offre-annulee', this.#viewOffer(o));
    if (wasSent && o.vers) await this.#send(o.vers, 'annulation', { offre: o.id });
    return this.#viewOffer(o);
  }

  lireOffre(offerId) {
    if (typeof offerId !== 'string' || !ID_PATTERN.test(offerId)) throw fail('offre_invalide', 'Identifiant d\'offre invalide.');
    const o = this.#s.offers[offerId];
    if (!o) return null;
    if (this.#expire(o)) this.#commit();
    return this.#viewOffer(o);
  }

  offres({ statut } = {}) { return this.#list('sortante', statut); }
  recus({ statut } = {}) { return this.#list('entrante', statut); }

  #list(sens, statut) {
    let changed = false;
    const list = Object.values(this.#s.offers).filter((o) => o.sens === sens);
    for (const o of list) changed = this.#expire(o) || changed;
    if (changed) this.#commit();
    return list.filter((o) => !statut || o.statut === statut).sort((a, b) => b.creeLe - a.creeLe).map((o) => this.#viewOffer(o));
  }

  /* ───────────── Réception ───────────── */

  /** Point d'entrée du transport. Ne lève jamais pour un message hostile ou malformé : retourne `{ ok:false, code }`. */
  async recevoir(encoded) {
    let env;
    try { env = decodeEnvelope(encoded, this.#limits); } catch (e) {
      this.#log('enveloppe-rejetee', { details: { code: e.code ?? 'enveloppe_invalide' } });
      this.#commit();
      return { ok: false, code: e.code ?? 'enveloppe_invalide' };
    }
    const card = env._card;
    if (env.to && env.to !== this.id) return { ok: false, code: 'destinataire_incorrect' };
    if (card.id === this.id) return { ok: false, code: 'expediteur_local' };
    if (this.#s.seen.includes(env.id)) return { ok: true, doublon: true };
    const peer = this.#s.devices[card.id];
    if (peer?.bloque) { this.#log('enveloppe-rejetee', { appareil: card.id, details: { code: 'expediteur_bloque' } }); this.#commit(); return { ok: false, code: 'expediteur_bloque' }; }
    let confiance = peer ? 'non-verifie' : 'inconnu';
    if (peer?.confiance === 'verifie') {
      if (!verifyEnvelope(env, peer.linkKey)) { this.#log('enveloppe-rejetee', { appareil: card.id, details: { code: 'signature_invalide' } }); this.#commit(); return { ok: false, code: 'signature_invalide' }; }
      confiance = 'verifie';
      peer.vuLe = this.#now();
    }
    this.#s.seen.push(env.id);
    if (this.#s.seen.length > this.#limits.seenEnvelopes) this.#s.seen.splice(0, this.#s.seen.length - this.#limits.seenEnvelopes);
    let result;
    switch (env.type) {
      case 'offre': result = this.#onOffer(env, card, confiance, peer); break;
      case 'annulation': result = this.#onCancel(env, card); break;
      default: result = this.#onResponse(env, card);
    }
    this.#commit();
    return result;
  }

  #onOffer(env, card, confiance, peer) {
    const mode = this.#s.settings.reception;
    if (mode === 'inactif') return { ok: false, code: 'reception_inactive' };
    if (mode === 'favoris' && !(peer?.confiance === 'verifie' && peer.favori)) return { ok: false, code: 'expediteur_non_favori' };
    const raw = env.payload.offre;
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id) || !Array.isArray(raw.elements)) return { ok: false, code: 'offre_invalide' };
    if (Object.values(this.#s.offers).some((o) => o.sens === 'entrante' && o.de.id === card.id && o.idDistant === raw.id)) return { ok: true, doublon: true };
    this.purger();
    const pending = Object.values(this.#s.offers).filter((o) => o.sens === 'entrante' && o.statut === 'en-attente');
    if (pending.length >= this.#limits.maxPendingInbox || pending.filter((o) => o.de.id === card.id).length >= this.#limits.maxPendingPerSender) return { ok: false, code: 'boite_pleine' };
    if (Object.keys(this.#s.offers).length >= this.#limits.maxOffers) return { ok: false, code: 'boite_pleine' };
    if (!raw.elements.length || raw.elements.length > this.#limits.maxItems) return { ok: false, code: 'offre_invalide' };
    let elements;
    try {
      const ids = new Set();
      elements = raw.elements.map((e) => { const s = sanitizeIncomingItem(e, this.#limits); if (ids.has(s.id)) throw fail('element_invalide', 'Élément dupliqué.'); ids.add(s.id); return s; });
    } catch (e) { this.#log('enveloppe-rejetee', { appareil: card.id, details: { code: e.code ?? 'offre_invalide' } }); return { ok: false, code: e.code ?? 'offre_invalide' }; }
    const t = this.#now();
    const remoteExpiry = Number.isFinite(raw.expireLe) ? raw.expireLe : Infinity;
    const offer = {
      id: newId('rc', 9), idDistant: raw.id, sens: 'entrante', statut: 'en-attente', confiance,
      de: { id: card.id, nom: card.nom, plateforme: card.plateforme, cle: card.cle, empreinte: card.empreinte },
      message: displayText(raw.message, this.#limits.maxMessageLength), elements,
      taille: elements.reduce((n, i) => n + i.taille, 0), creeLe: t, expireLe: Math.min(t + this.#limits.offerTtlMs, remoteExpiry), repondueLe: null, destination: null, raison: null,
    };
    this.#s.offers[offer.id] = offer;
    this.#log('offre-recue', { offre: offer.id, appareil: card.id, details: { confiance, elements: elements.length } });
    queueMicrotask(() => this.emit('offre-recue', this.#viewOffer(offer)));
    return { ok: true, type: 'offre', offre: offer.id };
  }

  #findOut(env, card) {
    const id = env.payload.offre;
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) return null;
    const o = this.#s.offers[id];
    return o && o.sens === 'sortante' && o.vers === card.id ? o : null;
  }

  #onResponse(env, card) {
    const o = this.#findOut(env, card);
    if (!o) return { ok: false, code: 'offre_inconnue' };
    const t = this.#now();
    if (env.type === 'acceptation' && ['brouillon', 'en-file', 'envoyee'].includes(o.statut)) {
      o.statut = 'acceptee'; o.repondueLe = t;
      this.#log('offre-acceptee', { offre: o.id, appareil: card.id });
      queueMicrotask(() => this.emit('offre-acceptee', this.#viewOffer(o)));
    } else if (env.type === 'refus' && ['brouillon', 'en-file', 'envoyee'].includes(o.statut)) {
      o.statut = 'refusee'; o.repondueLe = t; o.raison = displayText(env.payload.raison, 100) || null;
      this.#log('offre-refusee', { offre: o.id, appareil: card.id });
      queueMicrotask(() => this.emit('offre-refusee', this.#viewOffer(o)));
    } else if (env.type === 'accuse' && ['envoyee', 'acceptee'].includes(o.statut)) {
      o.statut = env.payload.statut === 'terminee' ? 'terminee' : 'echec'; o.repondueLe = t;
      this.#log(o.statut === 'terminee' ? 'offre-terminee' : 'offre-echec', { offre: o.id, appareil: card.id });
      queueMicrotask(() => this.emit(o.statut === 'terminee' ? 'offre-terminee' : 'offre-echec', this.#viewOffer(o)));
    }
    return { ok: true, type: env.type, offre: o.id };
  }

  #onCancel(env, card) {
    const id = env.payload.offre;
    const o = Object.values(this.#s.offers).find((x) => x.sens === 'entrante' && x.de.id === card.id && x.idDistant === id);
    if (!o) return { ok: false, code: 'offre_inconnue' };
    if (['en-attente', 'acceptee'].includes(o.statut)) {
      o.statut = 'annulee'; o.repondueLe = this.#now();
      this.#log('offre-annulee-par-expediteur', { offre: o.id, appareil: card.id });
      queueMicrotask(() => this.emit('recu-annule', this.#viewOffer(o)));
    }
    return { ok: true, type: 'annulation', offre: o.id };
  }

  lireRecu(offerId) {
    const o = this.#offer(offerId, 'entrante');
    if (this.#expire(o)) this.#commit();
    return this.#viewOffer(o);
  }

  /** Contenu des éléments texte / presse-papiers d'une offre reçue (non refusée). */
  lireTextes(offerId) {
    const o = this.#offer(offerId, 'entrante');
    if (['refusee', 'annulee', 'expiree'].includes(o.statut)) throw fail('etat_invalide', `Offre « ${o.statut} ».`, 409);
    return o.elements.filter((e) => e.type === 'texte' || e.type === 'presse-papiers').map((e) => ({ id: e.id, type: e.type, contenu: e.contenu }));
  }

  async accepter(offerId, { destination } = {}) {
    const o = this.#offer(offerId, 'entrante');
    if (this.#expire(o) || o.statut === 'expiree') { this.#commit(); throw fail('offre_expiree', 'Cette offre a expiré.', 410); }
    if (o.statut !== 'en-attente') throw fail('etat_invalide', `Offre déjà « ${o.statut} ».`, 409);
    const rel = destination ? String(destination) : `${this.#s.settings.dossierReception}/${safeName(o.de.nom)}`;
    const abs = confine(this.#root, rel);
    mkdirSync(abs, { recursive: true });
    confine(this.#root, rel); // revérifie après création (course avec un lien symbolique)
    const dest = relative(this.#root, abs);
    const reserved = new Set();
    const at = (name) => (dest === '.' ? name : `${dest}/${name}`);
    for (const item of o.elements) {
      if (item.type === 'texte' || item.type === 'presse-papiers') { item.statut = 'recu'; continue; }
      const base = item.type === 'application' ? item.fichier.nom : item.nom;
      const name = freeName(abs, base, reserved);
      reserved.add(name.toLowerCase());
      item.cible = at(name);
    }
    o.statut = 'acceptee'; o.repondueLe = this.#now(); o.destination = dest;
    this.#log('recu-accepte', { offre: o.id, appareil: o.de.id });
    this.#commit();
    this.emit('recu-accepte', this.#viewOffer(o));
    await this.#send(o.de.id, 'acceptation', { offre: o.idDistant });
    if (o.elements.every((e) => e.statut === 'recu')) await this.#finish(o);
    else if (typeof this.#transport?.fetch === 'function') await this.#transferer(o);
    return this.#viewOffer(o);
  }

  async refuser(offerId, raison = '') {
    const o = this.#offer(offerId, 'entrante');
    if (this.#expire(o) || o.statut === 'expiree') { this.#commit(); throw fail('offre_expiree', 'Cette offre a expiré.', 410); }
    if (o.statut !== 'en-attente') throw fail('etat_invalide', `Offre déjà « ${o.statut} ».`, 409);
    o.statut = 'refusee'; o.repondueLe = this.#now(); o.raison = displayText(raison, 100) || null;
    this.#log('recu-refuse', { offre: o.id, appareil: o.de.id });
    this.#commit();
    this.emit('recu-refuse', this.#viewOffer(o));
    await this.#send(o.de.id, 'refus', { offre: o.idDistant, raison: o.raison ?? '' });
    return this.#viewOffer(o);
  }

  async #transferer(o) {
    for (const item of o.elements) {
      if (item.statut === 'recu') continue;
      try {
        await this.#transport.fetch({ offre: { id: o.idDistant }, de: o.de.id, element: clone({ ...item, cible: undefined }), cibleAbs: confine(this.#root, item.cible), workspace: this.#root });
        await this.marquerElementRecu(o.id, item.id);
      } catch (e) {
        item.statut = 'echec'; item.erreur = e?.code ?? 'transfert_echec';
        this.#log('element-echec', { offre: o.id, details: { element: item.id, code: item.erreur } });
        this.#commit();
      }
    }
  }

  /**
   * Point d'entrée de KTransfer : signale qu'un élément accepté est arrivé sur le disque. Les tailles et SHA-256 annoncés par
   * l'expéditeur sont revérifiés ici ; un élément altéré passe à « corrompu » et n'est jamais déclaré reçu.
   */
  async marquerElementRecu(offerId, itemId, { chemin } = {}) {
    const o = this.#offer(offerId, 'entrante');
    if (o.statut !== 'acceptee') throw fail('etat_invalide', 'L\'offre doit d\'abord être acceptée.', 409);
    const item = o.elements.find((e) => e.id === itemId);
    if (!item) throw fail('element_inconnu', 'Élément inconnu dans cette offre.', 404);
    if (item.statut === 'recu') return { ok: true, element: clone(item), offre: o.statut };
    const abs = confine(this.#root, chemin ?? item.cible);
    const targets = item.type === 'dossier' ? item.fichiers.map((f) => ({ abs: confine(this.#root, `${relative(this.#root, abs)}/${f.chemin}`), f })) : [{ abs, f: item.type === 'application' ? item.fichier : item }];
    let problem = null;
    for (const { abs: file, f } of targets) {
      const st = lstatSync(file, { throwIfNoEntry: false });
      if (!st || st.isSymbolicLink() || !st.isFile()) { problem = 'fichier_manquant'; break; }
      if (st.size !== f.taille) { problem = 'taille_differente'; break; }
      const { sha256 } = await hashFile(file, this.#limits.maxFileBytes);
      if (sha256 !== f.sha256) { problem = 'empreinte_differente'; break; }
    }
    if (problem) {
      item.statut = 'corrompu'; item.erreur = problem;
      this.#log('element-corrompu', { offre: o.id, details: { element: item.id, code: problem } });
      this.#commit();
      return { ok: false, code: problem, element: clone(item), offre: o.statut };
    }
    item.statut = 'recu'; delete item.erreur;
    if (chemin) item.cible = relative(this.#root, abs);
    this.#log('element-recu', { offre: o.id, details: { element: item.id } });
    this.#commit();
    this.emit('element-recu', { offre: o.id, element: clone(item) });
    if (o.elements.every((e) => e.statut === 'recu') && o.statut === 'acceptee') await this.#finish(o);
    return { ok: true, element: clone(item), offre: o.statut };
  }

  async #finish(o) {
    o.statut = 'terminee';
    this.#log('recu-termine', { offre: o.id, appareil: o.de.id });
    this.#commit();
    this.emit('recu-termine', this.#viewOffer(o));
    await this.#send(o.de.id, 'accuse', { offre: o.idDistant, statut: 'terminee' });
  }

  /** Utile aux applications et aux tests : attend qu'une offre atteigne l'un des statuts. */
  async attendreStatut(offerId, statuts, timeoutMs = 5000) {
    const wanted = new Set(Array.isArray(statuts) ? statuts : [statuts]);
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const o = this.#s.offers[offerId];
      if (!o) throw fail('offre_inconnue', 'Offre inconnue.', 404);
      if (wanted.has(o.statut)) return this.#viewOffer(o);
      if (Date.now() > deadline) throw fail('delai_depasse', `Statut attendu non atteint (actuel : ${o.statut}).`, 408);
      await new Promise((r) => setTimeout(r, 5));
    }
  }

  /* ───────────── Historique et maintenance ───────────── */

  historique({ limite = 50, evenement } = {}) {
    const n = Math.min(Math.max(Number.isInteger(limite) ? limite : 50, 1), this.#limits.maxHistory);
    return clone(this.#s.history.filter((h) => !evenement || h.evenement === evenement).slice(-n).reverse());
  }

  effacerHistorique() {
    const n = this.#s.history.length;
    this.#s.history = [];
    this.#commit();
    return n;
  }

  purger() {
    const t = this.#now();
    let expirees = 0; let supprimees = 0;
    for (const [id, o] of Object.entries(this.#s.offers)) {
      if (this.#expire(o)) expirees += 1;
      const done = (o.sens === 'sortante' ? FINAL_OUT : FINAL_IN).has(o.statut);
      if (done && t - (o.repondueLe ?? o.expireLe ?? o.creeLe) > this.#limits.keepFinishedMs) { delete this.#s.offers[id]; supprimees += 1; }
    }
    let elements = 0;
    for (const [id, e] of Object.entries(this.#s.elements)) if (t - e.creeLe > this.#limits.elementTtlMs) { delete this.#s.elements[id]; elements += 1; }
    if (expirees || supprimees || elements) this.#commit();
    return { expirees, supprimees, elements };
  }

  /* ───────────── Réservé aux transports en processus (MemoryHub, tests) ───────────── */

  /** Chemin absolu d'une source d'une offre SORTANTE. Re-confiné ; pour un dossier, `rel` doit figurer dans le descripteur. */
  _sourceAbsolue(offerId, itemId, rel = null) {
    const o = this.#offer(offerId, 'sortante');
    const item = o.elements.find((e) => e.id === itemId);
    const src = o.sources[itemId];
    if (!item || !src) throw fail('element_inconnu', 'Source inconnue.', 404);
    const base = confine(this.#root, src.chemin);
    if (item.type !== 'dossier') return base;
    const f = item.fichiers.find((x) => x.chemin === rel);
    if (!f) throw fail('element_inconnu', 'Fichier absent du dossier partagé.', 404);
    return confine(this.#root, `${src.chemin}/${f.chemin}`);
  }
}
