# BERKIOS GRAPHIC v0.7.241 — Récupération prudente des designers UserForms binaires

## Changements
- Ajout de `excel_engine/src/userform-designer-recovery.mjs` pour inventorier les chaînes lisibles, les noms de propriétés connus et les signatures de types de contrôles dans les flux de designers conservés depuis `vbaProject.bin`.
- Le rapport est attaché à `excelImport.vbaProject.userFormDesignerRecovery` et inclut le nom du formulaire, les flux concernés, les indices trouvés et la présence du code-behind.
- Diagnostic explicite `VBA_USERFORM_DESIGNER_PARTIAL_RECOVERY` : l'inventaire n'est pas présenté comme un décodage des contrôles.
- Tests unitaires pour la récupération des indices et le cas sans designer binaire.

## Limites assumées
Ce jalon ne décode pas encore la structure binaire MS-OFORMS. Les positions, dimensions, propriétés exactes, éléments de listes, images et relations parent/enfant doivent rester « non vérifiés ». La reconstruction fiable des fenêtres complètes requiert un décodeur MS-OFORMS dédié ou l'export VBA `.frm` + `.frx` depuis Excel.
