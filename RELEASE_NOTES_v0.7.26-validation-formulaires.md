# v0.7.26 — Matrice de validation des formulaires générés

## Objectif
Renforcer les tests de contrat du code Flutter généré pour les champs de formulaire.

## Vérifications ajoutées
- champ obligatoire et message personnalisé ;
- longueurs minimale et maximale ;
- format d’adresse e-mail ;
- saisie numérique et bornes min/max ;
- expression régulière et message associé ;
- appel de la validation avant les écritures CRUD.

## Portée
Les tests inspectent le code généré et vérifient les contrats de validation. Ils ne remplacent pas une exécution interactive de l’application sur Windows, navigateur ou Android.
