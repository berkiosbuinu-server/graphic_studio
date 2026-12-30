# BERKIOS GRAPHIC v0.7.294 — Application client-serveur, moteur d'API REST et bibliothèque EasyAPI

## Accueil du Studio
- Nouvelle carte **Application client-serveur** (4ᵉ carte, à côté d'Excel, Autonome et BERKIOS CODE) : crée un projet autonome marqué `architecture: "client-serveur"` (champ optionnel de `BerkiosProject`, conservé à l'ouverture et à l'enregistrement). Fenêtre de création dédiée (nom par défaut, plateformes du client) et message de guidage.
- La grille d'accueil passe à 240 px minimum par carte pour tenir 4 cartes sur une ligne.

## Moteur d'API REST (BERKIOS CODE)
- Nouveau module pur `studio/src/model/rest-api-engine.ts` : routeur REST, ressources CRUD validées (6 types, obligatoire, unique), liste paginée/triée/filtrée, routes personnalisées avec modèles `{param}` `{query.x}` `{body.x}`, clés d'API à rôles (X-API-Key ou Bearer, comparaison à temps constant, échec fermé), CORS à origines exactes, limite de débit, OpenAPI 3.1, définition exportable/importable (sans secrets).
- **18 commandes** de la catégorie « API REST » (`api-creer`, `api-ressource`, `api-route`, `api-donnees`, `api-securiser`, `api-cle`, `api-cors`, `api-limite`, `api-appeler`, `api-statut`, `api-entete`, `api-routes`, `api-openapi`, `api-exporter-serveur`, `api-exporter-spec`, `api-importer-spec`, `api-compter`, `api-vider`), chacune avec son alias anglais. Catalogue : **520 commandes** (502 + 18).
- `api-exporter-serveur` génère un **serveur Node.js autonome** (`node:http` seulement, Node 18+) qui embarque le même routeur que l'aperçu : mêmes règles, mêmes réponses. Données en JSON sur disque (écriture atomique), clés lues dans `EASYAPI_KEYS`, refus de démarrer sans clé si l'API est protégée, délais d'attente et limite de corps.

## Bibliothèque EasyAPI
- Nouveau `libraries-repo/libraries/easyapi.bkl` (26 commandes en 4 langues, permission `fichiers`) et `libraries-repo/docs/easyapi.md`. `easy-api "Boutique" "produits" "nom:texte*"` crée une API complète en une ligne ; `save-server` et `save-openapi` téléchargent le serveur et la description OpenAPI.

## Vérifications
- `studio/tests/rest-api-engine.test.ts` (23 tests, dont un vrai serveur exporté lancé et interrogé en HTTP, redémarrage avec persistance, échecs de démarrage) et `studio/tests/library-easyapi.test.ts` (8 tests). Tests du catalogue et leçon `formation/08` régénérés (520 commandes).

## Limites
- Les 18 commandes `api-*` ne sont pas portées en Dart (Flutter) ; le Studio ne peut pas ouvrir de port : tester avec `api-appeler`, déployer le serveur exporté.
- Stockage linéaire en JSON : adapté aux petits volumes (voir `libraries-repo/docs/easyapi.md`).
