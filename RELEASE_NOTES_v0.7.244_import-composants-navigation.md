# BERKIOS GRAPHIC v0.7.244 — Import des composants à leur place + choix de la navigation

## Ce qui change
1. **Chaque composant à sa place.** Images, icônes, formes et groupes sont placés avec les vraies dimensions de la feuille : largeurs de colonnes, hauteurs de lignes, colonnes/lignes masquées, ancrages `twoCell`/`oneCell`/`absolute` (`sheet-layout.mjs`). Les médias restent dédupliqués dans `excelMediaRegistry`.
2. **Page de choix de navigation** avant l'import (Studio web et desktop) ; `--navigation=auto|manual` en CLI :
   - *Automatique* : barre latérale BERKIOS sur chaque feuille. Le contenu généré démarre sous les dessins d'en-tête.
   - *Manuelle* (recommandée pour un classeur qui a déjà ses boutons) : aucune barre, aucun contenu injecté ; la feuille garde sa mise en page.
3. **Mode manuel fidèle** : tableau à sa plage réelle (éditable), cellules à leur position avec police/couleur/fond/alignement, bandeaux de lignes et de colonnes, cellules vides colorées (styles lus dans `xl/styles.xml` + thème, car SheetJS ne les fournit pas).
4. **Navigation par les boutons du classeur** : la macro d'un bouton (image ou groupe) est résolue statiquement (`Sheets("X").Select`, `Form.Show`, appels imbriqués, ou nom de procédure ≈ nom de feuille). Une macro protégée par mot de passe n'est jamais câblée ; rien n'est exécuté. Résultat enregistré dans `excelDrawing.macroBinding`.
5. **Correctifs** : le parseur de projet du Studio supprimait `excelDrawing`, `excelMediaRegistry` (images perdues à l'ouverture) ; `extractProcedureBodies` n'était pas exporté (convertisseur non chargeable).

## Résultat sur FACTURE_AUTOMATISEE.xlsm (mode manuel)
5 interfaces ; 23 médias ; 24 boutons/groupes placés ; 9 reliés à une interface par leur macro ; 15 macros conservées sans action (tri, filtre, validation, impression… à traduire et valider). Bouton « VENTE » (`demandermotdepasse`) volontairement non câblé.

## Limites assumées
- Formes : le texte des zones de texte n'a pas encore sa police/couleur d'origine (ex. « MA BOUTIKA »).
- Bordures de cellules, formats conditionnels, graphiques, validations de données : non reproduits visuellement.
- Mode manuel : pas de formulaire de saisie injecté ; la saisie se fait dans le tableau éditable. Les calculs VBA (numérotation, validation de facture…) restent à valider.
- Largeur de colonne : conversion pour la police Calibri 11 (7 px par caractère) ; une autre police par défaut peut décaler de quelques pixels.
- Validé avec un lecteur de cellules de substitution : le flux complet avec SheetJS/cfb reste à rejouer après `npm install`.

## Tests
`excel_engine` : 365 tests, 357 réussis (+9 : géométrie, ancrages, macros, styles, modes de navigation). Les 8 échecs restants sont ceux de la v0.7.243 (paquets `cfb`/`xlsx` absents, COUNTIF, VLOOKUP). Studio : 958 tests, 5 échecs préexistants identiques à la v0.7.243 ; nouveau test de persistance des dessins. `tsc` : aucune erreur nouvelle.
