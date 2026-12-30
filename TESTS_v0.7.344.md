# Tests v0.7.344

- bridge : 417 tests, 413 réussis, 4 ignorés, 0 échec (dont engine-site-textfield 7, flutter-textfield 1).
- studio : textfield.test.ts 14/14, textarea.test.ts inchangé ; `tsc --noEmit` sans erreur (hors imports CSS, types Vite absents de l'environnement).
- Chromium : `python bridge/tests/browser/site-textfield.py` → 32/32.
- Suite complète du Studio : 8 tests échouent, **les mêmes 8 échouent sur l'archive d'origine (v0.7.342 + patch 0.7.343)** sans mes modifications : action-navigation-defaults, catalog-accordion, client-server-start, dialogs-cross-platform, excel-interfaces, interface-background, interface-code, package-registry-ui. Non liés au champ de texte.
- Non vérifiable ici : `flutter analyze` du Dart généré, `npm run build` du Studio (pas de réseau pour installer les dépendances).
