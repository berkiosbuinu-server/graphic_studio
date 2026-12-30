# BERKIOS GRAPHIC v0.7.94 — Boucles dans le code des composants

## Ajouts
- Barre d'insertion de modèles de boucles dans l'éditeur BERKIOS CODE associé aux composants.
- `pendant-que` / `tant-que` : exécute une commande tant qu'une comparaison reste vraie, avec une limite de sécurité de 1000 itérations.
- `pour-chaque` : parcourt une liste séparée par des virgules et place chaque valeur dans une variable `$nom`.
- `repeter` / `répéter` conserve la boucle comptée existante.
- Les snippets sont insérés à la position du curseur, dans le code du composant sélectionné ou dans le code projet.

## Syntaxe dans les scripts de composants

```text
quand clic
  set "$compteur" "0"
  pendant-que "$compteur" < 5 alors incrementer "$compteur" 1
  pour-chaque "$fruit" dans "pomme,poire,kiwi" alors message "Fruit : {$fruit}"
  repeter 3 fois message "Terminé"
```

Les boucles sont des commandes sur une seule ligne avec une commande imbriquée après `alors`; les blocs indentés multi-lignes ne sont pas encore pris en charge par l'interpréteur de scripts de composants.

## Validation
- Tests automatisés du Studio : 481 réussis, 0 échec.
- Le build de production n'a pas pu être exécuté dans l'environnement de travail, car la dépendance locale Vite n'est pas installée (`vite: not found`).
