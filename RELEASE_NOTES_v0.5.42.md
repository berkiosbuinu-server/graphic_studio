# Notes de version — BERKIOS GRAPHIC v0.5.42

## Contrôles natifs de formulaire

Le runtime Flutter génère désormais des contrôles natifs pour les types `dropdown`/`select`, `switch` et `slider`.

- Les sélecteurs utilisent les options configurées dans le widget.
- Les interrupteurs gèrent une valeur booléenne.
- Les curseurs gèrent une plage numérique avec minimum, maximum et pas configurables.
- Les modifications mettent à jour les liaisons de données et déclenchent les événements `change`.
- Les valeurs sont disponibles dans les substitutions d’actions `{{nomDuComposant}}`.

## Vérification

Les tests Node du Bridge vérifient le code Dart généré et les paramètres transmis. La compilation Flutter native et l’exécution sur Windows/Android restent à valider sur une machine équipée du SDK Flutter et des toolchains requis.
