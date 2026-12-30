# BERKIOS GRAPHIC v0.7.62 — Exemples BERKIOS CODE et formation

## Changements
- Remplacement des dix anciens exemples par dix applications différentes.
- Les scripts de composants pilotent les interactions dans les exemples.
- `events` reste vide dans tous les composants d'exemple ; `buttonAction` est neutralisé.
- Création de `formation/` avec un parcours pédagogique en fichiers Markdown.
- Ajout de leçons sur les composants, scripts, commandes, calculs, débogage, exercices et limites runtime.

## Validation effectuée
- Contrôle JSON de tous les projets d'exemple.
- Vérification que chaque widget a `events: []`.
- Vérification qu'aucun script d'exemple n'est vide pour les boutons qui exécutent du code.
- Vérification des fichiers de formation.
- Le test interactif dans le Studio et le build TypeScript doivent encore être exécutés dans un environnement où les dépendances sont installées.
