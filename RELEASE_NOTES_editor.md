# BERKIOS Editor — éditeur des applications en ligne de commande

Nouveau dossier `editor/`, ouvert par le bouton **Ligne de commande** de l'accueil du Studio (fenêtre dédiée dans l'application de bureau, onglet dans le navigateur). Voir `editor/README.md` pour l'usage complet.

## Ce qui est livré

- **Deux langages** au choix dans *Paramètres du projet* : BERKIOS CODE (`.bk`, type commande) ou BERKIOS Core (`.bks`), avec la langue de syntaxe (fr, en, es et sw en préversion) ; changement de langage possible après coup (création du fichier d'entrée, traduction optionnelle du code `.bk`).
- **Exécuter** (processus réel via le Bridge), **Émuler** (environnement virtuel isolé, profils Windows / Linux / macOS), **Déboguer** (points d'arrêt, pas à pas, pas arrière, variables, pile d'appels, observations), **Bibliothèques** (installer, supprimer, ajouter au projet).
- Explorateur, onglets, coloration, complétion, diagnostics continus, terminal avec arguments et historique, détection des modifications extérieures.
- Compilateur : crochet `onStep` (`runCore`, `runCli`) et lignes d'IR sur demande — sans effet sur l'exécution ordinaire (les 223 tests existants passent inchangés).
- Bridge : routes `/api/editor/*` confinées au dossier du projet, authentifiées par le jeton habituel.
- Studio : le bouton ouvre l'éditeur au lieu de `dev.berkios.online` ; plugin Vite `studio/editor-plugin.ts`.
- Application de bureau : commandes `open_editor` / `editor_dirty_reply`, fenêtre `editor`, copie de l'éditeur dans `dist-studio/editor/`.

## Vérifié

| Quoi | Comment | Résultat |
|---|---|---|
| Compilateur | `cd compiler && npm test` | 228 tests (dont 5 nouveaux) |
| Éditeur (logique) | `cd editor && npm test` | 40 tests |
| Bridge (routes) | `node --test bridge/tests/editor-routes.test.mjs` | 10 tests : confinement (`..`, chemins absolus, lien symbolique), conflits, arrêt, délai, plafond de sortie, jeton non transmis au processus |
| Application de bureau (cohérence) | `cd desktop-tauri && npm test` | 26 tests |
| Interface | `node editor/tests/e2e/run-e2e.mjs` (Playwright + Chromium) | 4 scénarios : création, édition, émulation, débogage, paramètres, explorateur, raccourcis, boucle infinie, trace tronquée, annulation, **vrai Bridge** (exécution réelle, enregistrement disque, conflit, bibliothèques) |
| Bridge réel par HTTP | jeton refusé (401), création de projet, exécution, `/health` | OK |

## Non vérifié — à contrôler sur votre poste

1. **Le Rust de Tauri n'a pas été compilé** (pas de `cargo` ici). Ajouts dans `desktop-tauri/src-tauri/src/main.rs` : `open_editor`, `editor_dirty_reply`, `create_editor_window`, `shim_script` (refactor de `create_window`). Les tests de cohérence vérifient l'alignement commande ↔ handler ↔ capacité ↔ shim, pas la compilation. Si `cargo build` signale une erreur, envoyez-moi sa sortie.
2. **Build du Studio (Vite)** : `studio/editor-plugin.ts` et `vite.config.ts` n'ont pas été exécutés (pas de `node_modules`). Construisez l'éditeur d'abord (`cd editor && npm run build`) ; sinon le plugin le signale et n'inclut pas l'éditeur. `tsc --noEmit` du Studio ne signale que les types `vite/client` absents de mon environnement.
3. **Fenêtre de l'éditeur dans Tauri** (ouverture, partage du jeton du Bridge, confirmation de fermeture avec fichiers non enregistrés) : non testée de bout en bout.
4. **WebKit** (macOS, Linux) : l'interface n'a été testée que dans Chromium (moteur de WebView2). Le compilateur vendorisé utilise `import … with { type: "json" }`.
5. Le contrôle `node scripts/check-consistency.mjs` signale deux incohérences **déjà présentes dans l'archive reçue** (l'entrée « v0.7.307 (en cours) » du CHANGELOG avec `VERSION.txt` en 0.7.306) ; elles ne viennent pas de ce travail.

## Limites connues

Voir `editor/README.md` § Limites : Core sans arguments ni saisie clavier, erreurs d'exécution Core localisées par la dernière instruction, `importer` non résolu hors exécution réelle, bibliothèques `.bkl` enregistrées comme dépendances (leurs macros servent aux scripts de composants du Studio), observations limitées à variable / champ / index, interface en français.
