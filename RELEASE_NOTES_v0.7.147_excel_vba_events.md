# BERKIOS GRAPHIC v0.7.147 — Excel VBA et événements

- Amélioration du traducteur statique VBA : procédures, événements Excel fréquents, affectations de cellules, messages, conditions et boucles For simples.
- Ajout de `--vba <module.bas|module.cls>` à l'importateur CLI afin d'attacher au projet des modules source exportés depuis l'éditeur VBA.
- Les événements détectés sont ajoutés au tableau `events` du projet avec le statut `needs_review`; ils ne sont pas exécutés automatiquement.
- Les instructions non reconnues et les opérations potentiellement dangereuses restent en diagnostics.
- Tests Excel Engine : 10 réussis.

## Limites
Le projet VBA binaire d'un fichier XLSM n'est pas décompilé automatiquement. Les sources `.bas` / `.cls` doivent être exportées séparément. Le traducteur ne couvre qu'un sous-ensemble de VBA et le code généré doit être validé et raccordé aux actions autorisées du runtime avant utilisation en production.
