# Gestion de stock

Projet Flutter généré par BERKIOS GRAPHIC v0.5.65.

## Démarrage

Prérequis : Flutter stable installé et configuré (`flutter doctor`). Les icônes Material sont incluses par Flutter (uses-material-design: true) et les icônes Cupertino via cupertino_icons.

```sh
flutter pub get
flutter run -d windows
```

Pour compiler Windows : `flutter build windows --release` (nécessite les outils C++ de Visual Studio).

## Analyse BERKIOS

- Schéma : 1.3
- Mode : standalone
- Composants analysés : 14
- Générateur : runtime
- Cibles déclarées : windows, macos, linux, android

- ⚠️ Le runtime prend en charge les dispositions flex/grille, les événements load/change/submit, les actions SQLite génériques et les liaisons simples ; les règles métier complexes et la compilation native restent à valider dans l’application cible.

Le runtime BERKIOS (identique pour tous les types d'application) prend en charge les interfaces, les styles, les actions configurées, les modèles de données avec données initiales (seed) et les actions SQLite data-create/read/update/delete. Les actions Excel nécessitent une intégration spécifique à la plateforme.
