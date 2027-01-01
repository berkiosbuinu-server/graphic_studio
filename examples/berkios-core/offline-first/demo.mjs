// Démo : node examples/application/offline-first/demo.mjs
// Charge le projet, démarre l'hôte (plateforme simulée, horloge manuelle) et déroule un scénario hors ligne → en ligne.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { loadProjectModules } from '../../../compiler/src/project-modules.mjs';
import { createApplicationHost } from '../../../compiler/src/app-modules.mjs';
import { createSimulatedPlatform } from './simulated-platform.mjs';
import { brancherRendu } from './rapports-rendu.mjs';

const here = dirname(fileURLToPath(import.meta.url));

/** Horloge manuelle : fait avancer le temps sans attendre (les tâches périodiques s'exécutent à l'échéance). */
export function createManualClock(start = Date.parse('2026-11-13T08:00:00Z')) {
  let t = start; const jobs = [];
  return {
    now: () => new Date(t),
    setInterval: (fn, ms) => { const job = { fn, ms, next: t + ms }; jobs.push(job); return job; },
    clearInterval: (job) => { const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); },
    advance(ms) {
      const end = t + ms;
      for (;;) {
        const due = jobs.filter((j) => j.next <= end).sort((a, b) => a.next - b.next)[0];
        if (!due) break;
        t = due.next; due.next += due.ms; due.fn();
      }
      t = end;
    },
  };
}

export async function demarrerApplication({ target = 'client', clock = createManualClock(), log } = {}) {
  const manifestFile = join(here, 'berkios.project.json');
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const loaded = loadProjectModules(manifest, manifestFile, { interfaces: [] });
  const platform = createSimulatedPlatform({ now: clock.now });
  platform.world.internet = false; // on démarre hors ligne
  const host = createApplicationHost({ modules: loaded.coreModules, application: loaded.application, target, commands: platform.commands, timers: clock, log });
  await host.start();
  return { host, platform, clock, loaded };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const say = (...a) => console.log(...a);
  const { host, platform, clock } = await demarrerApplication();
  say('Ordre de démarrage :', host.order.join(' → '));
  say('Réseau :', host.getState('reseau.etat'), '| abonnement :', host.getState('abonnement.statut'), '| interface initiale :', host.getState('interface.initiale'));
  for (const n of [1, 2, 3]) host.call('sync_manager', 'enregistrerEcriture', ['clients', 'upsert', { id: n, nom: `Client ${n}` }, n]);
  say('Écritures en attente (hors ligne) :', host.getState('sync.enAttente'));
  platform.world.internet = true; clock.advance(5000);
  say('Réseau :', host.getState('reseau.etat'), '| abonnement :', host.getState('abonnement.statut'), '| en attente :', host.getState('sync.enAttente'), '| reçues par le serveur :', platform.world.recus.length);
  // Rapports : le module prépare les données, le moteur de la plateforme fabrique le fichier.
  const { mkdtempSync } = await import('node:fs'); const { tmpdir } = await import('node:os');
  const dossier = mkdtempSync(join(tmpdir(), 'berkios-rapports-'));
  brancherRendu(host, { dossier });
  host.runtime.on('rapport:pret', (r) => say('Rapport prêt :', join(dossier, r.chemin)));
  host.runtime.on('rapport:echec', (r) => say('Rapport en échec :', r.message));
  for (const [produit, montant] of [['Stylo', 12.5], ['Cahier', 30]]) platform.commands('sql-inserer', ['ventes', { produit, montant }]);
  host.call('rapports', 'rapportVentes', ['pdf']);
  host.call('rapports', 'rapportVentes', ['excel']);
  await host.stop();
  say('Arrêté :', host.status);
  for (const e of host.journal.filter((x) => x.type === 'error')) say('ERREUR', e.module, e.function, e.message);
}
