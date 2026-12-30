# BERKIOS SQL 0.4.1 — édition française

BERKIOS SQL est le langage de données partagé par les projets créés dans BERKIOS GRAPHIC STUDIO. Il compile vers PostgreSQL. La syntaxe destinée aux développeurs est entièrement en français. Les anciens mots-clés anglais restent temporairement acceptés pour assurer la compatibilité des scripts déjà écrits.

## 1. Définir un schéma

```sql
CREER "ecole_db" COMME BASEDEDONNEES;

CREER eleves COMME TABLE DANS ecole_db (
  id AUTOENTIER PRIMAIRE CLE,
  nom TEXTE NON NUL,
  age ENTIER,
  actif BOOLEEN DEFAUT VRAI
);

CREER inscriptions COMME TABLE DANS ecole_db (
  id AUTOENTIER PRIMAIRE CLE,
  eleve_id ENTIER NON NUL,
  CLE ETRANGERE (eleve_id) REFERENCE eleves (id) SUR SUPPRESSION CASCADE
);
```

Types : `ENTIER`, `GRANDENTIER`, `TEXTE`, `CHAINE(n)`, `BOOLEEN`, `DATE`, `HORODATAGE`, `DECIMAL`, `AUTOENTIER`.

Contraintes : `PRIMAIRE CLE`, `NON NUL`, `UNIQUE`, `DEFAUT`, `REFERENCE`, `CLE ETRANGERE`, `SUR SUPPRESSION CASCADE|RESTREINDRE`.

## 2. CRUD

```sql
-- Créer / insérer plusieurs lignes
INSERER DANS eleves DANS ecole_db (nom, age)
VALEURS ('Ada', 20), ('Grace', 35);

-- Lire
LIRE id, nom, age DE eleves DANS ecole_db
SI age >= 18 ET actif = VRAI
LIMITE 50 DECALAGE 0;

-- Modifier (condition SI obligatoire)
MODIFIER eleves DANS ecole_db
DEFINIR age = 21
SI id = 1;

-- Supprimer (condition SI obligatoire)
SUPPRIMER DE eleves DANS ecole_db SI id = 2;
```

`LIRE` accepte `*`, une liste de colonnes, les comparateurs `=`, `!=`, `<>`, `>`, `>=`, `<`, `<=`, `ET`, `OU`, `LIMITE` et `DECALAGE`. Les opérations `MODIFIER` et `SUPPRIMER` exigent une condition `SI` afin d'éviter une modification ou suppression accidentelle de toute la table.

Les valeurs textuelles sont échappées par le compilateur. Les noms d'objets sont validés puis cités comme identifiants PostgreSQL.

## 3. Transactions

```sql
DEBUT TRANSACTION;
INSERER DANS eleves DANS ecole_db (nom) VALEURS ('Ada');
MODIFIER eleves DANS ecole_db DEFINIR age = 20 SI nom = 'Ada';
VALIDER TRANSACTION;
```

Utiliser `ANNULER TRANSACTION` pour annuler. Toutes les instructions d'une transaction doivent viser la même base. Le moteur garde une seule connexion PostgreSQL pendant la transaction et annule automatiquement les opérations en cas d'erreur.

## 4. Rôles et permissions

```sql
CREER ROLE lecteur;
ACCORDER LIRE SUR TABLE eleves DANS ecole_db A lecteur;
RETIRER LIRE SUR TABLE eleves DANS ecole_db A lecteur;
SUPPRIMER ROLE lecteur;
```

Les rôles PostgreSQL sont globaux au serveur. La création/suppression de rôles se fait avec la base administrative configurée. L'utilisateur PostgreSQL de connexion doit disposer des privilèges nécessaires.

## 5. Migrations versionnées

Les migrations sont exécutées par l'API Node.js ou la CLI, pas depuis le navigateur. Le moteur conserve les identifiants et empreintes SHA-256 dans `berkios_schema_migrations`, verrouille l'application avec un verrou consultatif PostgreSQL et applique chaque migration dans une transaction.

```js
import { applyMigration } from "@berkios/sql";
await applyMigration({
  id: "0001_create_school",
  source: `
    CREER eleves COMME TABLE DANS ecole_db (
      id AUTOENTIER PRIMAIRE CLE,
      nom TEXTE NON NUL
    );
  `,
});
```

Une migration doit cibler une seule base avec `DANS`. La modification du contenu d'un identifiant de migration déjà appliqué est refusée. Les commandes de création/suppression de bases, de rôles, de permissions et les commandes de transaction explicites sont interdites dans un fichier de migration.

## 6. Génération des modèles applicatifs

```js
import { generateModels } from "@berkios/sql";
const models = generateModels(sourceBerkiosSql);
console.log(models.models);
console.log(models.typescript);
```

Le générateur produit une description JSON `berkios-models/v1` et des interfaces TypeScript. Dans le Studio, le bouton **Générer les modèles** exporte `berkios-models.json` et `berkios-models.ts`.

Ces fichiers sont des contrats de données de départ : leur liaison automatique à chaque composant visuel, aux formulaires et aux écrans CRUD sera intégrée dans la couche de liaison de données du Studio.

## 7. Atelier intégré au Studio

L'onglet **Base de données** ouvre l'éditeur BERKIOS SQL. Il propose :
- édition de scripts `.bsql`, import et export ;
- compilation locale vers SQL PostgreSQL ;
- insertion de modèles de commandes CRUD, relations et transactions ;
- enregistrement local ;
- génération des modèles JSON et TypeScript.

