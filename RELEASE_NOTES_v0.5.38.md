# BERKIOS GRAPHIC v0.5.38

## Tableaux liés aux données

- Les composants `table` peuvent afficher les lignes JSON déposées par `data-read`.
- Les colonnes sont déduites des clés du premier enregistrement, sauf l’identifiant interne `id`.
- Les tableaux liés à un `modelId` SQLite proposent Modifier et Supprimer par ligne.
- La modification conserve le type simple des valeurs numériques et booléennes lorsque c’est possible ; la suppression demande confirmation.
- Les actions CRUD peuvent rafraîchir le tableau si `targetWidgetId` pointe vers un composant `table`.

## Validation

Les tests Node du Bridge vérifient le code généré. La compilation Flutter doit être lancée dans un environnement disposant du SDK Flutter et des toolchains des plateformes ciblées.
