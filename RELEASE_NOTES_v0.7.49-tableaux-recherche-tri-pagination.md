# BERKIOS GRAPHIC v0.7.49 — Tableaux de données interactifs

## Changements
- Recherche instantanée dans les valeurs des colonnes affichées.
- Tri ascendant/descendant par colonne, avec comparaison numérique lorsque les valeurs sont numériques, sinon comparaison textuelle adaptée au français.
- Pagination par blocs de 8 lignes, avec navigation précédent/suivant et nombre de résultats.
- L’état de recherche, de tri et de page est conservé lors des rafraîchissements de rendu.
- Les tableaux liés aux modèles métier chargent les enregistrements sauvegardés dès l’ouverture de l’aperçu et gardent les actions Modifier et Supprimer.

## Vérification
- Tests Node intégrés et vérification TypeScript à lancer dans `studio`.
- Pour compiler l’application web : `npm ci`, puis `npm run build`.
