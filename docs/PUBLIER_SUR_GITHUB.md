# Publier les bibliothèques sur GitHub (`berkios-code`)

Dépôt cible : <https://github.com/berkiosbuinu-server/berkios-code.git> (vide au départ).

## Principe

- Le dépôt `berkios-code` doit contenir **le contenu du dossier `libraries-repo/`, à sa racine**. Ce n'est pas tout le projet BERKIOS GRAPHIC.
  Raison : GitHub n'exécute les workflows que s'ils sont dans `.github/workflows/` **à la racine** du dépôt, et le Studio lit les
  *releases* de ce dépôt.
- Le projet complet (Studio, Bridge, compilateur…) peut aller dans un **autre** dépôt (voir §7).
- Le flux : vous poussez le code → vous poussez une étiquette `v1.0.0` → GitHub Actions construit `index.json` + les `.bkl` et crée une
  release → le Bridge lit `…/releases/latest/download/index.json` → le Studio affiche les bibliothèques (Code → Bibliothèques → En ligne).

## 0. Prérequis

- Git installé (`git --version`).
- Le dépôt `berkios-code` est **public** : le Bridge télécharge sans identifiants. Un dépôt privé donnera une erreur 404.
- Une authentification GitHub pour pousser : Git Credential Manager (fenêtre de connexion au premier `git push`) ou un jeton d'accès
  personnel (*Settings → Developer settings → Personal access tokens*, droit `repo`/`contents: write`). **Ne jamais écrire un jeton dans un
  fichier du projet ni le partager.**

## 1. Préparer le dossier

Depuis le dossier où vous avez extrait le projet (PowerShell) :

```powershell
mkdir C:\dev\berkios-code
robocopy libraries-repo C:\dev\berkios-code /E /XD dist node_modules
cd C:\dev\berkios-code
```

(Linux/macOS : `cp -r libraries-repo/. ~/berkios-code && cd ~/berkios-code`.)

Contrôle local avant de publier :

```powershell
node scripts/build-release.mjs
node --test "tests/*.test.mjs"
```

Résultat attendu : `✓ 1 bibliothèque(s) : systeme@1.0.0` et `# pass 4`. Le dossier `dist/` est ignoré par Git (il est recréé par la release).

## 2. Premier envoi (branche `main`)

```powershell
git init -b main
git add .
git commit -m "Bibliothèques BERKIOS CODE : systeme 1.0.0"
git remote add origin https://github.com/berkiosbuinu-server/berkios-code.git
git push -u origin main
```

Si Git demande qui vous êtes : `git config user.name "Votre nom"` et `git config user.email "vous@exemple.com"`, puis refaire le `commit`.

## 3. Autoriser les workflows à créer une release

Sur GitHub : dépôt `berkios-code` → **Settings → Actions → General → Workflow permissions** → choisir
**Read and write permissions** → *Save*. (Le workflow le demande déjà, mais une organisation peut imposer « lecture seule » par défaut.)
Vérifiez aussi que *Actions permissions* n'est pas sur « Disable actions ».

## 4. Publier la première release

```powershell
git tag v1.0.0
git push origin v1.0.0
```

Suivre l'exécution : onglet **Actions → Publier les bibliothèques**. Quand elle est verte, l'onglet **Releases** contient
`Bibliothèques v1.0.0` avec `index.json` et `systeme-1.0.0.bkl`.

## 5. Vérifier que le Studio la voit

1. Ouvrir dans un navigateur : <https://github.com/berkiosbuinu-server/berkios-code/releases/latest/download/index.json>
   → vous devez voir le JSON du catalogue (format `berkios-library-index/1`).
2. Démarrer le Bridge (`bridge/start-bridge.bat`) puis le Studio ; ouvrir **Code → Bibliothèques → En ligne** ; installer `systeme`, puis
   « Ajouter au projet ».
3. Dans le code d'un composant, essayer : `copier-valeur Resultat`.

Test **sans GitHub** (développement) : servir le dossier `dist/` en local et pointer le Bridge dessus (le HTTP n'est accepté que sur `localhost`) :

```powershell
cd C:\dev\berkios-code\dist
python -m http.server 8000
# dans un autre terminal, avant de lancer le Bridge :
$env:BERKIOS_LIBRARY_CATALOG_URL = "http://127.0.0.1:8000/index.json"
```

## 6. Publier une nouvelle version d'une bibliothèque

1. Modifier ou ajouter `libraries/<id>.bkl`, **incrémenter `version`** (ex. `1.0.0` → `1.1.0`).
2. Contrôler : `node scripts/build-release.mjs` et `node --test "tests/*.test.mjs"`.
3. Envoyer puis étiqueter :
   ```powershell
   git add . ; git commit -m "systeme 1.1.0 : …" ; git push
   git tag v1.1.0 ; git push origin v1.1.0
   ```
   L'étiquette est celle de la **release** (`v1.1.0`) ; elle n'a pas besoin d'être égale à la version d'une bibliothèque, mais elle doit être
   nouvelle à chaque publication. Le Bridge prend toujours la plus récente (`releases/latest`).

## 7. (Optionnel) Dépôt du projet complet

Pour versionner tout BERKIOS GRAPHIC dans un autre dépôt (par exemple `berkios-graphic`, à créer vide sur GitHub) :

```powershell
cd C:\dev\BERKIOS_GRAPHIC_v0_7_79
git init -b main
git add .
git commit -m "BERKIOS GRAPHIC v0.7.79"
git remote add origin https://github.com/berkiosbuinu-server/berkios-graphic.git
git push -u origin main
```

Le dossier `libraries-repo/` y reste comme source ; pour le republier dans `berkios-code` sans le copier à la main :

```powershell
git remote add berkios-code https://github.com/berkiosbuinu-server/berkios-code.git
git subtree split --prefix=libraries-repo -b libs
git push berkios-code libs:main
```

Le `.gitignore` du projet exclut déjà `node_modules/`, `dist/`, les bases SQLite locales, `.env*` et les projets générés dans `bridge/output/`.

## Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| `git push` : 403 / *Permission denied* | Mauvais compte ou jeton sans droit d'écriture | Se reconnecter (Credential Manager) ou créer un jeton avec le droit `contents: write` |
| `git push` : *rejected (non-fast-forward)* | Le dépôt n'est pas vide (README créé par GitHub) | `git pull origin main --rebase --allow-unrelated-histories` puis `git push` |
| Workflow rouge : *Resource not accessible by integration* | Permissions de workflow en lecture seule | §3 : *Read and write permissions* |
| Workflow absent de l'onglet Actions | `.github/workflows/` pas à la racine du dépôt | Le dossier poussé doit être le **contenu** de `libraries-repo/`, pas le dossier lui-même |
| `index.json` : 404 | Dépôt privé, aucune release, ou release en brouillon / pré-version | Dépôt public ; release publiée (`latest` ignore les pré-versions) |
| Studio : « Empreinte SHA-256 différente » | Catalogue et `.bkl` d'envois différents | Republier une release (étiquette neuve) sans modifier les fichiers à la main |
| Studio : bibliothèque refusée (permission non déclarée) | Le corps utilise une commande dont la permission manque dans `permissions` | Ajouter la permission au `.bkl` (voir `docs/LIBRARIES.md`) |

## Sécurité

- Le catalogue n'est **pas signé** (v0.7.79) : le SHA-256 protège contre un fichier altéré, pas contre un dépôt compromis. Protégez le compte et le
  dépôt (authentification à deux facteurs, branche `main` protégée, revue des pull requests).
- Une bibliothèque ne contient que des macros BERKIOS CODE ; elle n'exécute aucun programme.
