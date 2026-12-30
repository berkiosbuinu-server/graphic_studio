# BERKIOS GRAPHIC v0.7.12 — Sources de données et modèles métier

## Modifications
- Déplacement de l’éditeur « Modèles de données » hors de l’inspecteur Projet vers l’espace « Sources de données ».
- Ajout d’un bouton « Nouveau modèle » directement dans le ruban Sources de données.
- Conservation des actions existantes : créer/supprimer un modèle, ajouter/supprimer un champ, choisir mémoire ou SQLite, ajouter des données d’exemple et valider les noms.
- Rafraîchissement de la liste des modèles à chaque ouverture de l’espace Sources de données.
- Clarification des rôles : modèle métier, stockage local et API/serveur sont des concepts distincts.
- Ajout d’un test vérifiant l’emplacement du gestionnaire de modèles.

## Vérifications
- `npm test` : 116 tests réussis.
- `node --experimental-strip-types --check src/main.ts` : syntaxe vérifiée.
- `npm run typecheck` n’a pas pu être validé dans l’environnement de préparation : les dépendances installées sont incomplètes (types `estree` manquants). Réinstaller les dépendances avec `npm ci` avant le build complet.

## Limites restantes
- Les modèles sont désormais gérés dans Sources de données, mais la liaison automatique des 25 composants de formulaire et les opérations CRUD génériques ne sont pas encore finalisées.
- Les connecteurs SQL/PostgreSQL affichés restent des configurations préparatoires et ne constituent pas encore des connexions actives.
