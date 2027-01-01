# Clients & commandes — AutoBackend + BERKIOS SQL

Application **client-serveur** dont la base de données est celle que vous dessinez dans **BERKIOS SQL**
et qui est hébergée par **AutoBackend** (PostgreSQL sur les serveurs BERKIOS).

| Fichier | Rôle |
|---|---|
| `clients-commandes.berkios.json` | Le client : interface + scripts EasyAPI (architecture « client-serveur ») |
| `schema-berkios-sql.json` | Le schéma tel que dessiné dans BERKIOS SQL (tables `clients`, `commandes`, relation `commandes.client_id → clients.id`) et sa conversion en modèles AutoBackend |

## Mise en route

1. Ouvrez `clients-commandes.berkios.json` dans le Studio et connectez-vous à votre compte BERKIOS.
2. **Déploiements → Hébergement → Serveur AutoBackend** : créez le serveur (PostgreSQL) et choisissez un forfait.
3. Ouvrez **BERKIOS SQL**, moteur **« AutoBackend (serveur BERKIOS) »**. Le projet contient déjà le schéma : cliquez sur *Synchroniser* — les tables sont créées dans la base `ab_<id>` du serveur. Vous pouvez aussi redessiner les tables vous-même.
4. Dans l'onglet *Utilisateurs* du serveur AutoBackend, créez un utilisateur (e-mail + mot de passe).
5. Lancez l'aperçu, saisissez l'adresse `https://server.berkios.online/ab/<id>`, l'e-mail et le mot de passe, puis **Se connecter** : le jeton est rangé dans le champ « Jeton » et envoyé à chaque appel.

## Ce que montre l'exemple

- `POST /v1/_auth/login` → jeton `bka.…` (extrait avec `extraire "$r" "data.token"`).
- `GET/POST /v1/clients`, `GET/POST /v1/commandes`, `DELETE /v1/clients/<identifiant>`.
- Les règles dessinées dans BERKIOS SQL sont appliquées par le serveur : e-mail **unique** (HTTP 409 au doublon), champs **obligatoires** (HTTP 422), **suppression en cascade** des commandes d'un client.
- `N° du client` est la colonne `id` (numéro automatique) ; l'identifiant de suppression est l'`id` technique renvoyé par le serveur (champ `data.id`).

La même base sert donc l'atelier BERKIOS SQL (lecture/écriture des lignes depuis le Studio) et l'application finale.

Régénérer : `node --experimental-strip-types scripts/build-autobackend-example.mjs`. Test : `studio/tests/example-autobackend-clients-commandes.test.ts` (un PostgreSQL de test est nécessaire, sinon la partie réseau est ignorée).
