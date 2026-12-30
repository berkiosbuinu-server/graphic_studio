/**
 * Runtime KPartage : un moteur + son stockage + (à la demande) un réseau simulé d'appareils de test.
 * C'est l'objet que le Bridge garde par dossier de travail.
 */
import os from 'node:os';
import path from 'node:path';
import { mkdtempSync } from 'node:fs';
import { KPartage } from './engine.mjs';
import { JsonFileStore, MemoryStore } from './store.mjs';
import { MemoryHub } from './transport.mjs';
import { fail } from './errors.mjs';
import { asJson, displayText } from './util.mjs';

export class KPartageRuntime {
  #sims = new Map();
  #hub = null;
  #stateDir;

  constructor({ workspace, stateDir = null, nom, now, limits, plateforme } = {}) {
    this.#stateDir = stateDir ? path.resolve(stateDir) : null;
    this.engine = new KPartage({ workspace, nom, now, limits, plateforme, store: this.#stateDir ? new JsonFileStore(path.join(this.#stateDir, 'state.json')) : new MemoryStore() });
  }

  get hub() { return this.#hub; }

  /**
   * Crée un appareil de test : appairé, vérifié et favori, qui répond automatiquement aux offres
   * (`accepter` par défaut, `refuser`, ou `manuelle`). Permet de développer une application sans second appareil.
   */
  async creerSimulation(nom, { reponse = 'accepter', favori = true } = {}) {
    if (!['accepter', 'refuser', 'manuelle'].includes(reponse)) throw fail('option_invalide', 'reponse : accepter, refuser ou manuelle.');
    if (this.engine.etat().transport === 'kconnect') throw fail('transport_actif', 'KConnect est actif : arrêtez-le avant de créer un appareil simulé.', 409);
    if (this.#sims.size >= 10) throw fail('trop_de_simulations', 'Dix appareils simulés au maximum.', 429);
    if (!this.#hub) { this.#hub = new MemoryHub(); this.engine.attacherTransport(this.#hub.attach(this.engine)); }
    const base = this.#stateDir ?? os.tmpdir();
    const workspace = mkdtempSync(path.join(base, this.#stateDir ? 'sim-' : 'kpartage-sim-'));
    const sim = new KPartage({ workspace, nom: displayText(nom, 64, 'Appareil de test'), plateforme: 'simulation', store: new MemoryStore() });
    sim.attacherTransport(this.#hub.attach(sim));
    sim.activerReception('tous');

    // Appairage réel (ECDH + code), puis confirmation croisée des codes affichés.
    const codeSurMoi = this.engine.enregistrerAppareil(sim.carte()).codeAppairage;
    const codeSurSim = sim.enregistrerAppareil(this.engine.carte()).codeAppairage;
    this.engine.confirmerAppareil(sim.id, codeSurSim);
    sim.confirmerAppareil(this.engine.id, codeSurMoi);
    if (favori) { this.engine.favoriAjouter(sim.id); sim.favoriAjouter(this.engine.id); }

    sim.on('offre-recue', (offre) => {
      if (reponse === 'accepter') sim.accepter(offre.id).catch(() => {});
      else if (reponse === 'refuser') sim.refuser(offre.id, 'Refusé par l\'appareil de test').catch(() => {});
    });
    this.#sims.set(sim.id, sim);
    return { ...this.engine.appareils().find((d) => d.id === sim.id), simulation: true, reponse };
  }

  /** Fait envoyer des éléments texte depuis un appareil simulé vers cet appareil (pour tester la réception). */
  async simulationEnvoyer(simId, items) {
    const sim = this.#sims.get(simId);
    if (!sim) throw fail('simulation_inconnue', 'Appareil simulé inconnu.', 404);
    let list = asJson(items, 'items');
    if (!Array.isArray(list)) list = [list];
    if (!list.length || list.length > 20) throw fail('argument_invalide', 'Fournissez de 1 à 20 éléments texte.');
    const refs = [];
    for (const it of list) {
      const spec = typeof it === 'string' ? { type: 'texte', contenu: it } : it;
      if (spec?.type === 'presse-papiers') refs.push(await sim.elementPressePapiers(spec.contenu));
      else if (spec?.type === 'texte' || spec?.type === undefined) refs.push(await sim.elementTexte(spec?.contenu));
      else throw fail('argument_invalide', 'Les appareils simulés n\'envoient que du texte ou du presse-papiers.');
    }
    const offre = sim.creerOffre({ items: refs, vers: this.engine.id });
    return sim.envoyerOffre(offre.id);
  }

  simulation(simId) { return this.#sims.get(simId) ?? null; }
}
