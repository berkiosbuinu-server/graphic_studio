# BERKIOS SETUP Compiler 1.9 — format `.bksetup`

Le fichier `.bksetup` est la configuration déclarative d'un installateur BERKIOS. Il est écrit en JSON UTF-8 et contient :

- l'identité de l'application (nom, identifiant, version, éditeur) ;
- la source (dossier BKSP direct ou projet BERKIOS GRAPHIC) ;
- la cible Windows ;
- les choix d'installation par utilisateur et les raccourcis souhaités ;
- les prérequis déclarés ;
- les associations de fichiers souhaitées ;
- les paramètres de signature Authenticode.

## Compiler / valider

```powershell
python compiler/bksetup.py examples/configs/mon-application.bksetup --check
python compiler/bksetup.py examples/configs/mon-application.bksetup --output build/setup-plan.json
```

Le Designer PySide6 permet d'importer un `.bksetup`. Il valide le fichier, préremplit les champs et produit `setup-plan.json` avant la génération BKSP.

## Limites explicites de cette version

Le compilateur 1.9 valide et conserve les déclarations de prérequis, associations de fichiers et signature dans le plan de build. Il ne les applique pas encore dans l'installateur final. Les installations effectives restent **par utilisateur Windows**. La création de services Windows et l'installation machine-wide avec élévation ne sont pas activées. La signature Authenticode doit être réalisée séparément avec le Windows SDK `signtool.exe` après génération du Setup.exe. Ne renseignez jamais un mot de passe ou une clé privée dans le `.bksetup` ; utilisez un certificat installé dans le magasin Windows ou un coffre sécurisé.

Les raccourcis, mises à jour/réparations et désinstallation sont ceux déjà pris en charge par le runtime BKSP 1.8. Les options déclaratives desktopShortcut/startMenuShortcut/createUninstaller sont enregistrées dans le plan, mais ne modifient pas encore le comportement du runtime.

## Sécurité

- Ne distribuez pas de secrets dans le `.bksetup`.
- Les chemins de source sont résolus relativement au fichier `.bksetup` lors de l'import dans le Designer.
- La génération réelle de BERKIOS GRAPHIC nécessite Windows x64, Node.js 22.18+ et une installation GRAPHIC complète.
- Le `.bksetup` est une configuration, pas un package exécutable. Le `.bksp` reste le format de distribution vérifié par SHA-256.