L'éditeur du navigateur ne se connecte pas directement à PostgreSQL et ne contient aucun mot de passe. L'exécution réelle se fait côté Node.js/backend avec des identifiants fournis par l'environnement serveur.

## 8. Installation et CLI

Node.js >= 22.18 et PostgreSQL accessible :

```bash
npm install
npm test
node src/cli.mjs script.bsql
node src/cli.mjs --migration 0001_create_school migration.bsql
node src/cli.mjs --models schema.bsql
```

Configuration PowerShell :

```powershell
$env:BERKIOS_SQL_HOST="127.0.0.1"
$env:BERKIOS_SQL_PORT="5432"
$env:BERKIOS_SQL_USER="postgres"
$env:BERKIOS_SQL_PASSWORD="mot_de_passe"
$env:BERKIOS_SQL_ADMIN_DATABASE="postgres"
```

## 9. Périmètre et limites 0.4

- Les jointures SQL (`JOIN`), agrégats, vues, procédures et triggers ne sont pas encore inclus.
- Les filtres CRUD de cette version utilisent une liste simple de conditions et n'implémentent pas encore les parenthèses logiques imbriquées.
- Le générateur de modèles produit des métadonnées et des types, mais ne synchronise pas encore automatiquement les widgets du Studio.
- Le service HTTP multi-tenant, les politiques d'accès au niveau des lignes, le chiffrement des secrets et l'interface d'administration des connexions restent des travaux backend à réaliser.
- `CREER ROLE` et `ACCORDER/RETIRER` dépendent des privilèges PostgreSQL accordés au compte serveur. Les mots de passe ne sont volontairement pas définis dans les scripts `.bsql`.


## Langue du langage

La syntaxe destinée aux développeurs est en français : `CREER`, `INSERER`, `LIRE`, `MODIFIER`, `SUPPRIMER`, `SI`, `ET`, `OU`, `DEFINIR`, `BOOLEEN`, `VRAI`, `FAUX`, `NUL`, `DEFAUT`, `PRIMAIRE CLE`, `CLE ETRANGERE`, `DEBUT`, `VALIDER` et `ANNULER`. Les anciens mots-clés anglais restent acceptés temporairement pour assurer la compatibilité des scripts existants. Ils ne sont plus utilisés dans les exemples et les nouveaux modèles.

BERKIOS SQL traduit automatiquement les commandes françaises en instructions PostgreSQL standard. Les mots-clés anglais visibles dans le SQL généré ou dans le code interne du moteur correspondent au langage cible PostgreSQL ou à l'implémentation ; ils ne sont pas demandés à l'utilisateur dans ses scripts `.bsql`.


## BERKIOS SQL 0.5 — Database Designer

Le Studio inclut un concepteur graphique pour créer des tables, éditer les colonnes,
relier les tables par glisser-déposer, gérer plusieurs projets locaux et définir un
profil de moteur PostgreSQL ou SQLite. Le concepteur peut générer le schéma BERKIOS SQL,
les opérations CRUD et un contrat JSON de liaison entre les colonnes et les composants
visuels.

Les projets du concepteur sont conservés localement dans le navigateur / Studio.
Les profils PostgreSQL et SQLite sont des paramètres de cible : l'exécution réelle,
la gestion des secrets, les droits multi-utilisateurs côté serveur et la synchronisation
entre appareils nécessitent un service backend sécurisé. Le rôle et l'utilisateur du
projet dans cette version sont des métadonnées d'organisation, pas un mécanisme
d'autorisation serveur.


## BERKIOS SQL 0.6 — Moteur de données

Le Bridge intègre désormais les routes authentifiées suivantes :

- `POST /api/donnees/schema` : crée les tables du projet à partir du modèle du concepteur.
- `POST /api/donnees/lire` : lit les enregistrements avec filtres et limite.
- `POST /api/donnees/creer` : ajoute un enregistrement.
- `POST /api/donnees/modifier` : modifie avec conditions obligatoires.
- `POST /api/donnees/supprimer` : supprime avec conditions obligatoires.

Le moteur utilise SQLite local (un fichier isolé par compte/projet) ou PostgreSQL configuré
dans l'environnement du Bridge. Les secrets de connexion restent côté serveur. Les valeurs
CRUD sont paramétrées et les noms de tables/colonnes sont validés. Le navigateur ne reçoit
aucun accès SQL libre.

Pour PostgreSQL, configurez `BERKIOS_DATA_PG_HOST`, `BERKIOS_DATA_PG_PORT`,
`BERKIOS_DATA_PG_USER`, `BERKIOS_DATA_PG_PASSWORD` et `BERKIOS_DATA_PG_DATABASE`
dans l'environnement du Bridge, ou fournissez `BERKIOS_DATA_PG_URL`.
Le pilote `pg` doit être installé dans le Bridge (`npm install` dans `bridge/`).

### Limites de synchronisation

La synchronisation crée les tables manquantes et ne supprime ni ne modifie automatiquement
les tables existantes. Les migrations de modification de schéma doivent être gérées
explicitement. Les comptes sont isolés par identifiant de compte lorsque le service de
compte retourne un identifiant stable ; sinon, l'espace de données est isolé par empreinte
de session. Les rôles affichés dans le concepteur restent des métadonnées locales : une
gestion d'autorisations métier par rôle doit être ajoutée au backend de compte avant de
les considérer comme des droits de sécurité.

Pour charger automatiquement la configuration locale, copiez `.env.example` en `.env`, remplacez les valeurs d'exemple, puis démarrez le Bridge avec `npm start` depuis le dossier `bridge/`. Ne publiez jamais ce fichier `.env`.
