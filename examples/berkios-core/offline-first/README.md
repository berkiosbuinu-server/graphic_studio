# Exemple : application client offline-first

Cinq modules de code et un `CetteApplication.bk`, écrits en Core. Ils sont **un exemple à copier et adapter**, pas des composants intégrés au Studio.

| Module | Rôle |
|---|---|
| `gestionnaire_chemins` | dossiers de l'application : AppData (desktop) ou documents (mobile), base SQLite, cache, exports |
| `connection_manager` | états `en-ligne` / `serveur-injoignable` / `hors-ligne`, événement `reseau:change`, latence |
| `abonnement_manager` | bail de licence signé (24 h), période de grâce, passage à `gratuit`, renouvellement au retour du réseau |
| `sync_manager` | file d'attente SQLite, envoi quand réseau + abonnement le permettent, reprise, conflits par version de ligne (`sync:conflit`) |
| `rapports` | prépare les données et le chemin ; le rendu (PDF via pdfLab, CSV) est fait par la plateforme (`rapports-rendu.mjs`). Excel : à brancher sur `excel_engine` |

Lancer : `node examples/application/offline-first/demo.mjs` · Tests : `cd compiler && npm test` (`offline-first-example.test.mjs`).

Fichiers de plateforme (pas du code d'application) : `simulated-platform.mjs` remplace le Bridge (réseau, SQLite, disque) avec les mêmes formes de réponse (`{ value }`, `{ rows }`…). La clé de licence de la démo est un secret partagé : en production, utiliser une clé **publique** (RSA/ECDSA).
