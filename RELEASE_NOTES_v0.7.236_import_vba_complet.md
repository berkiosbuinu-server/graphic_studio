# BERKIOS GRAPHIC v0.7.236 — Traçabilité du code VBA et des événements

## Objectif
Renforcer la chaîne XLSM → BERKIOS pour que le code-behind, les procédures et les événements ne disparaissent jamais silencieusement lors de l'import.

## Changements
- Reconnaissance élargie des événements Workbook, Worksheet, UserForm et contrôles : initialisation, fermeture, mise à jour, focus, clavier, souris, double-clic, calcul, sauvegarde et navigation.
- Les instructions présentes dans le corps d'un événement qui ne correspondent pas à une action BERKIOS sûre produisent désormais un diagnostic `VBA_EVENT_STATEMENT_NOT_MAPPED` avec la ligne et le texte source.
- Les événements restent `needs_review` : aucune macro n'est exécutée ni activée automatiquement.
- Correction de la détection des stockages de designers UserForms dans le conteneur CFB : recherche du nom de formulaire dans les segments de chemin, y compris sous `VBA/`.
- Les flux binaires `f` / `o` du designer UserForm sont extraits et préservés dans le manifeste de conversion sous forme Base64. Leur interprétation visuelle en contrôles BERKIOS reste une étape distincte.
- Le code source des modules VBA et les flux de designer restent associés au projet ; les éléments non convertis sont explicitement signalés.

## Vérifications
- `node --check` sur le lecteur VBA, le traducteur et l'extracteur d'événements.
- Tests ciblés `vba-event-actions` et `vba-pipeline` : 11/11 réussis.
- La suite complète du lecteur/converter n'a pas pu être exécutée dans cet environnement : les dépendances npm de l'Excel Engine n'ont pas pu être installées dans le délai disponible.

## Limites connues
- Les flux UserForms sont préservés, mais leur format binaire MSForms doit encore être décodé pour reconstruire automatiquement tous les contrôles, propriétés, images et positions.
- La conversion automatique complète de toutes les instructions VBA et des bibliothèques COM/ActiveX n'est pas garantie. Chaque instruction non prise en charge doit rester dans la source et apparaître dans les diagnostics.
