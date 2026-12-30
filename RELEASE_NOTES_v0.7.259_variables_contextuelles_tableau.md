# BERKIOS GRAPHIC v0.7.259 — Variables contextuelles des actions de tableau

## Nouveautés

Les commandes personnalisées des boutons Modifier/Supprimer des tableaux peuvent utiliser des variables contextuelles :

- `$ligne.id` : identifiant de l'enregistrement.
- `$ligne.<champ>` : valeur d'un champ de la ligne (nom exact ou en minuscules).
- `$tableau.nom` : nom, libellé ou identifiant du composant tableau.
- `$tableau.modele` : identifiant du modèle de données lié.

Les variables sont résolues avant l'exécution de la commande BERKIOS. Le runtime reçoit également le contexte complet comme quatrième argument : identifiant, enregistrement, modèle et dictionnaire des variables.

Les commandes standards `donnees-modifier`, `tableau-modifier`, `data-update`, `donnees-supprimer`, `tableau-supprimer` et `data-delete` conservent leur comportement natif.

## Validation

- Tests du générateur Flutter : 35/35 réussis.
- Analyse syntaxique JavaScript du générateur : réussie.
- La compilation Flutter native doit être effectuée avec Flutter installé sur la machine cible.
