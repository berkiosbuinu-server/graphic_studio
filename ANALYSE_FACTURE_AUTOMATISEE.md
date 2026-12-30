# Analyse statique — FACTURE AUTOMATISEE.xlsm

Date d'analyse : 2 novembre 2026. Le classeur a été inspecté comme paquet OOXML ; aucune macro n'a été exécutée.

## Structure du classeur constatée

- `ACCUEIL` — feuille visible et première feuille déclarée dans le classeur.
- `STOCK` — feuille visible.
- `VENTE` — feuille `veryHidden` (masquée par VBA/Excel, pas seulement masquée via l'interface normale).
- `FACTURE` — feuille visible ; zone d'impression déclarée `E2:G36`.
- `PARAMETRE` — feuille visible.
- Le classeur a les propriétés `showHorizontalScroll="0"`, `showVerticalScroll="0"` et `showSheetTabs="0"`, cohérentes avec une interface Excel personnalisée où la navigation standard est cachée.
- Neuf noms définis pointent actuellement vers `#REF!` : `Clientdate`, `Clientnom`, `ClientNum`, `datefactures`, `Nosdates`, `NosProduits`, `Nostypes`, `numfacture`, `Typesavendre`. Les listes ou contrôles qui les utilisent devront être réparés ou remappés lors de la migration.

## Ce qui reste à établir par l'analyse VBA

Le paquet contient `xl/vbaProject.bin`, mais ce rapport OOXML ne permet pas à lui seul de déterminer le code exact de `ThisWorkbook`, le premier `UserForm.Show`, ni la liste exacte des contrôles du designer MSForms. Ces éléments ne doivent pas être devinés. Il faut extraire les modules VBA, lire `ThisWorkbook` et les procédures appelées, puis décoder les flux du designer ou exporter les UserForms en `.frm` + `.frx` depuis Excel.

## Comportement attendu dans BERKIOS GRAPHIC

1. Afficher l'inventaire des cinq feuilles et conserver `VENTE` comme feuille masquée dans les métadonnées.
2. Lire et signaler les noms définis en erreur `#REF!`.
3. Analyser `ThisWorkbook` sans exécuter le code et suivre les appels de procédures pour identifier l'interface de lancement.
4. Reconstruire chaque UserForm seulement à partir des propriétés effectivement décodées ; les indices binaires doivent rester signalés comme non vérifiés.
5. Préserver le code VBA et les ressources originales en attendant une traduction validée.

## Sécurité et fiabilité

L'analyse est statique. Aucun code VBA n'a été exécuté. La première feuille `ACCUEIL` n'est pas une preuve suffisante de l'interface qui lance l'application : les macros peuvent ouvrir un formulaire avant ou après l'activation d'une feuille.
