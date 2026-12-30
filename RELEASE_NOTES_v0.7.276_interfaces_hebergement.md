# BERKIOS GRAPHIC v0.7.276 — Studio : interfaces d'hébergement

Le Studio sait maintenant piloter l'hébergeur `berkios_server` et guide la chaîne Excel Cloud. Avant cette version, l'hébergeur n'avait aucune interface (voir `client-serveur/README.md`, « Ce qui n'existe PAS encore »).

## Ajouts

**Page « Hébergement »** (plein écran, clair/sombre, responsive, navigable au clavier) — ouverte depuis le ruban **Déploiements → Hébergement** ou par `#/hebergement`.

| Onglet | Rôle |
|---|---|
| **Serveur** | Adresse + jeton d'administration. Test de `/health` puis du jeton. HTTPS obligatoire sauf `localhost`. Le jeton reste en mémoire ; `sessionStorage` uniquement si l'utilisateur le demande ; jamais dans `localStorage`. |
| **Applications** | Cartes : état (conteneur + santé), adresse HTTPS copiable, **Démarrer / Arrêter / Redémarrer**, **Journaux** (tiroir), **Mettre à jour le schéma**, **Supprimer** (saisie de l'identifiant obligatoire ; données conservées par défaut, case « supprimer aussi les données »). |
| **Déployer** | Nom, identifiant validé comme côté serveur, origines CORS. Liste « Avant de publier » (modèles exposés, avertissements, poids, blocages). Si l'identifiant existe déjà, le bouton devient « Mettre à jour le schéma ». Les **clés d'API** (affichées une seule fois par le serveur) sont copiables et téléchargeables ; la carte reste tant que l'utilisateur n'a pas confirmé les avoir conservées. |
| **Excel Cloud** | Résumé du classeur converti (feuilles, tableaux, formules) et les **cinq étapes** de la phase 3 (analyse, plan, provisionnement, simulation, importation) avec commandes prêtes à copier, noms de fichiers protégés. |

**Nouveaux fichiers** : `studio/src/hosting.ts` (logique, sans DOM), `hosting-page.ts`, `hosting.css`, `studio/tests/hosting.test.ts` (15 tests). Icônes ajoutées à `ui-kit.ts`. Branchement dans `main.ts` (ruban, `initHostingPage`, ouverture par hash une fois le compte connecté).

**Plan de contrôle** (`client-serveur/berkios-server/control-api.mjs`) : CORS **opt-in** pour permettre au Studio web de l'appeler. Variable `BERKIOS_SERVER_CORS_ORIGINS` (origines exactes séparées par des virgules ; ni joker, ni chemin, ni schéma autre que http/https). Sans configuration : comportement inchangé, aucune origine autorisée. Le Studio desktop n'en a pas besoin.

## Ce qui quitte le poste de l'utilisateur
Uniquement `name`, `dataModels`, `dataRelations`. Jamais les composants, médias, code ni données Excel (testé).

## Vérifications
- Studio : 15 nouveaux tests ; la suite complète passe de 961/974 à **976/989**. Les 13 échecs sont **identiques avant et après** (vérifié sur l'archive d'origine) et ne touchent pas l'hébergement.
- `client-serveur` : 16/16 (1 nouveau test CORS : défaut fermé, origine exacte autorisée, origine inconnue refusée, pré-vérification OPTIONS).
- `tsc --noEmit` (strict, `noUnusedLocals`) : aucune erreur dans le code ajouté.
- **Essai de bout en bout dans un vrai Chromium** : la page réelle contre le vrai plan de contrôle HTTP (`createControlServer` + `Orchestrator` réels, Docker simulé) : mauvais jeton, HTTP distant refusé, connexion, déploiement, clés, démarrage/arrêt, journaux, mise à jour de schéma, suppression confirmée, requêtes CORS réelles ; aucun débordement horizontal à 390 px.

## Limites (à connaître)
- **Docker et VPS réels non testés** (comme avant : Docker est simulé). Premier essai à faire sur une machine de test.
- **Excel Cloud : le Studio ne s'exécute pas lui-même**. L'analyse, le plan et l'importation tournent via le CLI `excel_engine` et le serveur ; le Studio ne se connecte jamais à PostgreSQL. Il guide, vérifie les noms et fournit les commandes. Aucune route HTTP d'import n'existe encore côté serveur.
- **Pas de comptes ni de quotas d'hébergement** : un seul jeton d'administration (inchangé). Le Studio n'applique aucune restriction par offre Free/Pro/Premium ; à décider.
- Pas de source de données « ApiBerkios » branchée sur l'application déployée (étape suivante : utiliser l'URL et la clé écriture comme fournisseur distant de l'ORM).
- Les numéros de version des `package.json` et de `VERSION.txt` ne sont pas modifiés.
