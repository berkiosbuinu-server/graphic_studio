# BERKIOS GRAPHIC v0.7.307 — composant DataTable

- Nouveau composant **Tableau de données (DataTable)** : colonnes typées (texte, nombre, monnaie, pourcentage, date, booléen, badge, progression), tri, recherche, filtres par colonne, pagination, sélection simple/multiple, pied de totaux, états vide et chargement, accessibilité clavier/ARIA.
- **32 commandes BERKIOS CODE** `dt-*` (alias `datatable-*`) pour le remplir et le piloter : `dt-colonnes`, `dt-remplir` (JSON), `dt-importer-csv`, `dt-ajouter`, `dt-modifier`, `dt-trier`, `dt-filtrer`, `dt-selection`, `dt-calculer`, `dt-exporter`… Le catalogue passe de 607 à 639 commandes ; la leçon `formation/08` est régénérée.
- Application d'exemple : `examples/application/donnees/` (Suivi de stock), générée par `scripts/build-datatable-example.mjs`.
- Moteur pur `studio/src/model/datatable.ts` ; documentation `docs/DATATABLE_v0.7.307.md`.
- Tests : +25 (`datatable.test.ts`, `datatable-commands.test.ts`, `example-datatable.test.ts`). Les 10 échecs de la suite complète existaient avant ce changement.
- **Édition des cellules à la souris** (double-clic, F2, Tab/Entrée/Échap, cases booléennes d'un clic) et **redimensionnement des colonnes** (glisser le bord de l'en-tête, double-clic = automatique) ; nouvelles commandes `dt-largeur` et `dt-derniere-modification`, options `edition` et `redimensionnement`.
- **Arguments `dt-*` tolérants** : un nom de colonne ou de ligne qui est aussi un composant désigne d'abord la vraie colonne/ligne ; sinon la valeur du composant est utilisée.
- **Export site web** : le DataTable est publié (toutes les lignes dans le HTML + `datatable.js` pour tri, recherche, pages, sélection) ; le moteur du site est généré depuis le moteur du Studio (`scripts/generate-site-datatable.mjs`, test de fraîcheur). Vérifié dans Chromium.
- **Flutter** : widget natif + moteur Dart `berkios_datatable.dart` + 32 commandes dans l'interpréteur Dart (`generate-dart-script-tables.mjs` génère leurs spécifications) ; test `bridge/tests/flutter-datatable.test.mjs`.
- Limites : le Studio complet n'a pas été lancé (les gestionnaires de souris/clavier de `main.ts` sont vérifiés par `tsc`, pas à l'écran) ; **le code Dart n'a pas été compilé** (pas de SDK) : tests structurels seulement ; la suite complète garde ses échecs préexistants (10 Studio, 4 Bridge).
