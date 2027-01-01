# client-serveur — applications BERKIOS client/serveur

Objectif : comme WinDev/WebDev (HFSQL Client/Serveur), le développeur crée son application dans le Studio et BERKIOS **héberge son backend** : API, base, authentification, isolation.

```
 Studio / application cliente                     VPS (berkios_server)
 ┌──────────────────────────┐   HTTPS + clé API   ┌────────────────────────────────────────────┐
 │ ORM  connect(provider)   │ ──────────────────▶ │ Caddy (proxy HTTPS, 1 sous-domaine / appli)│
 │  ├ LocalProvider  (SQLite)│                     │   ├─▶ [réseau privé A] conteneur appli A   │
 │  └ RemoteProvider ───────┼─────────────────────│   └─▶ [réseau privé B] conteneur appli B   │
 └──────────────────────────┘                     │ berkios_server (plan de contrôle, hôte)    │
                                                  └────────────────────────────────────────────┘
```

## Les trois briques

| Dossier | Rôle | État |
|---|---|---|
| `orm/` | Une seule API de données (`list/get/create/update/delete`, filtres, tri, pagination) avec deux fournisseurs interchangeables : **local** (SQLite, `data-core`) et **distant** (ApiBerkios). Mêmes résultats, mêmes codes d'erreur. | ✅ fonctionnel, testé |
| `api-berkios/` | **Génère** le backend d'un projet : manifeste, OpenAPI 3.1, SQL SQLite et PostgreSQL ; **runtime REST** générique (clés API à rôles read/write/admin, limites de débit, CORS strict, migrations au démarrage) ; CLI. | ✅ fonctionnel, testé |
| `berkios-server/` | **Hébergeur** : crée/déploie/met à jour/arrête/supprime les applications, 1 conteneur Docker durci + 1 réseau privé + 1 volume chacune, route HTTPS automatique ; API d'administration. | ✅ logique testée avec Docker simulé · ⚠️ **non exécuté sur un vrai VPS/Docker** |

La couche de données (`../data-core`) est la même que celle du desktop : une application passe de « locale » à « client/serveur » **sans changer ses modèles** ni sa logique.

## Isolation (un client ne peut pas atteindre un autre)

Conteneur en lecture seule, `--cap-drop ALL`, `no-new-privileges`, utilisateur non-root, limites mémoire/CPU/processus, **réseau Docker `--internal` dédié** (aucun accès Internet ni aux autres applications), volume de données dédié, aucun port publié (seul le proxy est joint), jamais de `--privileged`, jamais de socket Docker dans un conteneur. Aucune commande n'est passée à un shell ; les identifiants sont validés (`^[a-z][a-z0-9-]{2,39}$`).

## Utiliser (développement)

```bash
npm --prefix data-core test          # 19 tests
npm --prefix client-serveur test     # 15 tests (API, ORM, hébergeur)

# Générer le backend d'un projet
node client-serveur/api-berkios/cli.mjs generate examples/visuel/1.3/gestion-stock.berkios --out ./backend-stock
node client-serveur/api-berkios/cli.mjs new-key admin
```

```js
import { generateApi } from "./api-berkios/generate.mjs";
import { connect, createRemoteProvider } from "./orm/index.mjs";
const { manifest } = generateApi(projet);
const db = connect(createRemoteProvider({ baseUrl: "https://stock.apps.exemple.cd", apiKey }), manifest);
await db.model("Produit").create({ sku: "A1", nom: "Stylo", quantite: 10 });
```

## Déployer (VPS) — voir `berkios-server/`

