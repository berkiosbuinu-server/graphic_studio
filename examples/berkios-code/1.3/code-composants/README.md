# Exemples BERKIOS CODE — v0.7.62

Guide avancé : [bibliothèques après `si`, dans les boucles et opérations fichiers sur disque](12-bibliotheques-conditionnelles-et-fichiers-disque.md).

Ces dix applications sont nouvelles et distinctes des exemples historiques (compteur générique, calculatrice, stock, dépenses, tâches, rendez-vous, avis client, remise, demande d’accès et suivi de commandes).

## Règle essentielle : le comportement vient du code

Les boutons utilisent `widget.script.source`. Le tableau `events` de chaque composant est vide (`[]`) et les actions natives génériques sont désactivées (`buttonAction.type = none`). Ainsi, les exemples montrent le code des composants, pas une configuration d'actions JSON.

## Ouvrir un exemple

1. Décompressez l'archive.
2. Démarrez BERKIOS GRAPHIC avec la procédure habituelle.
3. Ouvrez un fichier `.berkios.json` dans `examples/code-composants/`.
4. Passez en mode Aperçu et cliquez sur les boutons.
5. Sélectionnez un bouton pour consulter ou modifier son script BERKIOS CODE.

## Applications

1. `01-bibliotheque-personnelle.berkios.json` — fiche de livre et remise à zéro du formulaire.
2. `02-convertisseur-unites.berkios.json` — calcul entre deux champs numériques.
3. `03-consommation-eau.berkios.json` — suivi de consommation.
4. `04-maintenance-atelier.berkios.json` — affichage, masquage et bascule des consignes.
5. `05-calculateur-facture.berkios.json` — calcul d'une ligne de facture.
6. `06-inscription-atelier.berkios.json` — formulaire et récapitulatif d'inscription.
7. `07-suivi-lecture.berkios.json` — suivi de lecture.
8. `08-reservation-espace.berkios.json` — préparation d'une demande de réservation.
9. `09-pointage-equipe.berkios.json` — compteur de présence.
10. `10-calculateur-prix-taxe.berkios.json` — calcul de taxe et de prix TTC.
11. `11-carnet-depenses-100-commandes.berkios.json` — application généraliste (v0.7.76) : saisie validée, listes, calculs, dates, couleur, confirmation, export `.txt`.
13. `13-fonctions-facture.berkios.json` — fonction déclarée en langage naturel (`fonction ligne prix quantite`), appel direct et `renvoyer` (v0.7.115).
14. `14-messages-types.berkios.json` — messages typés : fenêtre `message.modal`, avertissement, confirmation Oui/Non avec `alors … sinon …`, saisie (v0.7.116).

## Syntaxe disponible

```text
quand clic
  message "Action exécutée"
  set "Nom du composant" "Nouvelle valeur"
  increment "Nom du composant" 1
  decrement "Nom du composant" 1
  show "Nom du composant"
  hide "Nom du composant"
  toggle "Nom du composant"
  calculate "Résultat" "Valeur A" * "Valeur B"
```

## Fonctions (v0.7.115)

```text
fonction ligne prix quantite
  calculer "$montant" "$prix" * "$quantite"
  renvoyer "{$montant}"

quand clic
  ligne "Prix unitaire" "Quantité"
  set "Total de ligne" "{$resultat}"
```

Un en-tête `fonction nom paramètres`, puis des commandes en retrait : pas d'accolades, pas de parenthèses. On appelle la fonction par son nom (ou avec `appeler nom`). `renvoyer valeur` écrit dans `$resultat`. Les paramètres sont des variables `$nom` globales ; la récursion est refusée. Détails : `RELEASE_NOTES_v0.7.115-fonctions-composants.md`.

Opérateurs de calcul pris en charge : `+`, `-`, `*`, `/`. Le code est interprété par une liste de commandes autorisées ; ce n'est pas du JavaScript arbitraire.

Voir le dossier `formation/` à la racine pour le parcours pédagogique complet.

- `15-code-interface-variables-globales.berkios.json` — code d'interface (variables globales + fonction `ttc` partagée), variables locales et affectation `$net = ttc $base` (v0.7.121).
- `16-classes-comptes.berkios-code.txt` — classes, héritage, abstrait, statique, visibilité (v0.7.295).
- `17-interfaces-proprietes.berkios-code.txt` — interfaces (`interface` / `implemente`), propriétés (`propriete` + `lire` / `ecrire`), tests `est` et `nomclasse` (v0.7.303).
- `18-recursion-defauts-statiques.berkios-code.txt` — récursion, méthode par défaut d'interface, propriété statique (v0.7.304).
