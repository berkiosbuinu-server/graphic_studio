# Gestion scolaire — conversion BERKIOS v0.7.201

Ce dossier est un résultat de conversion initiale du classeur `Gestion_Scolaire_Application.xlsx` et des sources VBA exportées. Le projet BERKIOS généré est `Gestion_Scolaire_BERKIOS.json` : il peut être importé dans BERKIOS GRAPHIC via **Importer un projet**.

## Interfaces générées

- **Accueil** : tableau de bord et navigation latérale BERKIOS.
- **Eleves** : interface et modèle de données des élèves.
- **Paiements** : interface et modèle de données des paiements.
- **Parametres** : interface des paramètres.
- **GESTION SCOLAIRE** (`frmMenu`) : boutons de navigation du menu VBA.
- **Fiche élève** (`frmEleve`) : contrôles natifs BERKIOS et événement d'enregistrement.
- **Enregistrer un paiement** (`frmPaiement`) : contrôles natifs BERKIOS, recherche de l'élève par matricule, référence de reçu et enregistrement.

## Import et vérification

1. Ouvrir BERKIOS GRAPHIC v0.7.201.
2. Pour utiliser la conversion déjà produite, choisir **Importer un projet** et sélectionner `Gestion_Scolaire_BERKIOS.json`.
3. Pour refaire l’import depuis le classeur, sélectionner `Gestion_Scolaire_Application.xlsx` puis ajouter les trois fichiers `VBA/frmMenu.frm`, `VBA/frmEleve.frm` et `VBA/frmPaiement.frm` comme fichiers associés. Ajouter aussi `modApplication.bas` et `ThisWorkbook.cls` pour conserver les modules et les diagnostics VBA.
4. Vérifier les interfaces, les modèles et les événements dans l'aperçu.
5. Tester l'ajout d'un élève, puis un paiement avec un matricule existant.

## Limites connues à vérifier

La source fournie est un classeur `.xlsx`, donc elle ne contient pas de projet VBA exécutable. Les sources exportées sont conservées sous `VBA/`. Les instructions VBA non reconnues (contrôles, calculs, initialisation et certaines opérations de classeur) sont signalées dans `rapport-conversion.json` plutôt qu'exécutées. Les formules du classeur doivent aussi être vérifiées dans l'aperçu BERKIOS. Ce résultat est une base de conversion à valider, pas une certification de parité complète avec Excel/VBA.
