# BERKIOS GRAPHIC v0.5.27

## Runtime Flutter multi-interface
- Le générateur lit maintenant `project.interfaces` au lieu de ne rendre que la copie de travail `project.widgets`.
- Le runtime rend chaque interface avec son canevas, sa couleur de fond, les positions/dimensions des widgets et les styles de texte, couleurs, bordures et rayons disponibles.
- Navigation entre pages, ouverture de modales et panneaux, messages, affichage/masquage de widgets, validation basique des champs obligatoires, réinitialisation et appels API REST sont interprétés par le runtime.
- Les actions Excel affichent explicitement qu’une intégration propre à la plateforme est nécessaire ; elles ne sont pas simulées comme si elles avaient réussi.

## Icônes et installateurs
- Les icônes Material/Cupertino sélectionnées sont associées aux constantes Flutter et `uses-material-design: true` conserve les polices d’icônes dans l’application.
- Une icône de projet au format PNG (convertie en conteneur ICO) ou ICO est installée dans les ressources Windows du runner généré. Les formats SVG/JPEG/WebP nécessitent encore une étape de conversion dédiée.
- Inno Setup 7 est détecté dans `C:\Program Files\Inno Setup 7`; les scripts générés configurent automatiquement `BERKIOS_ISCC_PATH` pour la session de build.
- `build-windows.bat` affiche chaque étape et s’arrête avec une erreur explicite. `build-installer.bat` réutilise le binaire Release existant s’il est déjà présent.
- L’icône de l’installateur est configurée avec `SetupIconFile` lorsque la ressource ICO du runner est disponible.
- Les appels `window.alert()` de résultat de build ont été retirés du Studio.

## Validation
- 8 tests automatisés Node.js du Bridge réussis.
- Vérification syntaxique des modules Node.js réussie.
- **Non validé dans cet environnement :** `flutter analyze`, `flutter build windows --release`, test d’exécution de l’application et compilation réelle de l’installateur par Inno Setup sous Windows. Ces étapes restent à exécuter sur le PC de développement.
