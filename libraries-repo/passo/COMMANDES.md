# Commandes Passo Native (Bridge)

Passo est une bibliothèque **native** : ses commandes sont exécutées par le Bridge (`bridge/system-commands-extra.mjs`) et déclarées dans `compiler/src/system-command-registry.json`. Elles ne sont **pas** des macros `.bkl` et n'apparaissent donc pas dans le catalogue *Code → Bibliothèques*. Le catalogue lisible par machine est `passo.manifest.json`, vérifié par un test contre le registre.

Toutes demandent la permission `security.password`, à accorder explicitement dans le consentement Bridge. Ne jamais écrire mots de passe, empreintes ou jetons dans des journaux.

## Hachage

| Commande | Arguments | Résultat |
|---|---|---|
| `mot-de-passe-hacher` | mot de passe | empreinte `$passo$pbkdf2-sha256$…` |
| `mot-de-passe-hacher-pbkdf2` | mot de passe | idem (forme explicite) |
| `mot-de-passe-verifier` | mot de passe, empreinte | booléen (erreur si l'empreinte est invalide) |
| `mot-de-passe-verifier-sans-erreur` | mot de passe, empreinte | booléen (faux si l'empreinte est invalide) |
| `empreinte-mot-de-passe-valider` | empreinte | booléen |
| `empreinte-mot-de-passe-inspecter` | empreinte | algorithme et paramètres |
| `mot-de-passe-mise-a-jour-requise` | empreinte | vrai si le coût est inférieur à 600 000 itérations |
| `passo-algorithmes` | — | `['pbkdf2-hmac-sha256']` |
| `passo-version` | — | version de Passo |

## Comptes et sessions (SQLite, `.berkios/passo-auth.sqlite` par workspace)

| Commande | Arguments | Résultat |
|---|---|---|
| `passo-utilisateur-enregistrer` | identifiant, mot de passe (≥ 12 car.) | `{ cree, utilisateur }` |
| `passo-authentifier` | identifiant, mot de passe | `{ ok, token, expiresAt, utilisateur }` ou `{ ok:false, message }` |
| `passo-session-verifier` | jeton | `{ id, utilisateur, expiresAt }` ou `null` |
| `passo-session-revoquer` | jeton | booléen |
| `passo-mot-de-passe-changer` | identifiant, ancien mot de passe, nouveau mot de passe (≥ 12 car.) | `{ ok }` ; révoque toutes les sessions de l'utilisateur ; l'ancien mot de passe est soumis à la limitation de tentatives |
| `passo-sessions-purger` | — | nombre de sessions expirées/révoquées supprimées |

Limitation : 5 échecs par fenêtre de 15 min et par couple identifiant/IP, puis blocage 15 min. Sessions de 8 h, jeton opaque de 256 bits ; seule son empreinte SHA-256 est stockée.

## API JavaScript uniquement (non exposée en commandes Bridge)

`PassoAuthStore` : `inscrire` / `connecter` (e-mail), `revoquerSessionsUtilisateur`. (`changerMotDePasse` et `purgerSessions` sont aussi des commandes Bridge.) Les empreintes plus faibles que le coût par défaut sont mises à niveau automatiquement à la connexion réussie.

## Exemple

```js
const empreinte = (await executeSystemCommand('mot-de-passe-hacher', ['secret-utilisateur'], { root })).value;
const valide = (await executeSystemCommand('mot-de-passe-verifier', ['secret-utilisateur', empreinte], { root })).value;
```

## Comptes locaux sur mobile (Flutter)

Les commandes `passo-*`, `session-*` et `limiter-tentatives` sont disponibles sur Windows, Android et iOS dans l'application exportée
(`runtime_flutter/lib/passo_local_runtime.dart`). Les empreintes sont au même format `$passo$pbkdf2-sha256$…` que celles du Bridge :
elles sont interchangeables. Les comptes et sessions Passo sont stockés dans la base SQLite de l'application (tables `users`, `sessions`,
`auth_attempts`, identiques à celles du Bridge) ; les sessions `session-creer` et le limiteur `limiter-tentatives` restent en mémoire.

Réglages (clé `localAccounts` du projet, toutes facultatives) :

| Clé | Défaut | Plage |
|---|---|---|
| `maxAttempts` | 5 | 1 – 100 essais avant verrouillage |
| `windowSeconds` | 900 | 10 – 86400 s (fenêtre de comptage) |
| `lockSeconds` | 900 | 5 – 604800 s (durée du verrouillage) |
| `sessionSeconds` | 28800 | 60 – 2592000 s (durée d'une session) |
| `iterations` | 600000 | 100000 – 5000000 (coût PBKDF2) |

Le hachage tourne dans un Isolate pour ne pas figer l'interface ; sur un téléphone d'entrée de gamme, 600000 itérations
peuvent prendre quelques secondes : abaissez `iterations` (minimum 100000) si besoin. Le mot de passe fait au moins 12 caractères.
