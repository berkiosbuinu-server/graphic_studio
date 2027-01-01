# Application client-serveur — Tâches (EasyAPI)

Une application **client-serveur** complète : un **client** BERKIOS (`taches-client-serveur.berkios.json`, bibliothèque `easyapi` embarquée) et son **serveur** Node.js autonome (`serveur.mjs`, exporté par le moteur d'API). `openapi.json` décrit l'API (Swagger UI, Postman, générateurs de clients). L'exemple `requeto-client-api.berkios.json`, dans le dossier parent, est un autre client (HTTP GET vers une API publique).

## Deux façons de l'essayer
1. **Sans serveur (dans le Studio)** : ouvrir le projet, passer en aperçu. Le client définit la même API en BERKIOS CODE (`nouvelle-api`, `ressource`, `donnees-api`, `securiser-api`, `creer-cle`) et l'appelle **sans réseau** ; le champ « Clé d'API » est rempli automatiquement. Ajouter, importer 5 exemples, lister par pages de 5, marquer faite, supprimer.
2. **Avec le vrai serveur** :
   ```
   EASYAPI_KEYS="app:write:UnSecretLongEtAleatoire1234" PORT=3000 node examples/application/api/client-serveur/serveur.mjs
   ```
   Dans l'aperçu : « Serveur » = `http://127.0.0.1:3000`, « Clé d'API » = le secret ci-dessus, puis **Se connecter**. Les mêmes boutons envoient alors de vraies requêtes HTTP (`serveur-api` + `appeler-api`). Un secret faux donne `HTTP 401`. Vider « Serveur » puis « Se connecter » revient à l'essai local.

Node.js 18+ requis ; le serveur ne dépend de rien. Les données sont écrites dans `donnees.json` et son journal (`DATA_FILE` pour changer l'emplacement).

## Ce que montre l'exemple
- **Définition de l'API** (ressource `taches` : titre obligatoire, projet, fait, échéance) identique côté client (essai) et serveur exporté.
- **Clé d'API** à rôle `ecriture`, secret jamais écrit dans le projet ni dans `serveur.mjs` (variable `EASYAPI_KEYS`).
- **Import en masse** atomique (`POST /api/taches/bulk`), **pagination par curseur** (`?limit=5&after=N` ; recopier `next_after` dans « Après le n° »), recherche `?q=`.
- **Codes HTTP** lus par `code-http` et affichés avec la réponse mise en forme (`formater-json`).

## Limites
- Le serveur d'exemple autorise toutes les origines (`allow-origin "*"`) pour que l'aperçu du Studio puisse l'appeler : restreignez-le (`allow-origin "https://monsite.com"`) avant toute mise en ligne, et placez-le derrière HTTPS.
- Les textes saisis ne sont pas échappés dans le JSON construit par le script : un guillemet dans un titre donne une erreur `400` (le serveur refuse le JSON invalide).
- Pas de comptes utilisateurs : l'accès se règle par clé d'API. Voir `libraries-repo/docs/easyapi.md`.

## Vérification
`studio/tests/example-api-client-serveur.test.ts` analyse chaque script, joue une session d'essai dans le Studio et une session réelle contre ce `serveur.mjs` (processus lancé, clé exigée, 401 sans la bonne clé). L'affichage dans l'aperçu n'a pas été vérifié visuellement.

## Régénérer
```
node scripts/build-api-client-serveur-example.mjs
```
