# BERKIOS GRAPHIC v0.7.247 — Fidélité des formulaires et champs Excel

## Correctifs
- Les cellules blanches verrouillées servant de champs de filtre dans le bandeau immédiatement au-dessus d'un tableau sont maintenant reconnues comme champs de saisie. Cela couvre les deux zones blanches de la feuille `VENTE` (G6 et I6) de `FACTURE AUTOMATISEE.xlsm` ; les valeurs restent liées aux cellules Excel.
- Les propriétés MSForms des zones de texte sont préservées lors de l'import `.frm`, notamment `PasswordChar`, `MaxLength`, `MultiLine`, `Enabled`, `Visible` et `Value`. Un champ dont `PasswordChar` est défini devient un champ BERKIOS de type mot de passe.
- Les tableaux importés éditables déclarent explicitement leur présentation `treeview`, la sélection par ligne et l'édition cellule par cellule, tout en conservant le composant `table` natif BERKIOS et ses liaisons de données. Aucun nouveau rendu parallèle non pris en charge n'est introduit.

## Fidélité du démarrage et des actions
- Le démarrage détecté dans `Workbook_Open`/`Auto_Open` continue de définir `mainInterfaceId` ; si la cible est un UserForm, l'interface modale devient l'interface principale. Les procédures VBA restent traduites via le pipeline BERKIOS CODE, avec diagnostics pour toute instruction non prise en charge.
- Les valeurs des feuilles, y compris la feuille de paramètres et ses données de connexion, restent dans `excelWorkbook.sheets`. Les macros ne sont jamais exécutées pendant l'import : les commandes converties sont attachées au runtime BERKIOS et restent soumises aux contrôles de traduction/validation.

## Tests
- `node --test tests/userform-parser.test.mjs tests/sheet-layout.test.mjs tests/navigation-mode.test.mjs` : 12 tests réussis.
- L'import complet du classeur réel n'a pas pu être rejoué ici, car les dépendances npm `xlsx` et `cfb` n'ont pas pu être installées dans l'environnement. Les correctifs sont couverts par tests unitaires ciblés.
