# BERKIOS GRAPHIC v0.7.240 — Détection du démarrage Excel et récupération des UserForms

## Changements
- Analyse statique de `ThisWorkbook` : `Workbook_Open`, `Workbook_Activate`, `Workbook_Add` et `Auto_Open`.
- Suit les appels de procédures simples pour identifier le premier `UserForm.Show` ou l'activation d'une feuille.
- Propose l'interface trouvée comme interface initiale de l'application ; le résultat et la preuve sont enregistrés dans `excelImport.startupAnalysis`.
- Les UserForms présents dans `vbaProject.bin` sans fichier `.frm` exporté reçoivent une interface BERKIOS et gardent leur code-behind ; les flux du designer binaire restent conservés en Base64.
- Ajout de tests couvrant le démarrage par formulaire, l'appel indirect et l'activation de feuille.

## Limites
- Les contrôles, positions, propriétés, listes et images stockés dans le designer MSForms binaire ne sont pas encore décodés en widgets individuels. Ces formulaires sont créés comme interfaces de récupération et signalés explicitement comme incomplets.
- Le code VBA n'est jamais exécuté automatiquement. Le choix du point d'entrée est une proposition à valider, car des appels dynamiques, compléments Excel, rubans ou événements externes peuvent modifier le démarrage.
