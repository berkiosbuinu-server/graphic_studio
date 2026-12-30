# BERKIOS GRAPHIC v0.5.52 — Graphiques et KPI configurables

## Nouveautés

- Ajout des types de composants `chart` et `kpi` au modèle de projet et à la palette du Studio.
- Configuration du graphique : type déclaré (`bar`, `line`, `pie`), libellés et valeurs numériques (20 éléments maximum).
- Configuration KPI : valeur, unité/devise et tendance en pourcentage.
- Conservation des propriétés dans la sérialisation et la réouverture des projets.
- Aperçu visuel dans le Studio et rendu Flutter initial dans le générateur.
- Mise à jour du schéma JSON et ajout d'un test aller-retour pour les propriétés de graphiques/KPI.

## Limites à connaître

- Les valeurs sont configurées manuellement ; elles ne sont pas encore reliées automatiquement à un modèle métier, une API ou une base SQLite.
- Dans cette version, le rendu natif du graphique utilise des barres pour les séries. Les modes `line` et `pie` sont déclarés et visibles dans l'éditeur, mais leur rendu spécialisé complet reste à implémenter.
- Aucun build natif Windows/Android n'a été exécuté dans cet environnement. Il faut générer un projet de test puis lancer `flutter pub get`, `flutter analyze` et le build sur une machine avec Flutter configuré.

## Tests

- Studio : 94 tests réussis.
- Bridge : 20 tests réussis, dont le contrat Graphique/KPI et la vérification du code Flutter généré.
- BERKIOS CODE : 49 tests réussis.
- `tsc --noEmit` et `node --check bridge/generator.mjs` réussis.
- La compilation Vite complète n'a pas pu être exécutée : les dépendances Vite n'étaient pas présentes et l'installation a dépassé le délai disponible.
