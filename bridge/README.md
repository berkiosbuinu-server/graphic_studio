# BERKIOS BRIDGE v0.7.310 — analyse, génération Flutter, Berkios Engine et compilation

BERKIOS BRIDGE est un orchestrateur local. Cette version vérifie les paquets `.berkios`, analyse leur schéma et génère un projet Flutter source. La compilation Windows est optionnelle et désactivée par défaut.

## Prérequis

- Node.js 22+
- Pour compiler une application Windows : Flutter stable et outils C++ de Visual Studio (charge de travail « Développement Desktop en C++ »).
- Aucun paquet npm externe.

## Démarrer le Bridge

PowerShell, depuis ce dossier :

```powershell
$env:BERKIOS_BRIDGE_TOKEN = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
$env:BERKIOS_ALLOWED_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
node server.mjs
```

Si `BERKIOS_BRIDGE_TOKEN` n'est pas défini, le Bridge génère un jeton aléatoire et affiche un lien Studio qui le transmet. Le plus simple reste `start.bat` à la racine.

Le serveur écoute seulement sur `127.0.0.1:3000`. Les appels POST exigent `Authorization: Bearer <jeton>`. Corps maximal : 2 Mio. Les chemins de sortie sont construits localement par le Bridge, jamais fournis par le paquet.

## API

- `GET /health` — état et capacités.
- `POST /api/analyze` — reçoit directement l'enveloppe `.berkios` ou `{ "package": <enveloppe> }`. Vérifie le checksum, les cibles, le schéma et les composants.
- `POST /api/generate` — même entrée ; écrit un dossier Flutter dans `bridge/output/` avec `lib/main.dart`, `pubspec.yaml`, README, script de build Windows et copie source `.berkios`.

Exemple PowerShell (le paquet doit être un JSON enveloppé valide) :

```powershell
$headers = @{ Authorization = "Bearer $env:BERKIOS_BRIDGE_TOKEN" }
$pkg = Get-Content ..\examples\gestion-stock.berkios -Raw | ConvertFrom-Json
Invoke-RestMethod http://127.0.0.1:3000/api/analyze -Method Post -Headers $headers -ContentType "application/json" -Body ($pkg | ConvertTo-Json -Depth 100)
Invoke-RestMethod http://127.0.0.1:3000/api/generate -Method Post -Headers $headers -ContentType "application/json" -Body ($pkg | ConvertTo-Json -Depth 100)
```

Tous les projets passent par **le même générateur** : le runtime Flutter lit les interfaces, les composants, les modèles de données (`dataModels`) et les actions du projet, quel que soit le type d'application (stock, clients, tableau de bord…). Il n'existe plus de chemin spécialisé selon `application.kind` : ce champ est ignoré. Un modèle `sqlite` peut déclarer des données initiales (`seed`), insérées une seule fois à la création de la base locale.

## Compiler Windows

La génération source ne nécessite pas Flutter. Pour demander au Bridge de compiler, il faut explicitement activer l'option locale :

```powershell
$env:BERKIOS_ENABLE_FLUTTER_BUILD = "1"
```

Puis POST `/api/generate` avec l'enveloppe `.berkios` enrichie de `"buildTarget": "windows"` au niveau supérieur (ou dans l'objet `{ "package": ..., "buildTarget": "windows" }`). Les cibles Windows, Android APK (`android-apk`) et Android App Bundle (`android-aab`) sont prises en charge par le pipeline local. La commande fixe `flutter build windows --release` est lancée sans shell, avec une limite de 15 minutes. N'activez cette option que sur votre poste de confiance.

## Limites connues

