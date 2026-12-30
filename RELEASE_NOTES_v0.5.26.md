# BERKIOS GRAPHIC v0.5.26

## Icônes Flutter
- Ajout de la dépendance `cupertino_icons` dans les projets Flutter générés.
- Les icônes du catalogue saisies sous la forme `bg:material:HOME` ou `bg:cupertino:HEART` sont traduites en `Icons.home` ou `CupertinoIcons.heart` dans les interfaces Flutter génériques.
- La police Material est embarquée par Flutter grâce à `uses-material-design: true`; la police Cupertino est apportée par la dépendance `cupertino_icons`.

## Installateurs Windows
- Ajout d’un générateur de script Inno Setup fixe, exécuté avec `ISCC.exe` en mode silencieux.
- Après `flutter build windows --release`, le Bridge tente de produire un `Setup.exe` contenant récursivement le dossier Release, avec raccourcis menu Démarrer/Bureau et désinstalleur.
- Recherche d’Inno Setup 6/7 dans les emplacements courants et prise en charge de `BERKIOS_ISCC_PATH`.
- Ajout de `build-installer.bat` et `build-installer.mjs` aux projets générés pour permettre de relancer la création locale.
- Si Inno Setup n’est pas installé, la compilation Flutter est conservée et le statut explique comment activer l’étape d’installation.

## Validation
- 6 tests Node.js du Bridge réussis.
- Vérification syntaxique des modules Node.js réussie.
- Le build Flutter Windows et la compilation réelle ISCC restent à valider sur un poste Windows disposant de Flutter, Visual Studio C++ et Inno Setup.
