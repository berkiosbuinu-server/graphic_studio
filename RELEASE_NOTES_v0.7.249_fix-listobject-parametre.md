# Correctif v0.7.249 — résolution des vrais tableaux Excel (ListObjects)

## Cause de l'erreur `Tableau introuvable : UTILISATEUR`

Le classeur contient bien un ListObject OOXML nommé `UTILISATEUR` sur `PARAMETRE!E6:F12`. L'import navigateur conservait les cellules et construisait une grille générique par feuille, mais ne construisait pas `excelPackage.inventory.sheets[].features.tables`, structure consultée par le runtime du classeur. Le traducteur produisait donc un appel à `table-chercher "UTILISATEUR" ...`, puis le runtime échouait faute de définition du ListObject.

## Correction

- Lecture des relations OOXML `tablePart` de chaque feuille et du XML de chaque tableau.
- Conservation du nom réel du tableau (`displayName`), de sa plage (`ref`) et de ses colonnes.
- Construction de `project.excelPackage.inventory.sheets[].features.tables`, structure attendue par l'hôte de classeur.
- `bindVbaMacros` utilise aussi cet inventaire comme source des noms de tableaux pour la traduction ; compatibilité de repli avec les anciens projets.
- Les feuilles et grilles de données existantes restent conservées ; l'inventaire ListObject est ajouté séparément.

## Validation ciblée

- Test de régression ajouté pour le code exact du bouton de connexion : `Sheets("PARAMETRE").ListObjects("UTILISATEUR")`, `ListColumns("NOM").DataBodyRange.Find(...)` et `Offset(0, 1)`.
- Vérifie la liaison du bouton, la traduction de la recherche et la lecture du mot de passe depuis la colonne adjacente.
