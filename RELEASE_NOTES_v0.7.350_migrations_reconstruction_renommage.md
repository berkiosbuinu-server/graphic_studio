# v0.7.350 — Migrations : reconstruction de table et renommage de champ

- data-core `syncSchema` : ajout de CHECK / clés étrangères à une table existante par reconstruction (créer, copier, supprimer, renommer), annulée proprement si des lignes violent la contrainte ; colonnes orphelines conservées.
- Champ `renamedFrom` : la colonne renommée garde ses données. Le Concepteur de base le renseigne quand on renomme un champ.
- Application Flutter exportée : même migration (`_rebuildTable`), schéma embarqué enrichi (`parts`, `renamedFrom`, `parentColumn`).
- Tests : data-core 26, bridge `dart-typed-tables` (rejeu JS de la migration Dart).
- Limite : Dart non compilé ici ; `flutter analyze` + essai sur appareil recommandés.
