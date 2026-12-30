# BERKIOS GRAPHIC v0.7.208 — Éditeur visuel de scénarios

## Intégration Studio
- Ajout d’un éditeur guidé dans les propriétés de chaque composant.
- Création de scénarios avec déclencheur, nom, conditions combinées par ET/OU, actions multiples dans ALORS et actions alternatives dans SINON.
- Ajout et retrait visuel de conditions et d’actions ; suppression de scénarios enregistrés.
- Aucun champ JSON n’est requis pour créer ou modifier un scénario.
- Les scénarios sont conservés dans le projet et normalisés au chargement.

## Exécution
- Le runtime déclenche les scénarios selon click/change/submit/load/focus/blur.
- Les valeurs courantes des composants sont fournies au moteur logique.
- Les actions sont exécutées séquentiellement via le moteur d’actions BERKIOS existant.
- Les événements historiques restent pris en charge.

## Limites à vérifier
- L’éditeur construit actuellement une branche SI et une branche SINON par scénario ; les groupes ET/OU de conditions sont supportés.
- Les scénarios complexes à branches SINON SI imbriquées nécessitent une extension de l’interface.
- Les actions spécialisées nécessitant un contexte dédié (création de données, résultats de commande) restent à raccorder explicitement.
