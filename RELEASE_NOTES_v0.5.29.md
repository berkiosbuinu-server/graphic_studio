# BERKIOS GRAPHIC v0.5.29

> Note rédigée a posteriori (en v0.5.32) à partir du CHANGELOG et de la documentation : elle manquait dans l’archive. L’état de validation de l’époque n’a pas été retrouvé et n’est donc pas affirmé ici.

## Compilation Android intégrée

- Le Studio propose « Compiler Android (APK) » et « Compiler Android (AAB) » ; le Bridge produit `build/app/outputs/flutter-apk/app-release.apk` et `build/app/outputs/bundle/release/app-release.aab`.
- La cible Android est créée automatiquement selon les plateformes du projet.
- Nom de l’application et identifiant de package configurables (par exemple `com.berkios.monapplication`) ; un identifiant invalide est refusé.
- Icône Android personnalisée générée à partir d’une icône de projet au format PNG.
- Notifications vertes de succès indiquant le chemin de l’APK/AAB et son dossier.
- Ajout du script `build-android.bat` dans chaque projet généré (argument `aab` pour le bundle).

## Limites

- Avant publication sur Google Play, une clé de signature de production doit être configurée dans le projet Android.
- Seules les icônes PNG sont converties pour Android.
- Les actions Excel ne sont pas disponibles dans l’application Flutter autonome.