1. `docker build -f client-serveur/berkios-server/Dockerfile.runtime -t berkios/api-runtime:latest .`
2. `docker compose -f client-serveur/berkios-server/compose.yaml up -d` (proxy HTTPS)
3. Copier `env.example` → `/etc/berkios-server.env`, installer `berkios-server.service` (le plan de contrôle tourne **sur l'hôte**, pas dans un conteneur).
4. `POST /admin/v1/apps` avec `{ id, name, project, corsOrigins }` → l'application est créée et déployée ; les clés d'API sont renvoyées **une seule fois**.

## Ce qui n'existe PAS encore (honnêtement)

- **Aucun test sur un vrai Docker/VPS** : le comportement des commandes `docker` est simulé. Premier essai réel à faire sur une machine de test.
- **Pas de comptes ni de facturation côté hébergement** : l'API d'administration n'a qu'un jeton unique. Étape suivante : relier aux comptes/abonnements du `backend/` (offres, quotas par application).
- **Interface « Hébergement » du Studio : faite (v0.7.276)** — connexion, applications, déploiement, clés, journaux, guide Excel Cloud (`studio/src/hosting-page.ts`). Pour piloter depuis le Studio web, déclarer son origine dans `BERKIOS_SERVER_CORS_ORIGINS`. **Reste à faire** : la source de données « ApiBerkios » (utiliser l'URL et la clé de l'application déployée comme fournisseur distant de l'ORM).
- **Pas d'authentification des utilisateurs finaux** de l'application hébergée (seulement des clés d'API) ; pas de logique serveur personnalisée (le backend est du CRUD généré + validations du modèle).
- **SQLite par application** (excellent pour l'isolation conteneur-par-appli, limité en forte concurrence). Le DDL PostgreSQL est généré mais **jamais exécuté** ici ; un adaptateur PostgreSQL du runtime reste à écrire.
- Pas de sauvegardes automatiques, pas de métriques, pas de mises à l'échelle horizontale.

## BERKIOS Excel Cloud Engine

The Excel collaborative-hosting path is developed separately from autonomous Excel-to-app conversion. Its phase-1 analyzer lives in `../excel_engine/src/cloud/` and produces a structural report before any PostgreSQL schema or synchronization endpoint is generated. See `../excel_engine/CLOUD_ENGINE_PHASE1.md`.


## Excel Cloud depuis le Studio (v0.7.279)

Le serveur analyse, planifie, simule et importe les classeurs Excel dans PostgreSQL ; le Studio (onglet Hébergement → Excel Cloud) ne fait que piloter.

Sur le VPS :
1. `cd excel_engine && npm install` (lecture des classeurs : paquet `xlsx`) ; `cd client-serveur && npm install` (client PostgreSQL `pg`).
2. Créer une base et un rôle PostgreSQL **dédiés** (droit de créer des schémas dans cette base, pas superutilisateur).
3. Dans `/etc/berkios-server.env` : `BERKIOS_EXCELCLOUD_DATABASE_URL=postgres://rôle:motdepasse@127.0.0.1:5432/base` (+ `BERKIOS_EXCELCLOUD_MAX_UPLOAD_MB`, 50 par défaut). Sans cette URL : analyse, plan et simulation seulement.
4. Redémarrer `berkios-server`. Le Studio affiche en haut de l'onglet ce qui manque (lecture des classeurs, PostgreSQL).

Routes (toutes protégées par le jeton d'administration) : `GET capabilities` · `PUT workbooks?name=` (binaire, 50 Mo) · `GET/POST imports` · `GET/PUT/DELETE imports/:id` · `POST imports/:id/dry-run` · `POST imports/:id/start` (`{confirm:true}`, exige une simulation à jour) · `GET imports/:id/report?kind=dry-run|final[&format=md]`.

### Champs sensibles (v0.7.284)
Par défaut, les lignes contenant une valeur de champ sensible (mot de passe, jeton…) sont rejetées. Pour chaque champ, le plan peut choisir `sensitiveMode` : `hash` (scrypt, seule l'empreinte est stockée) ou `discard` (valeur non importée). Après une importation terminée qui protège des champs, le classeur en clair est supprimé du serveur. `POST /admin/v1/excel-cloud/imports/:id/verify-secret` (`table`, `field`, `key`, `secret`, `by` optionnel) répond `{ valid }`, avec verrou après 5 échecs par enregistrement. Voir `RELEASE_NOTES_v0.7.284_excel_cloud_hachage.md`.

## BERKIOS Excel Sync Server — Phase 2.1 (v0.7.282)

Le service de synchronisation multi-utilisateur est indépendant de `berkios-server` (qui héberge les applications) et de l'importateur Excel Cloud. Il se trouve dans `client-serveur/excel-sync-server/`.

Il fournit le socle Express/PostgreSQL, les contrôles de santé, le schéma multi-entreprise et un moteur de migrations transactionnelles. Voir `client-serveur/excel-sync-server/README.md` pour l'installation Windows/PowerShell. Les routes d'authentification et de synchronisation ne sont pas encore activées à cette étape.
