# v0.7.235 — Import des images et dessins XLSM

## Corrections
- Incorporation des images référencées par les dessins OOXML dans les composants des interfaces BERKIOS.
- Rendu des images Excel dans le Studio, sans dépendance au classeur source après import.
- Import des formes, groupes, descriptions et positions dans le chemin navigateur ; incorporation des médias dans le chemin desktop.
- Diagnostic explicite si le navigateur ne fournit pas les parties OOXML brutes nécessaires.

## Limites connues
- Les UserForms embarqués dans `vbaProject.bin` sont détectés et leur code peut être extrait, mais leur designer binaire n'est pas encore reconstruit automatiquement. Pour récupérer leur disposition, fournir les exports `.frm` et leurs ressources `.frx` depuis l'éditeur VBA.
- Les macros et événements importés restent inactifs jusqu'à validation explicite.