- Aucun EXE/installeur n'est fourni dans l'archive ; la compilation nécessite l'environnement Flutter Windows.
- Les données des modèles `sqlite` (exemple de stock compris) sont enregistrées dans une base SQLite locale ; les modèles `memory` ne sont pas persistés. Le `seed` n'est appliqué qu'à la première création de la base : changer le `seed` d'un projet déjà installé ne modifie pas ses données.
- Les builds AAB nécessitent une configuration de signature de production avant publication sur Google Play. Les icônes Android personnalisées sont actuellement générées à partir de PNG. Les actions Excel nécessitent une intégration spécifique à la plateforme.
- Le checksum SHA-256 détecte les corruptions accidentelles, pas les modifications malveillantes.
- Le Bridge n'installe pas Flutter automatiquement et n'exécute pas de commandes arbitraires reçues du projet.

## Tests

```bash
node --test tests/*.test.mjs
```

Sur Windows, `test.bat`.


## Icônes et installateur Windows (v0.5.27)

Les projets générés déclarent `uses-material-design: true` pour embarquer MaterialIcons et ajoutent `cupertino_icons` pour CupertinoIcons. Les icônes choisies dans le Studio, au format `bg:material:HOME` ou `bg:cupertino:HEART`, sont traduites en constantes Flutter dans les interfaces génériques.

Après un build Windows réussi, le Bridge recherche Inno Setup 6/7 et lance `ISCC.exe` sans fenêtre. Le fichier d’installation est créé sous `build/installer/`. Si ISCC est installé dans un emplacement non standard, définissez `BERKIOS_ISCC_PATH` vers le chemin complet de `ISCC.exe`. Installez Inno Setup depuis son site officiel sur le poste développeur ; Berkios ne télécharge pas ni n’exécute automatiquement un installateur tiers avec des privilèges élevés.


## Compilation Android intégrée (v0.3.0)

Depuis le Studio, utilisez les boutons « Compiler Android (APK) » ou « Compiler Android (AAB) ». Le Bridge crée la cible Android avec Flutter, applique l’identifiant de package et le nom de l’application, récupère les dépendances et lance `flutter build apk --release` ou `flutter build appbundle --release`. Les fichiers sortent dans `build/app/outputs/flutter-apk/app-release.apk` et `build/app/outputs/bundle/release/app-release.aab`. Si le projet possède une icône PNG, `flutter_launcher_icons` génère les icônes de lancement Android. L’AAB doit être signé avec une clé de production avant publication Google Play.


## Options de compilation Android (v0.5.45)

Le Studio transmet au Bridge les options de déploiement validées :

- `buildName` : version Android facultative (`--build-name`).
- `buildNumber` : numéro entier positif (`--build-number`).
- `splitPerAbi` : APK séparés pour `armeabi-v7a`, `arm64-v8a` et `x86_64` ; APK uniquement.
- `obfuscate` : obfuscation Dart pour Android en Profile/Release avec `--split-debug-info=build/debug-info`.
- `cleanBuild` et `buildMode` : nettoyage facultatif et mode Debug/Profile/Release.

Les options incompatibles sont refusées avant l'appel Flutter. Gardez `build/debug-info` en lieu sûr pour pouvoir symboliser les rapports de crash. La signature Android de production nécessite un keystore configuré de façon sécurisée et n'est pas activée automatiquement par ces options.


## Moteurs et dossier de sortie (v0.5.0)

`POST /api/generate` accepte `engine` (`"flutter"` par défaut, ou `"berkios"`) et `outputDir` (chemin absolu choisi dans le Studio). Nouvelles routes authentifiées : `POST /api/pick-folder` (boîte de dialogue native), `POST /api/validate-output` (`{ path, create }`), `POST /api/open-folder`. `GET /health` décrit les moteurs. Détails, variables d'environnement et limites : `engines/README.md`.

## Catalogue d'extensions natives (v0.7.81 — extension sécurisée)

Les extensions natives sont distinctes des bibliothèques `.bkl` : elles peuvent fournir du code Dart compilé dans l'application. Le Bridge expose les routes POST authentifiées `/api/extensions/catalog`, `/api/extensions/installed`, `/api/extensions/install` et `/api/extensions/remove`. Les appels exigent le jeton Bearer du Bridge.

