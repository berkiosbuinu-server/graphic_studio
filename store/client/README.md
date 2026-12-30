# Client BERKIOS Repository et Auto Update 2.4

Dépendances : Python 3.11+ (stdlib uniquement pour le client et l'agent).

## Publier une version

```powershell
$env:BKSP_REPOSITORY_API_KEY="VOTRE_TOKEN"
python bksp_repo.py --url https://repo.exemple.com publish .\MonApp.bksp --channel stable --setup-exe .\Setup.exe
```

`--setup-exe` est facultatif pour le catalogue et les téléchargements de packages, mais obligatoire pour proposer une mise à jour utilisateur assistée. Le Setup.exe doit correspondre exactement à la version du package. Les versions restent immuables. Utilisez `--channel beta` pour les versions bêta.

## Vérifier / télécharger

```powershell
python bksp_repo.py --url https://repo.exemple.com list
python bksp_repo.py --url https://repo.exemple.com info mon-app
python bksp_repo.py --url https://repo.exemple.com download mon-app 2.4.0 --output .\MonApp.bksp
```

## Agent de mise à jour Windows

```powershell
python updater.py --url https://repo.exemple.com --app-id mon-app --installed-version 2.3.0 --install-dir "$env:LOCALAPPDATA\Programs\MonApp" --channel stable
```

L'agent :
1. lit le manifeste local `.berkios-install.json` et contrôle l'identifiant d'application lorsqu'il est présent ;
2. consulte la dernière version du canal stable ou beta ;
3. télécharge le `Setup.exe` associé dans un répertoire temporaire ;
4. compare son SHA-256 à la valeur publiée par le dépôt ;
5. exige une signature Authenticode valide par défaut ;
6. lance l'assistant Windows existant. L'utilisateur confirme le répertoire et les étapes d'installation.

Pour un test local uniquement, `--allow-unsigned` autorise un installateur non signé. Ne l'utilisez pas pour distribuer des mises à jour en production. Signez vos Setup.exe avec Authenticode. L'agent ne passe aucun argument silencieux et ne remplace pas les fichiers de l'application lui-même : le moteur d'installation existant conserve son mécanisme de mise à jour/réparation et son rollback.

`--check-only` vérifie si une version plus récente existe et retourne le code 10 si une mise à jour est disponible, 0 si l'application est à jour.

## Sécurité / limites

- Utilisez exclusivement HTTPS en production.
- Le SHA-256 protège l'intégrité du téléchargement par rapport aux métadonnées du dépôt ; il ne remplace pas la signature Authenticode ni la confiance dans le serveur.
- Protégez le token de publication. Ne le mettez jamais dans l'agent ni dans l'application cliente.
- Le canal beta/stable est une sélection de distribution, pas une validation de qualité.
- L'agent nécessite Windows et une installation existante. L'interface d'installation demeure interactive.


## Planificateur automatique Windows (v2.5)

Le planificateur vérifie périodiquement le dépôt et affiche une boîte de dialogue Windows lorsque la version sélectionnée est plus récente. L'utilisateur choisit s'il veut ouvrir l'installateur ; aucune installation silencieuse n'est effectuée.

Créer une tâche (exemple toutes les 6 heures) :

```powershell
python scheduler.py --install `
  --url https://repo.exemple.com `
  --app-id mon-app `
  --name "Mon Application" `
  --installed-version 2.4.0 `
  --install-dir "$env:LOCALAPPDATA\Programs\MonApp" `
  --channel stable `
  --every-hours 6
```

Contrôler immédiatement :

```powershell
python scheduler.py --run --app-id mon-app
python scheduler.py --status --app-id mon-app
```

Supprimer la tâche :

```powershell
python scheduler.py --remove --app-id mon-app
```

La tâche Windows s'exécute pour l'utilisateur connecté (`/IT`) et nécessite une session ouverte pour afficher la notification. La configuration de version est stockée dans `%LOCALAPPDATA%\BERKIOS\Updates`. Après fermeture réussie de Setup.exe, l'agent avance la version locale ; si l'installation est annulée ou échoue, l'ancienne version est conservée.

Le marqueur `.berkios-install.json` du runtime actuel est une liste JSON des fichiers possédés, pas un objet contenant app_id/version. L'agent vérifie donc sa structure sans lui attribuer de champs inexistants.
