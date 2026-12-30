# Export sécurisé des UserForms Excel vers BERKIOS GRAPHIC

> **Depuis la v0.7.243, ces outils ne sont plus nécessaires pour importer un `.xlsm`.** Le Studio et la CLI lisent directement `vbaProject.bin` (modules VBA + designers UserForm, décodeur MS-OFORMS `excel_engine/src/msforms-designer.mjs`) sans Excel ni script externe. Les deux outils de ce dossier (`export-vba-project.ps1` en PowerShell, `VbCodeExtractor.py` en Python) servent désormais de **référence de vérification** : exporter un classeur avec Excel puis comparer l'export `.frm` au résultat du décodeur est la seule façon de valider une nouvelle classe de contrôle (CheckBox, ComboBox, ListBox, Frame…) avant de la déclarer « vérifiée ». Ils exigent Windows + Excel de bureau et l'accès approuvé au modèle d'objet VBA ; `VbCodeExtractor.py` demande en plus `py -m pip install pywin32 openpyxl`.

Le format binaire MSForms contenu dans `vbaProject.bin` ne peut pas être reconstruit fidèlement à partir de simples chaînes trouvées dans le flux. Pour les classeurs `.xlsm`, ce script utilise Excel lui-même pour exporter le format d'échange officiel `.frm` + `.frx`, puis BERKIOS peut parser la définition du formulaire et conserver ses ressources.

## Conditions

- Windows avec Excel de bureau installé.
- PowerShell 5.1 ou PowerShell 7 sur Windows avec COM Excel disponible.
- Dans Excel, autoriser l'accès approuvé au modèle d'objet du projet VBA : **Fichier > Options > Centre de gestion de la confidentialité > Paramètres du Centre > Paramètres des macros > Accorder l'accès approuvé au modèle d'objet du projet VBA**.
- Le script n'active pas les macros : `AutomationSecurity = 3` (désactivation forcée), ouverture en lecture seule, aucune procédure VBA n'est appelée.

## Utilisation

Depuis PowerShell :

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\tools\excel-vba\export-vba-project.ps1 `
  -WorkbookPath "C:\chemin\FACTURE AUTOMATISEE.xlsm" `
  -OutputDirectory "C:\temp\FACTURE_AUTOMATISEE_export"
```

Sortie :

- `UserForms\*.frm` : propriétés, disposition et contrôles exportables ;
- `UserForms\*.frx` : ressources binaires associées (images et autres données) ;
- `Modules\ThisWorkbook.cls` : code du classeur pour l'analyse statique du démarrage ;
- `Modules\*.bas` et `*.cls` : modules et classes exportés ;
- `manifest.json` : inventaire et code source du composant `ThisWorkbook`.

## Limites et sécurité

Ce script exporte le projet VBA ; il ne garantit pas que toutes les propriétés propriétaires de contrôles tiers soient interprétables. Il ne lance pas l'application Excel et ne prouve pas à lui seul quel formulaire s'affiche en premier. L'analyse statique de `Workbook_Open`, `Workbook_Activate`, `Auto_Open` et des procédures appelées reste nécessaire. Si l'accès au projet VBA est verrouillé ou refusé, le script s'arrête et explique la configuration requise.
