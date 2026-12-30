# v0.7.293 — Entrées / Sorties (input / output)

Nouvelle catégorie « Entrées / Sorties » : 12 commandes BERKIOS CODE (alias FR/EN).

## Entrées (input)
| Commande | Effet |
|---|---|
| `entree "Question" "$r" [texte\|entier\|nombre\|date] ["défaut"]` / `input` | Saisie typée, redemandée tant qu'elle est invalide ; vide si annulée. |
| `entree-entier` / `input-int` | Nombre entier. |
| `entree-nombre` / `input-number` | Nombre (virgule ou point). |
| `entree-date` / `input-date` | Date renvoyée en AAAA-MM-JJ. |
| `entree-oui-non` / `input-yesno` | Question oui/non → `vrai` ou `faux`. |
| `entree-choix "Question" "$r" "a\|b\|c"` / `input-choice` | Valeur parmi une liste (redemandée sinon). |

## Sorties (output)
| Commande | Effet |
|---|---|
| `sortie "Texte"` / `output` | Message d'information. |
| `sortie-erreur` / `output-error` | Message d'erreur. |
| `sortie-succes` / `output-success` | Message de réussite. |
| `sortie-ajouter "Cible" "Texte"` / `output-append` | Ajoute une ligne au texte d'un composant (journal, console). |
| `sortie-effacer "Cible"` / `output-clear` | Vide le composant. |
| `sortie-formater "Modèle %1 %2" "$r" v1 v2` / `output-format` | Compose un texte (`%1`, `%2`…, `%%`). |

Catalogue : 502 commandes. Tests : 3 nouveaux. Les commandes s'appuient sur les hôtes existants (`ask`, `confirm`, `notify`) ; port Dart en v0.7.293 (Dart non compilé). `entree-oui-non` renvoie `true`/`false`.
