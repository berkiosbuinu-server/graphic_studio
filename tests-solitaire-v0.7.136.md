# Résultats des tests — v0.7.136

- Projet `examples/solitaire.berkios.json` : JSON lisible, composant `gamecanvas` présent, script utilise les commandes MyGame natives.
- Génération Flutter Solitaire : vérification du composant canevas, des gestes tap/glissement et du runtime qui contient les commandes `solitaire-*`.
- Tests Bridge : `node --experimental-strip-types --test tests/*.test.mjs` depuis `bridge/`.
- Résultat observé dans cet environnement : **132 tests réussis, 0 échec**.
- Synchronisation du catalogue des commandes Dart : `node --experimental-strip-types scripts/generate-dart-script-tables.mjs --check` réussit dans le cadre de la suite.

Limite : aucun SDK Flutter/Dart n'est disponible ici pour une compilation Windows/Android réelle. Les tests sont des tests automatisés Node.js portant sur les contrats et le code généré; ils ne remplacent pas un test manuel du jeu sur appareil.
