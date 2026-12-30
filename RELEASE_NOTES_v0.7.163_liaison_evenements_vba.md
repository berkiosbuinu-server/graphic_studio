# BERKIOS GRAPHIC v0.7.163 — Liaison statique des événements VBA

## Nouveautés

- Extraction statique d'un sous-ensemble sûr des corps d'événements VBA vers des actions Excel BERKIOS autorisées.
- Reconnaissance des écritures littérales explicitement qualifiées par `Worksheets("...").Range("...").Value` et des commandes `Application.Calculate`.
- Les expressions dynamiques et les références à la feuille active sont laissées en diagnostic de revue manuelle ; aucun code VBA n'est exécuté.
- Les actions extraites sont intégrées dans les événements du projet importé, mais leur statut reste `needs_review` jusqu'à validation explicite.
- L'activation d'un événement sans action autorisée est désormais refusée.
- Les tests associés couvrent l'extraction, les diagnostics, la validation et l'exécution via le runtime Excel.

## Limites

La conversion automatique reste volontairement limitée aux actions statiques simples. Les variables VBA, références `Target`, boucles, appels de fonctions, formulaires et actions métier nécessitent encore une traduction et une liaison explicites.
