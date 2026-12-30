# BERKIOS GRAPHIC v0.7.156 — génération Dart procédurale

## Ajouts
- Générateur Dart pour l'IR procédural BERKIOS issu du traducteur VBA.
- Génération de fonctions, variables, affectations, conditions, boucles, messages, journalisation, attente et accès simples aux cellules.
- Le pipeline VBA expose le code Dart généré, son nom de fichier et l'indication que des adaptateurs d'exécution sont nécessaires.
- Les instructions ou expressions inconnues restent bloquantes; aucun VBA importé n'est exécuté automatiquement.
- Version du compilateur BERKIOS CODE portée à 0.8.7.

## Limites connues
Le code Dart est un premier backend procédural, pas encore une application Flutter complète. Les adaptateurs Flutter (widgets/navigation), la persistance, l'interaction native avec Excel et la fidélité complète des événements/UserForms nécessitent encore une intégration et des tests ciblés. Une génération de source ne signifie pas que tous les projets VBA sont convertis sans intervention.
