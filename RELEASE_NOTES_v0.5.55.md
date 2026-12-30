# BERKIOS GRAPHIC v0.5.55 — Graphiques et KPI liés aux données locales

## Nouveautés

- Graphiques : possibilité de sélectionner un modèle de données local, un champ de libellés et un champ numérique. Le runtime Flutter lit jusqu’à 20 enregistrements du modèle et construit le graphique à partir de ces données.
- KPI : possibilité de choisir un modèle, un champ numérique et une agrégation (`sum`, `avg`, `count`, `min`, `max`).
- Les composants conservent leurs valeurs de démonstration comme solution de repli lorsque la source n’est pas configurée.
- Le Bridge valide les références des modèles, l’existence des champs et le type numérique requis pour les valeurs.
- Nouveaux tests de contrat pour les sources valides, les modèles inconnus, les champs non numériques et le code Flutter généré.

## Limites connues

- Les données dynamiques proviennent des enregistrements du stockage local SQLite du runtime généré ; il ne s’agit pas encore d’une liaison directe aux API REST ni d’une actualisation en temps réel après chaque modification CRUD.
- Les graphiques et KPI utilisent un `FutureBuilder` pour lire les données à l’affichage. Le rafraîchissement automatique après ajout/modification/suppression reste à valider et à améliorer.
- Aucun build Flutter natif Windows ou Android n’a été exécuté dans cet environnement. Le code Dart généré doit être validé avec `flutter analyze` et un build natif.

## Tests exécutés

- Tests Bridge : 24 réussis.
- Vérification syntaxique JavaScript du générateur : réussie.
- Build Studio / typecheck TypeScript : à exécuter dans un environnement avec les dépendances npm installées.
- Build natif Flutter : à valider sur la machine cible.

## Vérifications exécutées dans l’environnement de préparation

- Studio : 94/94 tests (`node --experimental-strip-types --test tests/*.test.ts`).
- Bridge : 24/24 tests (`node --test tests/*.test.mjs`).
- BERKIOS CODE : 49/49 tests (`node --experimental-strip-types --test tests/*.test.mjs`).
- `node --check bridge/generator.mjs` : réussi.
- Typecheck / build Vite : non exécutés, car l’installation npm des dépendances a expiré.
- Analyse Dart et builds natifs : non exécutés, Flutter n’est pas disponible ici.
