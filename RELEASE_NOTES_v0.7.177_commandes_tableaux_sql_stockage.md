# BERKIOS GRAPHIC v0.7.177 — commandes données, SQL et stockage hôte

## Intégration Bridge
- Ajout des 23 commandes tableaux, médias, SQL et stockage au registre déclaratif du Bridge avec libellés FR/EN/ES/SW, signatures, plateformes et permissions.
- Endpoint `/api/system/execute` : le stockage utilise désormais un fichier JSON atomiquement remplacé dans `system-workspace/berkios-data/storage.json`.
- Les commandes SQL utilisent une base SQLite persistante `system-workspace/berkios-data/application.sqlite` via `node:sqlite` (Node récent requis), fermée après chaque requête.
- Contrôles de permissions distincts pour lecture/écriture/suppression SQL, transaction, stockage et médias.
- Les commandes de tableau restent des transformations en mémoire; les valeurs SQL utilisent des paramètres et les identifiants sont validés.

## Limites explicites
- Caméra, sélecteur de fichiers, lecture audio et microphone restent délégués à l’adaptateur du moteur/hôte. Le Bridge répond `media_unavailable` si l’hôte n’a pas fourni la capacité; aucun accès matériel n’est simulé comme réel.
- Cette livraison raccorde les commandes au registre et à l’exécution Bridge. Elle ne prétend pas que le compilateur Flutter/Web natif traduit déjà toutes ces commandes en APIs natives sur chaque plateforme.
- `node:sqlite` est expérimental dans certaines versions de Node. Pour les installations où `node:sqlite` n’est pas disponible, les commandes SQL échouent explicitement avec `sql_unavailable`.

## Tests
- Tests unitaires tableaux/SQL/sécurité/dispatch.
- Tests SQLite réels : CRUD, requête paramétrée et rollback.
- Test de persistance du stockage après recréation de l’adaptateur.
- Vérification syntaxique du serveur et tests du registre/permissions.
