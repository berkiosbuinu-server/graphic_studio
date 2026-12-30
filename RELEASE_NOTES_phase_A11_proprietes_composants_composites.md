# BERKIOS GRAPHIC — Phase A11 : propriétés des composants composites

## Nouveautés
- Chaque modèle réutilisable peut exposer jusqu'à 20 propriétés configurables.
- Une propriété comprend une clé, un libellé, une valeur par défaut, un index d'enfant et un champ cible.
- Champs actuellement pris en charge : `text`, `name`, `icon`, `style.color` et `style.background`.
- Le panneau des composants réutilisables permet d'ajouter ou de remplacer une propriété exposée.
- À l'insertion d'un composant, le Studio demande les valeurs des propriétés et les applique aux éléments ciblés.
- Les propriétés sont sérialisées avec le projet ; l'import filtre les clés, champs et index invalides.
- Les couleurs saisies dans les propriétés exposées sont vérifiées avant application.

## Vérifications
- `tsc --noEmit` : réussi.
- `npm test` : 916 tests réussis.
- Le build de production Vite doit être vérifié dans un environnement où les dépendances du Studio sont installées.

## Limites connues
- La configuration des propriétés passe par des boîtes de dialogue successives, pas encore par un éditeur visuel dédié.
- Les liaisons couvrent les cinq champs listés ci-dessus ; les événements, données métier et actions ne sont pas exposés comme propriétés dans cette phase.
