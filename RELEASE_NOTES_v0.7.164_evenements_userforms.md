# BERKIOS GRAPHIC v0.7.164 — Événements UserForms

## Changements

- Les fichiers `.frm` peuvent contribuer aux événements du projet, en plus des modules `.bas`.
- Extraction statique limitée des affectations littérales de propriétés de contrôle : `Me.control.Value/Text/Caption/Visible/Enabled = valeur`.
- Les actions `ui-set-property` sont ajoutées à la liste blanche du runtime ; les propriétés et les contrôles cibles sont validés.
- Les événements importés restent `needs_review` et doivent être activés explicitement.
- Ajout de `examples/excel/vba/frmClient.frm` et référence facultative dans le manifeste d'import groupé.

## Limites

Les expressions dynamiques, appels VBA arbitraires, événements complexes et ressources `.frx` ne sont pas exécutés ni traduits automatiquement. Les événements nécessitent une validation explicite.
