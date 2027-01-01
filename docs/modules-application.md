# Modules d'application et CetteApplication

Pour construire des applications robustes (client seul, serveur seul ou client-serveur offline-first), un projet peut contenir des **modules de code** et, au plus, un fichier **CetteApplication**. Les deux sont **optionnels**.

> **Vocabulaire.** Une **interface** est un écran (avant v0.7.297 le dossier de projet l'appelait « module »). Un **module** est un fichier de code Core. Dans le compilateur, `modules[]` désignait déjà des fichiers Core : ils gagnent un cycle de vie, rien n'y est renommé.

## Dans le Studio

- Panneau **MODULES** de la barre latérale (replié par défaut) : `＋` crée un module (nom → identifiant `gestionnaire_chemins`, fichier `modules/<id>.bk`, modèle de code valide), clic = éditeur de code, ⚙ = réglages (cible, dépendances, événements, tâches), ✎ renomme (l'identifiant reste), ✕ supprime (et retire le module des dépendances des autres). « Créer CetteApplication » ajoute le fichier unique `CetteApplication.bk`.
- L'éditeur de code ouvre un module ou CetteApplication en mode Core ; **Vérifier** et la vérification en direct utilisent l'analyseur du compilateur (syntaxe, types, imports `importer "./autre.bk"`), sans Bridge. Une pastille ⚠ signale un fichier en erreur (code, dépendance inconnue, cycle, événement ou tâche sans fonction, cibles incompatibles).
- Les modules sont enregistrés dans le projet (`appModules`, `application`) et suivent annuler / rétablir.

### Commandes asynchrones (`host.callAsync`)

Le Core est synchrone, mais le Bridge réel est asynchrone. `callAsync(module, fonction, args)` exécute la fonction par **rejeu** : quand une commande de la plateforme renvoie une promesse, l'exécution est interrompue, la promesse est attendue, puis la fonction repart du début en resservant les résultats déjà obtenus (état, événements et plateforme ne sont exécutés qu'une fois). Contrainte : hors commandes, la fonction doit être déterministe (l'heure et le réseau passent déjà par des commandes). `essayer … capturer` n'intercepte jamais l'interruption. Les événements, tâches et `demarrer` restent synchrones ; seuls les appels via `callAsync` (dont ceux des interfaces) acceptent des commandes asynchrones.

### Aperçu et actions d'interface

À l'ouverture de l'Aperçu, le Studio démarre les modules (ordre des dépendances, puis CetteApplication) avec le même hôte que le compilateur ; il les arrête à la fermeture. Un événement de composant dispose de l'action **« Appeler une fonction de module »** : `module.fonction`, arguments `{{composant}}` pris dans l'interface, résultat facultatif écrit dans un composant (`resultWidgetId`). Seules les fonctions `publique` sont appelables depuis une interface. Code : `studio/src/model/app-runtime.ts`.

### Dossier de projet (format 2.1)

```
manifest.json            { interfaces: [...], modules: [...], application: { entry } }
interfaces/<nom>.interface.json  + <nom>.bk   (code BERKIOS CODE de l'interface)
modules/<id>.bk          modules de code
CetteApplication.bk      code partagé (facultatif)
```

`manifest.modules` et `manifest.application` ont exactement la forme que lit `loadProjectModules` du compilateur. Le format 2.0 (`modules/*.module.json`) reste lisible. Anciens noms conservés comme alias dépréciés : `moduleGraph`, `ModuleContract`, `module-contracts.ts`.

## Module = un fichier de code (`.bk`)

Déclaré dans `berkios.project.json` :

```json
{
  "application": { "entry": "CetteApplication.bk" },
  "modules": [
    { "id": "connection_manager", "entry": "modules/connection_manager.bk",
      "dependencies": ["gestionnaire_chemins"],
      "target": "client",
      "events": { "reseau:change": "surChangementReseau" },
      "tasks": [{ "function": "verifierReseau", "everyMs": 5000 }] }
  ]
}
```

| Champ | Rôle |
|---|---|
| `id`, `entry` | identifiant et fichier Core (obligatoires) |
| `dependencies` | modules à démarrer avant ; inconnu ou cycle = erreur au chargement |
| `target` | `client`, `serveur` ou `les-deux` (défaut). L'hôte ignore les modules d'une autre cible |
| `events` | événement → fonction du module appelée avec la charge utile |
| `tasks` | fonctions rappelées périodiquement (≥ 100 ms), jamais en double, erreurs isolées |

### Cycle de vie (tout est facultatif)

`initialiser()` → (abonnement aux événements) → `demarrer()` ; à l'arrêt `arreter()` dans l'ordre inverse des dépendances. Noms anglais acceptés : `initialize`, `start`, `stop`. Ces fonctions sont réservées à l'hôte : jamais importées ni appelables de l'extérieur.

### API publique

Une fonction marquée `publique` est appelable par l'hôte (`host.call`) et par les imports. Si aucune n'est marquée, toutes le sont (compatibilité) ; `privée` exclut. L'hôte n'expose jamais les fonctions qu'un module a importées d'un autre.

```
publique fonction verifierReseau() -> Texte
privée fonction aide() -> Entier
```

### Parler aux autres : état partagé et événements

Le Core n'a pas de variables globales. Les modules partagent :

- `etat_notifier("cle", valeur)` / `etat_observer("cle")` → `{key, value, exists}` (pas de valeur nulle en Core : absent = `exists` faux, `value` = `""`) ;
- `evenement_emettre("nom", {...})`, reçu par les modules qui déclarent l'événement dans `events`.

Événements système : `reseau:change`, `session:connexion`, `app:erreur`, `app:demarree`.

## CetteApplication = code partagé par toutes les interfaces

Fichier Core unique, optionnel. L'hôte appelle les procédures qui existent :

| Procédure | Moment |
|---|---|
| `configurerTheme()` | tout début |
| `auDemarrage()` | avant les modules |
| `quandPret()` | après démarrage de tous les modules |
| `surChangementReseau(info)` | événement `reseau:change` |
| `apresConnexion(info)` | événement `session:connexion` |
| `surErreur(erreur)` | toute erreur d'un module, d'une tâche ou d'un écouteur (`module`, `fonction`, `message`) |
| `avantFermeture()` | début de l'arrêt |

Noms anglais acceptés : `configureTheme`, `onStart`, `onReady`, `onNetworkChange`, `onLogin`, `onError`, `onClose`.

## Utiliser l'hôte

```js
import { loadProjectModules, createApplicationHost } from './compiler/src/index.mjs';
const loaded = loadProjectModules(manifest, manifestFile, { interfaces: [] });
const host = createApplicationHost({ modules: loaded.coreModules, application: loaded.application, target: 'client', commands });
await host.start();
host.call('sync_manager', 'enregistrerEcriture', ['clients', 'upsert', { id: 1 }, 1]);
await host.stop();
```

`commands(commande, args, {moduleId})` fournit les commandes système (réseau, SQL, disque…) : le Bridge en production, une plateforme simulée dans l'exemple. L'hôte traite lui-même `evenement-emettre`, `etat-notifier` et `etat-observer`.

## Correctifs du langage Core livrés avec cette fonctionnalité

- Une affectation à une variable déjà déclarée, faite dans un bloc `si` / `pour` / `essayer`, était **perdue** à la sortie du bloc. Elle est désormais conservée (un `soit` dans le bloc reste local).
- `retourner` dans un `essayer` n'est plus pris pour une erreur.
- Le mot `o` est un mot-clé (« ou » espagnol) : ne pas l'utiliser comme nom de variable.

## Limites connues

- Le Core est synchrone. Les commandes du Bridge sont asynchrones (HTTP) : l'hôte actuel les consomme via un adaptateur **synchrone** (`commands`). Les appels faits par `host.callAsync` (interfaces, code applicatif) acceptent des commandes asynchrones par rejeu ; le démarrage, les événements et les tâches restent synchrones.
- Pas de valeur nulle ni de variables globales en Core ; les helpers privés de deux modules importés ensemble partagent un espace de noms plat (préfixer les noms).
- Le dossier de projet (format 2.1) s'exporte en `.zip` (ruban : « Dossier .zip »). L'enregistrement habituel reste le paquet `.berkios`, qui contient déjà les modules et CetteApplication . L'import se fait par « Ouvrir dossier .zip » (formats 2.0 et 2.1) ; le lecteur ZIP refuse les chemins dangereux (`..`, absolus), plus de 2000 fichiers, plus de 20 Mo décompressés et toute somme de contrôle fausse.

## Exemple complet

`examples/berkios-core/offline-first` : client offline-first avec les modules `gestionnaire_chemins`, `connection_manager`, `abonnement_manager`, `sync_manager`, `rapports` et un `CetteApplication.bk`. `node examples/berkios-core/offline-first/demo.mjs` déroule un scénario hors ligne → en ligne.

## Flutter (runtime Dart) — nouveau, non exécuté ici

Une application Flutter générée embarque désormais les modules et CetteApplication.

**Chaîne.** Le compilateur JS analyse et vérifie le code (`compiler/src/app-bundle.mjs`, `buildAppBundle`) et en tire un **paquet JSON** (arbre simplifié, ordre des dépendances, commandes utilisées). `bridge/generator.mjs` l'embarque dans `lib/main.dart` (`_berkiosAppBundleJson`) et copie `lib/berkios_app_host.dart`, un hôte Dart pur (port de `app-modules.mjs`) : cycle de vie, dépendances, événements, état partagé, tâches périodiques, procédures de CetteApplication, appels `publique`. Le Dart n'a **aucun analyseur** : toute erreur de syntaxe ou de type est refusée à la génération.

**Dans l'application.** L'hôte démarre après le chargement des données (`_startAppHost`) et s'arrête à la fermeture. Les commandes de plateforme passent par le `BerkiosDataCommandRuntime` existant ; `etat-*` et `evenement-emettre` sont gérées par l'hôte. L'action d'événement **« Appeler une fonction de module »** (`module-call`, `target: "module.fonction"`, `args` avec `{{composant}}`, `resultWidgetId`) est exécutée en Dart.

**Asynchronisme.** Comme `callAsync` côté JS : une commande qui renvoie un `Future` interrompt la fonction, est attendue, puis la fonction est rejouée en resservant les résultats déjà obtenus. L'émission d'événement est elle-même une commande, donc ses gestionnaires s'exécutent à l'endroit de l'émission.

**Sous-ensemble pris en charge.** Fonctions, variables, `si` / `pour` / `tant que` / `essayer`, listes, dictionnaires, opérateurs, fonctions intégrées (`longueur`, `abs`, `somme`, `min`, `max`…), appels `alias.fonction()` de modules importés, commandes système. **Refusés à la génération, avec la ligne** : classes, interfaces, appels de méthode sur des valeurs (`liste.push()`), nom de commande dynamique.

**Écarts connus avec l'hôte JS.** Un dictionnaire littéral accepte aussi l'accès par `.clé` (plus permissif) ; les nombres décimaux s'affichent avec le formatage Dart ; le démarrage, les événements et les tâches tournent aussi en mode asynchrone (le JS les exécute en synchrone), ce qui est invisible tant que les fonctions n'attendent pas la plateforme.

**Limites.**
- Le Dart a été écrit **sans SDK Dart ni Flutter** : il n'a jamais été compilé ni exécuté. Avant de vous y fier : `cd bridge/runtime/dart_tests && dart pub get && dart test test/app_host_test.dart`. Ce test rejoue 5 scénarios dont les résultats de référence viennent de l'hôte JS (`node tool/gen-app-host-vectors.mjs` les régénère ; un test JS vérifie qu'ils sont à jour).
- Les commandes de plateforme (`reseau-connecte`, SQL, fichiers…) ne marchent que si le `BerkiosDataCommandRuntime` de l'application les connaît ; sinon l'appel échoue avec un message d'erreur lisible, sans casser les autres modules.
- Le Studio affiche les constructions non prises en charge par Flutter seulement à la génération (pas encore dans l'éditeur).
