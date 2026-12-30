# BERKIOS GRAPHIC v0.7.162 — Fusion des projets Excel et BERKIOS

## Nouveautés
- L'import groupé lit maintenant le fichier référencé avec le rôle `berkios-project`.
- Les interfaces du projet BERKIOS associé sont ajoutées au projet issu du classeur, sans écraser les interfaces générées depuis Excel.
- Les anciens projets contenant uniquement `canvas` et `widgets` sont pris en charge, ainsi que les projets contenant `interfaces`.
- Les identifiants d'interfaces et de composants en collision sont rendus uniques; les références textuelles aux composants dans une même interface sont adaptées.
- Les modèles de données, relations et événements existants sont ajoutés au projet fusionné.
- Les informations de fusion sont conservées dans `excelImport.mergedProject`.
- Les sources VBA demeurent analysées statiquement : aucune macro n'est exécutée.

## Tests
- Tests de fusion ajoutés pour l'ancien format et le format multi-interfaces.
- Tests ciblés `project-merger` et `bundle-importer` : 6/6 réussis.

## Limites
- La fusion conserve les écrans et données, mais ne peut pas garantir la compatibilité métier de toutes les références personnalisées ou actions dynamiques; vérifier le projet fusionné dans le Studio avant publication.
