# BERKIOS GRAPHIC v0.7.83 — Application des droits dans Bridge

## Changements
- Le Bridge passe en version 0.7.34.
- Ajout d'un contrôle centralisé facultatif des sessions de compte avant les opérations POST du Bridge.
- En mode strict, les sessions invalides ou absentes sont refusées.
- La compilation Android est refusée si le backend ne retourne pas `mobileBuild: true` (Free ne peut pas compiler mobile).
- Le co-working est refusé hors Premium lorsqu'il est demandé explicitement.
- Le contrôle est activé en production avec `BERKIOS_ACCOUNT_ENFORCEMENT=1` et `BERKIOS_ACCOUNT_API_URL`.

## Intégration requise
Le Studio doit inclure `accountToken` dans le corps des appels Bridge. L'authentification du Bridge reste distincte de l'authentification du compte.

## Limites connues
- Le contrôle hors ligne par licence cryptographiquement signée n'est pas encore implémenté.
- L'intégration UI complète du jeton de compte et les tests de bout en bout multi-applications restent à faire.
- Le mode strict est désactivé par défaut pour préserver le fonctionnement des installations existantes ; il doit être activé sur le VPS après configuration du backend.
