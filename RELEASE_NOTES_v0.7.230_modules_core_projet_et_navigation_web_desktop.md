# BERKIOS GRAPHIC v0.7.230 — Modules Core dans les projets et navigation Web/Desktop

- Ajout de `loadProjectModules()` pour lire la section `modules` de `berkios.project.json`.
- Validation des modules Core `.bk`, de leurs imports relatifs et de leurs signatures avec `parseCore()` et `checkCore()`.
- Confinement des fichiers et imports au dossier du projet ; refus des chemins manquants ou sortant du projet.
- Vérification des écrans déclarés et de leurs références `interfaceId`, ainsi que de `initialScreen`.
- Le serveur d'aperçu transmet les modules validés au client Web, qui démarre `mountModularApp()` et son runtime de navigation.
- Ajout de la route locale `/src/module-runtime.mjs` requise par le module runtime importé dans la WebView.
- Desktop Rust réutilise le même serveur d'aperçu et donc le même chargeur Web.
- Le rechargement à chaud surveille aussi le manifeste, les fichiers modules et leurs imports transitifs.
- Ajout d'un exemple complet `examples/application-modulaire/` et de tests de validation.

Limite : les interfaces graphiques restent déclarées dans le fichier `.bk` principal et mappées depuis le manifeste. Les fonctions Core importées sont validées, mais ne sont pas encore appelables depuis les actions/widgets de l'interface. La syntaxe déclarative d'écran `.bk` par module reste un chantier ultérieur.

Tests compiler : 171 réussis, 0 échec.
