# Exemples Excel / VBA pour BERKIOS GRAPHIC

Ce dossier est réservé aux exemples Excel. **Toute nouvelle version qui modifie l’import Excel, les composants Excel, le moteur Excel ou la traduction VBA doit conserver ce dossier et y ajouter ou mettre à jour au moins un exemple pertinent.** Ne pas supprimer les exemples existants sans remplacement.

## Exemples

1. `01-gestion-epargne.berkios.json` — formulaire adhérent, dépôt/retrait et liaisons aux feuilles `Adherents` et `Operations`.
2. `02-gestion-stock.berkios.json` — article, quantité, prix et formule de valeur.
3. `03-ventes-et-total.berkios.json` — saisie de vente et cellule de total.
4. `04-galerie-userforms.berkios.json` — contrôles courants des UserForms : saisie, case à cocher, liste, option et curseur.
5. `05-manifeste-import-classeur.json` — manifeste liant le classeur, ses modules VBA et le projet BERKIOS.
6. `classeurs/modules/*.bas` et `vba/*.bas` — modules VBA à analyser statiquement.
7. `vba/frmClient.frm` — UserForm d’exemple avec un gestionnaire `Click` qui modifie des propriétés de contrôles par valeurs littérales.
7. `excel_engine/src/bundle-importer.mjs` — validation et import du manifeste en une seule commande.

## Comment tester

- Ouvrir le projet `.berkios.json` dans le Studio BERKIOS.
- Créer ou sélectionner les feuilles et cellules indiquées dans les propriétés `excelBinding`.
- Tester uniquement avec une copie du classeur.
- Importer tous les fichiers associés avec le manifeste : `node excel_engine/src/bundle-cli.mjs examples/excel/05-manifeste-import-classeur.json`. Exécutez la commande depuis la racine du dépôt et après `npm install` dans `excel_engine/`.
- Examiner les diagnostics de traduction VBA ; une traduction statique n’est pas une garantie d’équivalence fonctionnelle.

## Limites

Les classeurs `.xlsx` de démonstration sont réels et ouvrables dans Excel/LibreOffice. Les liaisons de cellules côté application et certains événements VBA/contrôles ActiveX/UserForms peuvent exiger une adaptation manuelle. Le code VBA fourni est analysé statiquement et n’est jamais exécuté automatiquement.

## Classeurs Excel de test inclus

Le sous-dossier `classeurs/` contient désormais des fichiers `.xlsx` réels, ouvrables avec Excel ou LibreOffice :

- `classeurs/01-gestion-epargne.xlsx` — feuilles `Adherents` et `Operations`, données de démonstration, soldes par formule et validation de type d'opération.
- `classeurs/02-gestion-stock.xlsx` — catalogue de stock, calcul de valeur et indicateurs simples.
- `classeurs/03-ventes-et-total.xlsx` — ventes, calculs de lignes, total général et graphique.
- `classeurs/modules/*.bas` — modules VBA séparés à utiliser avec le classeur de ventes et le pipeline d'import.

### Parcours d'essai conseillé

1. Ouvrir `05-manifeste-import-classeur.json` et vérifier les chemins des fichiers associés.
2. Importer `classeurs/03-ventes-et-total.xlsx` dans BERKIOS GRAPHIC.
3. Ajouter les fichiers `.bas` proposés dans le manifeste lorsqu'on vous demande les fichiers liés.
4. Associer le projet `03-ventes-et-total.berkios.json`, puis examiner les diagnostics et les liaisons produites.
5. Comparer les feuilles, les formules et les données avant/après conversion.

Les classeurs sont des jeux de données de démonstration et ne contiennent pas de macros intégrées. Les modules `.bas` restent des sources séparées pour permettre leur inspection et leur traduction statique.

## Import groupé du classeur et des fichiers liés

Le manifeste `05-manifeste-import-classeur.json` référence aussi `vba/frmClient.frm`, un UserForm d’exemple utilisé pour tester l’extraction des événements de contrôles et les affectations littérales de propriétés.

Le manifeste peut être importé en une commande :

```bash
cd excel_engine
npm install
node src/bundle-cli.mjs ../examples/excel/05-manifeste-import-classeur.json
```

Le validateur refuse les chemins absolus et les chemins qui sortent du dossier du manifeste, exige exactement un classeur existant et signale les dépendances facultatives manquantes. Il transmet ensuite les sources `.bas` et `.frm` au convertisseur, qui conserve les diagnostics de traduction. Le fichier `.berkios.json` existant indiqué dans le manifeste est référencé comme projet associé, mais n’est pas fusionné automatiquement avec le projet nouvellement converti.

### Fusion du projet BERKIOS associé

Le manifeste `05-manifeste-import-classeur.json` référence aussi `03-ventes-et-total.berkios.json`. L'import groupé ajoute désormais les interfaces/widgets de ce projet au projet généré depuis le classeur, sans remplacer les interfaces Excel. Les identifiants en collision sont ajustés. Après l'import, ouvrez le résultat dans le Studio et vérifiez les liaisons métier et les événements avant publication.

### Événements de contrôles UserForms (v0.7.164)

`vba/frmClient.frm` contient un exemple `cmdSave_Click` avec deux affectations littérales (`Caption` et `Value`). L'importeur enregistre ces actions comme `ui-set-property`; elles restent `needs_review` jusqu'à validation. Le runtime ne prend en charge que les propriétés `value`, `text`, `caption`, `visible` et `enabled` sur des contrôles existants. Les expressions VBA dynamiques sont conservées en diagnostic manuel.
