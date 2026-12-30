# BERKIOS GRAPHIC v0.7.219 — Lanceur de fenêtres intégré

## Intégration
- Intégration du lanceur de fenêtres de bureau dans le compilateur BERKIOS existant.
- `berkios lancer` et `berkios run` partagent le même chemin d'exécution.
- Ordre par défaut : hôte natif Rust existant, fenêtre Electron multiplateforme si disponible, puis aperçu navigateur.
- Ajout de `berkios run --target desktop` pour demander explicitement une fenêtre de bureau et `--target web` pour forcer le navigateur.
- Conservation du chemin d'exécution des programmes CLI, `.bks` et `.berkios`.
- Ajout des tests du lanceur et inclusion de `window-host` dans les fichiers du paquet npm.

## Dépendances
Electron est réutilisé depuis les dépendances du dossier `desktop` (`cd desktop && npm install`). Aucun `node_modules` n'est inclus dans cette archive.

## Limites de validation
Les tests Node.js vérifient le routage de la commande, la sélection du lanceur, la présence de l'hôte et ses réglages de sécurité. L'ouverture réelle d'une fenêtre nécessite un environnement de bureau avec Electron installé. L'hôte Rust/WebView2 reste disponible et prioritaire lorsqu'il est compilé.
