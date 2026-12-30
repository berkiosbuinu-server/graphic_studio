# Release Notes — BERKIOS PYTHON ENGINE 1.3

## Ajouts
- Nouveau planificateur de cible Python Android/Web via `POST /api/python/platform-plan`.
- Détection des imports incompatibles connus pour les runtimes Android et Web.
- Adaptateur Android Chaquopy 17.2 : runner Python, fragment Gradle Kotlin DSL et fragment MethodChannel Kotlin.
- Adaptateur Web Pyodide 314.0.8 : pont JavaScript asynchrone et adaptateur Dart.
- Le générateur Flutter copie les adaptateurs et les fragments de configuration dans le projet généré.
- Documentation d'intégration, de compatibilité et de sécurité.

## Conservé
- Runtime desktop PyInstaller Windows/Linux/macOS de la version 1.2.
- Le builder desktop refuse toujours Android et Web : ces cibles utilisent leurs adaptateurs spécifiques.

## Limites
- L'intégration Android Gradle/MainActivity reste une fusion guidée à réaliser dans le projet généré.
- Le chargement du script Pyodide dans `web/index.html` et l'import conditionnel Dart restent à connecter dans l'application.
- Les builds natifs Android et Web n'ont pas été exécutés dans l'environnement de préparation.
- iOS n'est pas inclus dans cette version.
