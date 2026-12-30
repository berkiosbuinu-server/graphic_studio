# BERKIOS GRAPHIC v0.7.250 — Tableau Excel / DataTable sans commandes intégrées

## Nouveau composant du catalogue
- Ajout de **Tableau Excel (grille de cellules)** (`data.excel.tableau.cellules`).
- Présentation en grille de lignes et colonnes, inspirée des cellules Excel.
- Aucune barre de recherche, aucune colonne Modifier/Supprimer, aucun tri interactif ni titre/pied de tableau dans ce mode.
- Toutes les lignes sont affichées par défaut, sans pagination.

## Propriétés du tableau
- Nouvelle propriété **Activer la pagination**, désactivée par défaut.
- Quand elle est activée, le Studio affiche les commandes Précédent/Suivant ; le runtime Flutter affiche une navigation par pages (10 lignes par page).
- Les composants standards conservent leur mode de fonctionnement ; le mode Excel est explicite via `tableDisplayMode: "excel"`.
- Le composant « Tableau paginé avec tri par colonne » active désormais la pagination dès son insertion.

## Moteurs concernés
- Modèle de projet et normalisation des propriétés.
- Aperçu du Studio.
- Générateur Flutter / DataTable.
- Styles de grille façon feuille de calcul.

## Validation
- Test ciblé `bridge/tests/data-components.test.mjs` : réussi.
- Suite Bridge : 236 tests réussis, 5 échecs indépendants de cette modification (fichiers d'exemple manquants, incompatibilité Node/TypeScript et test de garde-fou existant).
- Le `typecheck` Studio n'a pas pu être exécuté : installation npm interrompue et type-definition `estree` incomplète dans l'environnement. À relancer après `npm ci` avec Node >= 22.18.
