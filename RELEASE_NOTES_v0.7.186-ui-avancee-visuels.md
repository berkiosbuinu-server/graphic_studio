# BERKIOS GRAPHIC v0.7.186 — UI avancée : rendu visuel

## Changements
- Ajout d'alias anglais explicites pour les commandes d'interface avancée.
- `grille-donnees` affiche un tableau HTML à partir de `{ "columns": ["Nom"], "rows": [{"Nom":"..."}] }`.
- `graphique-afficher` rend un graphique SVG à barres ou courbes à partir de `{ "labels": [...], "values": [...] }`.
- `kanban` affiche les colonnes et cartes fournies par `{ "columns": [{"title":"À faire", "cards":[{"title":"Tâche"}]}] }`.
- `calendrier-afficher` présente les événements de `events` sous forme de liste.
- `carte-afficher` présente les lieux/repères sous forme de liste avec coordonnées éventuelles.
- Le JSON est rendu comme données, jamais interprété comme HTML.
- Mise à jour du test du catalogue pour inclure « Interface avancée » et correction de la valeur de référence kg → lb.

## Limites connues
- `carte-afficher` n'intègre pas encore de fond cartographique ni de tuiles géographiques.
- `calendrier-afficher` présente une liste d'événements et non une grille mensuelle interactive.
- Le Kanban est rendu visuellement, mais le déplacement de cartes entre colonnes et leur persistance restent à connecter.
- `tableau-colonne-trier` attend un index numérique de colonne ; `tableau-filtrer` attend un index puis une valeur.
- Le typecheck/build TypeScript global reste bloqué par des erreurs dans `module-contracts.ts` et `project-folder.ts` qui ne concernent pas cet adaptateur UI.
- Le test ciblé des commandes passe ; les tests de contrats de modules dans la suite complète échouent toujours.
