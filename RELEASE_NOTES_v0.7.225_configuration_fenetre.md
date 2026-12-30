# BERKIOS GRAPHIC v0.7.225 — Configuration de la fenêtre native

- Ajout du bloc `fenêtre` dans `application` : titre, largeur, hauteur, redimensionnable et maximisée.
- Transmission de ces options au host Rust en mode développement.
- Mots-clés de fenêtre disponibles dans les lexiques français, anglais, espagnol et swahili pour préserver la cohérence des lexiques.
- Exemple `compiler/examples/fenetres-natives.fr.bk` mis à jour.
- Test de compilation de la configuration ajouté.
- `node --experimental-strip-types --test tests/compiler.test.mjs tests/preview.test.mjs tests/run.test.mjs` : 54 tests réussis.

Note : l'environnement de génération ne dispose pas de Cargo ; la compilation Rust doit être vérifiée sous Windows avec `build-host.bat`.
