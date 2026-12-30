// Génère test/app_host_vectors.json : scénarios exécutés par l'hôte JS (référence) puis rejoués par le Dart.
// Usage : node tool/gen-app-host-vectors.mjs [--check]   (--check échoue si le fichier n'est pas à jour)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApplicationHost } from '../../../../compiler/src/app-modules.mjs';
import { buildAppBundle, parseAppSources } from '../../../../compiler/src/app-bundle.mjs';

const out = fileURLToPath(new URL('../test/app_host_vectors.json', import.meta.url));

export const SCENARIOS = [
  {
    name: 'arithmétique, texte et comparaisons',
    modules: [{ id: 'calc', source: `module "Calc"

publique fonction divise(a: Entier, b: Entier) -> Float
  retourner a / b

publique fonction reste(a: Entier, b: Entier) -> Entier
  retourner a % b

publique fonction texte(n: Entier) -> Texte
  retourner "n=" + n + "/" + (n * 2)

publique fonction comparaisons(a: Entier, b: Entier) -> Texte
  soit r = ""
  si a < b
    r = r + "lt"
  sinon
    r = r + "ge"
  si a == b
    r = r + "eq"
  retourner r

publique fonction ou(a: Bool, b: Bool) -> Bool
  retourner a or b

publique fonction utilitaires(x: Entier) -> Entier
  retourner max(abs(x), 3) + min(4, 9) + somme([1, 2, 3])
` }],
    calls: [['calc', 'divise', [6, 3]], ['calc', 'divise', [7, 2]], ['calc', 'reste', [7, 3]], ['calc', 'reste', [-7, 3]], ['calc', 'texte', [4]], ['calc', 'comparaisons', [1, 2]], ['calc', 'comparaisons', [2, 2]], ['calc', 'ou', [false, true]], ['calc', 'utilitaires', [-10]], ['calc', 'divise', [1, 0]]],
  },
  {
    name: 'contrôle de flux, portées et erreurs',
    modules: [{ id: 'flux', source: `module "Flux"

publique fonction somme_pour(n: Entier) -> Entier
  soit total = 0
  pour i dans [1, 2, 3, 4]
    si i <= n
      total = total + i
  retourner total

publique fonction compte(n: Entier) -> Entier
  soit i = 0
  tant que i < n
    i = i + 1
  retourner i

publique fonction ombre() -> Entier
  soit x = 1
  si vrai == vrai
    soit x = 99
    x = x + 1
  retourner x

publique fonction capture(valeur: Entier) -> Texte
  essayer
    si valeur > 2
      lever "trop grand : " + valeur
    retourner "ok"
  capturer erreur
    retourner "erreur=" + erreur
  retourner "fin"

publique fonction retour_dans_essayer() -> Entier
  essayer
    retourner 7
  capturer e
    retourner 0
  retourner -1
` }],
    calls: [['flux', 'somme_pour', [3]], ['flux', 'compte', [5]], ['flux', 'ombre', []], ['flux', 'capture', [1]], ['flux', 'capture', [5]], ['flux', 'retour_dans_essayer', []]],
  },
  {
    name: 'listes, dictionnaires et index',
    modules: [{ id: 'coll', source: `module "Coll"

publique fonction taille() -> Entier
  soit l = [10, 20, 30]
  retourner longueur(l) + longueur("abcd")

publique fonction lire(i: Entier) -> Entier
  soit l = [10, 20, 30]
  retourner l[i]

publique fonction dico(cle: Texte) -> Entier
  soit d = {"a": 1, "b": 2}
  retourner d[cle]
` }],
    calls: [['coll', 'taille', []], ['coll', 'lire', [1]], ['coll', 'lire', [5]], ['coll', 'dico', ['b']], ['coll', 'dico', ['z']]],
  },
  {
    name: 'commandes de plateforme, essayer sur erreur de commande, état partagé',
    commands: { 'reseau-connecte': { value: true }, 'reseau-url-accessible': { error: 'hors ligne' } },
    modules: [{ id: 'reseau', source: `module "Reseau"

publique fonction verifier(url: Texte) -> Texte
  etat_notifier("avant", vrai)
  soit a = reseau_connecte()
  soit etat = "connecte=" + a.value
  essayer
    soit b = reseau_url_accessible(url)
    etat = etat + ",joignable=" + b.value
  capturer erreur
    etat = etat + ",erreur=" + erreur
  etat_notifier("etat", etat)
  retourner etat

publique fonction observer(cle: Texte) -> Bool
  soit e = etat_observer(cle)
  retourner e.exists == vrai
` }],
    calls: [['reseau', 'verifier', ['http://x']], ['reseau', 'observer', ['etat']], ['reseau', 'observer', ['jamais']]],
    state: ['avant', 'etat'],
  },
  {
    name: 'cycle de vie, dépendances, événements et CetteApplication',
    modules: [
      { id: 'base', source: `module "Base"

fonction initialiser() -> Vide
  etat_notifier("ordre", "init-base")

fonction demarrer() -> Vide
  soit e = etat_observer("ordre")
  etat_notifier("ordre", e.value + ">base")

fonction arreter() -> Vide
  etat_notifier("arret", "base")
` },
      { id: 'reseau', dependencies: ['base'], events: { 'reseau:change': 'surChangement' }, source: `module "Reseau"

fonction demarrer() -> Vide
  soit e = etat_observer("ordre")
  etat_notifier("ordre", e.value + ">reseau")

fonction surChangement(info: Dictionnaire<Texte, Any>) -> Vide
  etat_notifier("dernier", info["etat"])

publique fonction signaler(etat: Texte) -> Vide
  evenement_emettre("reseau:change", {"etat": etat})
  etat_notifier("apres", "emis")
` },
    ],
    application: `module "CetteApplication"

fonction configurerTheme() -> Vide
  etat_notifier("theme", "clair")

fonction auDemarrage() -> Vide
  etat_notifier("ordre", "app")

fonction quandPret() -> Vide
  soit e = etat_observer("ordre")
  etat_notifier("ordre", e.value + ">pret")

fonction avantFermeture() -> Vide
  etat_notifier("fermeture", "ok")
`,
    calls: [['reseau', 'signaler', ['hors-ligne']]],
    state: ['theme', 'ordre', 'dernier', 'apres', 'fermeture', 'arret'],
    stopAfter: true,
  },
];

