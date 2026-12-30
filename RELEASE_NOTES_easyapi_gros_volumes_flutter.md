# EasyAPI — gros volumes, Flutter et application client-serveur (sur v0.7.295, sans changement de version)

## Nouveautés
- **Gros volumes** : moteur d'API indexé (id, unicité, filtres d'égalité, tri en cache), pagination par curseur, import atomique en masse, limites relevées (1 000 000 d'enregistrements par ressource, pages de 1000, corps de 5 Mo).
- **Serveur Node exporté** : instantané + journal, reprise après arrêt brutal, `EASYAPI_MAX_RECORDS`, `EASYAPI_JOURNAL_MB`.
- **`api-serveur`** / `set-server` : `api-appeler` parle à un vrai serveur ; sans argument, retour à l'API d'essai.
- **Flutter** : 19 commandes `api-*` dans l'interpréteur Dart, moteur Dart pur, hôte HTTP, gabarit du serveur exportable.
- **Exemple** `examples/application/api/client-serveur/` (le dossier `examples/application/api/` garde l'exemple Requeto de la v0.7.295).
- **Fusionné** : le patch `pdfLab` fourni avec cette demande est inclus (3 fichiers fusionnés sans conflit réel : `libraries.ts`, `component-script.ts`, `main.ts`).

## Vérifications faites
- `studio/tests/rest-api-engine.test.ts` (31 tests dont 200 000 enregistrements, curseur, tri, compactage, import atomique, journal, SIGKILL réel sur le serveur exporté), `library-easyapi.test.ts` (9), `example-api-client-serveur.test.ts` (4, avec processus serveur réel), `bridge/tests/rest-api-dart.test.mjs` (5).
- Suite Studio complète et suite bridge comparées à la v0.7.295 d'origine : aucune nouvelle défaillance.

## Limites à connaître
- **Le code Dart n'a pas été compilé** (ni Dart ni Flutter dans l'environnement) : à valider par `dart analyze` / `flutter build` ; vérifié seulement par tests statiques et par le gabarit de serveur.
- Le moteur Dart est un simulateur local en mémoire (filtres d'égalité sans index) ; les gros volumes se traitent sur le serveur Node.
- Mémoire ≈ 1 Ko par enregistrement ; instantané relu par `JSON.parse` ; recherche `?q=` linéaire ; un seul processus.
- Les commandes `pdf` du patch pdfLab ne sont pas raccordées à Flutter (limite annoncée par le patch).
- L'aperçu visuel de l'exemple client-serveur n'a pas été vérifié dans un navigateur.
