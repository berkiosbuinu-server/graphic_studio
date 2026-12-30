# BERKIOS GRAPHIC v0.7.176 — commandes données, médias, SQL et stockage

## Implémenté
- Fonctions de tableau : création, ajout de ligne/colonne, tri, filtrage, agrégation/group by et pivot.
- CRUD SQL avec identifiants validés et valeurs paramétrées ; suppression SQL sans condition refusée.
- Requête paramétrée séparant SQL et valeurs.
- Transactions avec rollback en cas d'erreur, selon les capacités de l'adaptateur SQL.
- `stocker`, `charger`, `oublier` avec adaptateur de stockage explicite ; refus clair si aucun stockage n'est configuré.
- Commandes médias routées vers un adaptateur explicite fourni par l'hôte ; refus clair si API de caméra/fichier/audio indisponible.
- Enregistrement des 24 commandes dans le registre système multilingue du Bridge et dispatch depuis `executeSystemCommand`.

## Adaptateurs requis
Le moteur ne choisit pas silencieusement une base ou des permissions. L'appelant fournit `options.db` (contrat `prepare`, `exec` et éventuellement `transaction`), `options.storage` (`get/set/delete`) et `options.media` (`loadImage`, `resizeImage`, `compressImage`, `takePhoto`, `chooseFile`, `playAudio`, `recordAudio`). Les permissions effectives doivent être accordées par l'hôte avant l'exécution.

## Exemples d'arguments
- `tableau-filtrer`: `[rows, "prix", "superieur", 100]`
- `tableau-agreger`: `[rows, "categorie", { total: { column: "montant", operation: "sum" }, nombre: { operation: "count" } }]`
- `sql-inserer`: `["clients", { nom: "Amina", ville: "Kinshasa" }]`
- `sql-lire`: `["clients", { ville: "Kinshasa" }]`
- `sql-requete-parametree`: `["SELECT * FROM clients WHERE ville = ?", ["Kinshasa"]]`
- `sql-transaction`: `[[{ sql: "INSERT INTO journal(message) VALUES (?)", params: ["créé"] }]]`
- `stocker`: `["brouillon", "Note"]`; `charger`: `["brouillon"]`; `oublier`: `["brouillon"]`

## Vérifications
Tests ajoutés dans `bridge/tests/data-media-sql-commands.test.mjs` : tableaux, agrégations, pivot, stockage, paramètres SQL, protection des identifiants, suppression conditionnelle, rollback, adaptateur média et catalogue.
