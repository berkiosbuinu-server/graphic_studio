# BERKIOS Editor — éditeur des applications en ligne de commande

Éditeur ouvert par le Studio (accueil › **Ligne de commande**) pour créer des applications en ligne de commande avec :

- **BERKIOS CODE** (`.bk`, langage déclaratif / DSL) — applications de `type commande` : arguments, options, instructions `afficher`, `répéter`…
- **BERKIOS Core** (`.bks`, langage généraliste typé) — fonctions, types, listes, classes, modules, `commande_systeme(...)`.

Le langage se choisit à la création du projet et se change dans **⚙ Paramètres du projet** (avec la langue de syntaxe : français, anglais, espagnol et kiswahili en préversion).

## Ce que fait l'éditeur

| Action | Raccourci | Fonctionnement |
|---|---|---|
| **▶ Exécuter** | F5 | Lance l'application **réelle** : `berkios run <projet> [arguments]` dans un processus enfant du Bridge. Sortie en direct, arrêt possible, délai maximal, plafond de sortie (1 Mo). Sans Bridge, retombe sur l'exécution navigateur (identique à l'émulation, signalée dans le terminal). |
| **🖥 Émuler** | F7 | Exécute dans un **environnement virtuel isolé** (Worker du navigateur) : profil Windows / Linux / macOS, variables d'environnement, taille de terminal. Aucun accès au disque ni au système réels. |
| **🐞 Déboguer** | F6 | Pas à pas (F10 enjamber, F11 entrer, Maj+F11 sortir, F8 continuer), **pas arrière**, points d'arrêt (clic dans la marge), variables dépliables, pile d'appels, observations (`variable`, `champ.sous`, `liste[0]`). |
| **📦 Bibliothèques** | — | Installer / supprimer des bibliothèques `.bkl` (catalogue et poste, via le Bridge) et les enregistrer comme dépendances du projet. |
| **⚙ Paramètres** | — | Nom, version, langage (CODE ou Core), langue de syntaxe, fichier d'entrée, arguments par défaut, délai, émulation, étapes de trace. Option de **traduction** du code `.bk` existant vers la nouvelle langue. |

Autres : explorateur (créer / renommer / supprimer), onglets, coloration syntaxique, complétion (mots-clés, extraits, 417 commandes système), diagnostics en continu (marge + panneau **Problèmes**), indentation par 2 espaces (BERKIOS refuse les tabulations), `Ctrl+/` commenter, `Ctrl+S` enregistrer, détection d'une modification du fichier sur le disque, ligne de commande avec historique et complétion (Tab).

## Projet

Un projet est un dossier contenant `berkios.project.json` (même format que `berkios construire` / `berkios lancer`) :

```json
{ "name": "Mon outil", "version": "1.0.0", "entry": "src/main.bk", "language": "fr", "codeLanguage": "fr",
  "editor": { "kind": "cli", "engine": "code", "run": { "args": "", "timeoutSec": 60 },
              "emulator": { "profile": "windows", "columns": 100, "rows": 28, "env": {} },
              "debug": { "maxTrace": 20000, "stopOnEntry": true }, "libraries": [] } }
```

L'extension du fichier d'entrée (`.bk` / `.bks`) fait foi sur le moteur. Avec le Bridge, le projet est un vrai dossier (confiné : aucun accès hors du dossier, liens symboliques refusés). Sans Bridge, le projet est conservé dans le navigateur (`localStorage`), sans exécution réelle ni installation de bibliothèques.

## Architecture

```
editor/
  index.html, styles/            page statique (aucun script en ligne : compatible avec le CSP de Tauri)
  src/core/                      logique pure, testée sous Node : project, templates, executor, debugger, emulator, analysis,
                                 highlight, completions, cmdline, values, text-edit, breakpoints, ansi
  src/services/                  bridge-client, stores (dossier réel / mémoire), runners (Worker isolé / processus réel)
  src/workers/sandbox-worker.js  compile, exécute et enregistre la trace hors du fil principal
  src/ui/                        éditeur de code, terminal, explorateur, panneaux, boîtes de dialogue
  src/app.js                     assemblage
  scripts/build.mjs              copie navigateur du compilateur → vendor/compiler/, puis dist/
  tests/                         `npm test` (Node) ; tests/e2e/ (Chromium, voir ci-dessous)
bridge/editor-routes.mjs         routes /api/editor/* (fichiers confinés, sessions d'exécution)
```

- **Débogage = rejeu d'une trace.** Le programme est exécuté une fois dans un Worker avec le crochet `onStep` du compilateur (`runCore`, `runCli`) ; l'interface rejoue ensuite la trace (ligne, profondeur, variables, sortie). Cela permet le pas arrière sans `SharedArrayBuffer`. La trace est plafonnée (« Étapes de trace », 20 000 par défaut) : au-delà, l'exécution est interrompue et le signale.
- **Émulation ≠ exécution.** L'émulateur n'implémente que les commandes système « navigateur » et les `systeme-*` selon le profil ; une commande réservée au Bridge (fichiers, disque…) est refusée avec un message clair : utilisez ▶ Exécuter.
- Le compilateur n'est pas dupliqué : `scripts/build.mjs` copie les modules de `compiler/src/browser.mjs` (en vérifiant qu'aucun n'importe `node:`).

## Développement

```bash
cd editor
npm test            # vendorise le compilateur puis lance les tests Node (aucune dépendance)
npm run build       # construit dist/ (page + compilateur vendorisé)
```

- **Studio (Vite)** : `studio/editor-plugin.ts` sert `editor/dist` à l'adresse `/editor/` en développement et le copie dans `studio/dist/editor/` au build (construisez l'éditeur d'abord).
- **Application de bureau (Tauri)** : `desktop-tauri/scripts/prepare.mjs` construit l'éditeur dans `dist-studio/editor/` ; la commande `open_editor` ouvre sa fenêtre (`editor/index.html`), qui partage le pont `berkiosDesktop` (URL et jeton du Bridge) du Studio.
- **Tests de bout en bout** (hors dépendances du projet : Python 3, `pip install playwright`, `playwright install chromium`) : `node tests/e2e/run-e2e.mjs` construit l'éditeur, le sert, lance un vrai Bridge temporaire et déroule 4 scénarios dans Chromium.

## Limites connues

- BERKIOS Core ne reçoit pas d'arguments (`main` sans paramètre) et n'a pas de saisie clavier ; un projet Core n'a donc pas de ligne d'arguments.
- Les erreurs d'exécution Core n'ont pas de numéro de ligne dans le compilateur : l'éditeur indique la **dernière instruction exécutée**.
- Diagnostics, émulation et débogage des fichiers `.bk` n'élargissent pas les `importer` ; seule l'exécution réelle (`berkios run`) les résout.
- Les commandes d'une bibliothèque `.bkl` sont des macros des scripts de composants du Studio ; dans un projet en ligne de commande, la bibliothèque est enregistrée comme dépendance mais n'ajoute pas de commandes au langage de l'éditeur.
- Pas d'expressions arbitraires dans les observations (variable, champ, index seulement) ; pas de modification de variable en cours de débogage.
- Interface en français uniquement. Testé dans Chromium (moteur de WebView2) ; non testé sous WebKit (macOS, Linux).
