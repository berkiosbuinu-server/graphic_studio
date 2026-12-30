# BERKIOS GRAPHIC v0.7.242 — Export des UserForms et du point d'entrée VBA

## Ajout
- Script Windows `tools/excel-vba/export-vba-project.ps1` pour exporter les UserForms via Excel en `.frm` et `.frx`, ainsi que les modules VBA et `ThisWorkbook`.
- Désactivation forcée des macros avant ouverture (`AutomationSecurity = 3`) et ouverture en lecture seule ; le script ne lance aucune procédure du classeur.
- Manifest JSON indiquant les feuilles, composants, fichiers exportés et source `ThisWorkbook` à analyser.
- Documentation de configuration, exécution et limites.

## Pourquoi cette voie
Le scanner de chaînes du flux `vbaProject.bin` n'est pas un décodeur MS-OFORMS et ne permet pas de déduire sûrement les positions, dimensions, propriétés et contrôles. L'export `.frm`/`.frx` via Excel fournit une représentation supportée et beaucoup plus exploitable pour la reconstruction.

## Prochaine étape
Lancer le script sur le classeur cible depuis Windows/Excel, analyser les fichiers `.frm` avec `parseUserForm`, décoder les ressources `.frx` référencées, puis corréler le code `ThisWorkbook` et les appels indirects pour déterminer le formulaire de démarrage avec un niveau de confiance explicite.
