# AutoBackend ↔ BERKIOS SQL (patch sur v0.7.336)

- **Moteur « AutoBackend (serveur BERKIOS) »** dans l'atelier BERKIOS SQL : le schéma dessiné (tables, types, clés, unicité, défauts, relations) est converti en modèles du projet (`project.dataModels` / `dataRelations`), publié sur le serveur AutoBackend du projet (base PostgreSQL `ab_<id>`) et les lignes sont lues/écrites par les mêmes routes `/api/donnees/*` que le Bridge local (`studio/src/autobackend-sql.ts`).
- Une seule base pour l'atelier et pour l'application : l'app appelle `/ab/<id>/v1/<table>` avec un jeton utilisateur.
- **Exemple** `examples/application/autobackend/clients-commandes/` (client EasyAPI, schéma BERKIOS SQL, README) généré par `scripts/build-autobackend-example.mjs`.
- Tests : `studio/tests/autobackend-sql.test.ts`, `studio/tests/example-autobackend-clients-commandes.test.ts` (session réelle contre un AutoBackend en processus si un PostgreSQL de test est disponible).
- Serveur : nouvelles routes `/admin/v1/autobackends/:id/data/...` (paquet `autobackend-sql.tar.gz`, à installer sur le VPS).
