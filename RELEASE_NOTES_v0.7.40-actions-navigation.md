# BERKIOS GRAPHIC v0.7.40 — actions et navigation

## Améliorations
- Les composants de navigation principaux (barre de navigation, menus latéraux, onglets, fil d’Ariane et lien hypertexte) reçoivent une action `open-interface` lorsqu’ils sont ajoutés au canevas.
- Si une autre interface existe déjà, elle est proposée comme cible initiale. La cible reste modifiable dans Propriétés.
- Le bouton de fermeture reçoit `close-interface`.
- Les composants de validation et de réinitialisation de formulaire reçoivent respectivement `submit-form` et `reset-form`.
- Les composants d’aide, de menu contextuel, de synchronisation cloud et d’exécution de script affichent une indication de configuration plutôt que de prétendre effectuer une opération non configurée.
- Toutes les actions restent modifiables dans la section « Action au clic ». Les actions s’exécutent en mode Aperçu conformément au runtime existant.

## Vérifications
- Ajout de tests de régression pour les valeurs d’action par défaut et la sélection d’une interface cible.
