# BERKIOS GRAPHIC v0.7.267 — Tableaux adaptatifs et mesure typographique

## Studio Web
- Largeurs de colonnes estimées à partir de `CanvasRenderingContext2D.measureText`, avec la police, la taille et la graisse réellement configurées.
- Modes de dimensionnement `auto`, `responsive` et `manual`.
- Largeur minimale et maximale configurables ; les pistes responsives remplissent l’espace disponible sans réduire la largeur intrinsèque mesurée.
- Suppression de la troncature systématique et du `nowrap` dans les cellules Excel ; le texte revient à la ligne et les lignes grandissent selon leur contenu.
- Les cellules conservent leur contenu complet, y compris les textes dépassant 120 caractères.

## Flutter généré
- Suppression de la contrainte historique de 220 px sur les cellules.
- Mesures intrinsèques des colonnes et largeur maximale configurable.
- Cellules affichées avec retour à la ligne ; champs éditables multilignes.
- Hauteur maximale des lignes non bornée afin que le contenu ne soit pas coupé.
- En-têtes adaptatifs et espacements proportionnels à la taille de police.

## Compatibilité
- Les anciennes propriétés `tableColumnWidths`, `tableRowHeight` et `tableRowHeights` restent prises en charge.
- Les largeurs personnalisées ne sont utilisées comme largeur fixe qu'en mode `manual` ; les anciens projets sans mode configuré bénéficient du calcul automatique.
- Les données, liaisons, tris, sélections, actions, éditions et pagination ne sont pas supprimés.

## Validation
- À exécuter : tests bridge, tests Studio, typecheck et build Studio.
- La compilation Flutter native nécessite un SDK Flutter sur la machine de validation.

## Projet MA_BOUTIKA
- Le tableau STOCK passe en présentation grille Excel, sans recherche ni pagination par défaut.
- Les actions Modifier / Supprimer restent masquées.
- Les tableaux du projet activent le dimensionnement adaptatif sans écraser les polices et couleurs déjà configurées.