function commandsOf(table = {}) {
  return (command) => {
    if (!(command in table)) throw new Error(`commande non prévue : ${command}`);
    const r = table[command];
    if (r && r.error) throw new Error(r.error);
    return r;
  };
}

export async function buildVectors() {
  const vectors = [];
  for (const sc of SCENARIOS) {
    const input = { appModules: sc.modules, application: sc.application ? { source: sc.application } : null };
    const bundle = buildAppBundle(input);
    const parsed = parseAppSources(input);
    const host = createApplicationHost({ modules: parsed.coreModules, application: parsed.application, commands: commandsOf(sc.commands) });
    await host.start();
    const results = [];
    for (const [module, fn, args] of sc.calls) {
      try { results.push({ ok: await host.callAsync(module, fn, args) }); }
      catch (error) { results.push({ error: error.message }); }
    }
    const state = {};
    for (const key of sc.state ?? []) state[key] = host.getState(key, null);
    let afterStop = null;
    if (sc.stopAfter) { await host.stop(); afterStop = {}; for (const key of sc.state ?? []) afterStop[key] = host.getState(key, null); }
    vectors.push({ name: sc.name, bundle, commands: sc.commands ?? {}, calls: sc.calls, results, state, afterStop, order: host.order });
  }
  return { generator: 'tool/gen-app-host-vectors.mjs', vectors };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = `${JSON.stringify(await buildVectors(), null, 1)}\n`;
  if (process.argv.includes('--check')) {
    if (!existsSync(out) || readFileSync(out, 'utf8') !== text) { console.error('app_host_vectors.json n\'est pas à jour : node tool/gen-app-host-vectors.mjs'); process.exit(1); }
    console.log('vecteurs à jour');
  } else { writeFileSync(out, text); console.log(`écrit : ${out}`); }
}
