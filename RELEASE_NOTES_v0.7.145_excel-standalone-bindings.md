# BERKIOS GRAPHIC v0.7.145 — Liaisons autonomes des cellules Excel

## Ajouts

- Les composants `label`, `input` et `checkbox` peuvent lire et écrire des cellules du classeur déjà converti sans lancer Microsoft Excel.
- Le choix de feuille utilise la feuille associée au composant lorsqu'elle est définie, sinon la feuille sélectionnée dans la grille, puis la première feuille disponible.
- Les actions de bouton `excel-read` et `excel-write` fonctionnent aussi sur les feuilles importées d'un projet BERKIOS autonome.
- Les écritures recalculent les formules prises en charge, actualisent les tables converties et déclenchent l'autosauvegarde du projet.
- La section de liaison reste disponible dans les propriétés d'un projet autonome qui contient `excelWorkbook.sheets`.
- Les actions Office.js restent disponibles lorsqu'un classeur Excel est réellement ouvert dans le complément Office.

## Vérifications

- Tests Studio : 846 réussis.
- Tests Excel Engine : 6 réussis.
- Vérification TypeScript : réussie.
- Build Vite : non exécuté, car la dépendance locale `vite` n'est pas installée dans l'environnement de travail (`vite: not found`). Exécuter `npm install` dans `studio/`, puis `npm run build`.

## Limites connues

- La compatibilité des formules reste limitée au sous-ensemble du runtime existant.
- Les macros VBA ne sont pas exécutées par cette liaison autonome.
- L'intégration a passé les tests automatisés, mais nécessite encore un test manuel avec un classeur réel dans l'application desktop.