Configurez `BERKIOS_NATIVE_EXTENSION_CATALOG_URL` vers un index JSON HTTPS appartenant à un éditeur de confiance. Le format est `{ "extensions": [{ "id", "version", "title", "manifestUrl", "manifestSha256", "minStudioVersion", "maxStudioVersion", "files": [{ "path", "url", "sha256" }] }] }`. Les champs `minStudioVersion` et `maxStudioVersion` sont facultatifs. Les fichiers individuels sont téléchargés sans suivre les redirections, les empreintes SHA-256 sont vérifiées, les chemins absolus et traversées de dossiers sont refusés, et les tailles sont plafonnées. L'installation est refusée si le manifeste est invalide, si l'adaptateur déclaré est absent ou si la version du Studio est incompatible.

Les extensions sont installées dans `%LOCALAPPDATA%\\BerkiosNativeExtensions` sous Windows ou `~/.berkios/native-extensions` sous les autres systèmes (surcharge possible avec `BERKIOS_NATIVE_EXTENSIONS_HOME`). Le générateur cherche les extensions intégrées et installées. Les identifiants des extensions intégrées ne peuvent pas être remplacés par le catalogue.

**Sécurité :** SHA-256 vérifie l'intégrité par rapport au catalogue, mais ne prouve pas à lui seul l'identité de l'éditeur. Le code Dart natif sera compilé dans l'application ; installez uniquement des extensions issues d'un catalogue de confiance et examinez leur code. Le catalogue doit être servi via HTTPS. Le catalogue natif n'est pas configuré par défaut : aucun serveur ou éditeur tiers n'est présumé fiable.

## Commandes système BERKIOS

Le Bridge expose `POST /api/system/execute` pour le sous-ensemble de commandes explicitement listées dans `system-commands.mjs`. Requête JSON : `{"command":"systeme-nom","args":[]}` avec l'en-tête `Authorization: Bearer <jeton-du-bridge>`. Les opérations sur fichiers restent confinées à `BERKIOS_SYSTEM_WORKSPACE` (par défaut `bridge/output/system-workspace`). Les commandes non prises en charge renvoient HTTP 501 ; aucun shell arbitraire n'est exécuté. Voir `../docs-100-commandes-systeme.md` pour l'état de chaque famille.

**109 commandes actives (v0.7.178)** : fichiers, système, réseau, sécurité, données et validation de ligne de commande. Chaque appel doit déclarer `grantedPermissions` (par ex. `["network.read"]`), sinon HTTP 403.

- Réseau : `http`/`https` seulement, adresses locales et privées **refusées par défaut** (`BERKIOS_SYSTEM_ALLOW_PRIVATE_NETWORK=1` pour les autoriser sur un Bridge de confiance), redirections non suivies, réponses et durées bornées.
- Fichiers : confinés au workspace, **liens symboliques sortant du workspace refusés**.
- Catalogue : `POST /api/system/commands` (filtre `domain` : `fichiers`, `systeme`, `reseau`, `securite`, `donnees`). Le catalogue du compilateur se resynchronise avec `node scripts/sync-system-command-registry.mjs` (`--check` pour vérifier).


## Moteur de données BERKIOS SQL 0.6

Le Bridge expose un moteur de données local authentifié sous `/api/donnees/*`.
Il prend en charge SQLite local par projet et PostgreSQL via configuration serveur.
Les commandes CRUD sont paramétrées et ne permettent pas d'exécuter du SQL arbitraire.
Configurer PostgreSQL dans `.env` à partir de `.env.example`, puis installer la dépendance
`pg` dans le dossier `bridge` avec `npm install`.

Les tables sont créées sans écraser les tables existantes. Pour modifier une structure
déjà déployée, utiliser un processus de migration explicite. Ne pas exposer directement
les identifiants PostgreSQL au Studio ou aux applications clientes.

Pour charger automatiquement la configuration locale, copiez `.env.example` en `.env`, remplacez les valeurs d'exemple, puis démarrez le Bridge avec `npm start` depuis le dossier `bridge/`. Ne publiez jamais ce fichier `.env`.
