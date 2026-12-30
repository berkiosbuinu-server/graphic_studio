# BERKIOS GRAPHIC v0.7.24 — Stockage multiplateforme

## Correction
Le choix de persistance des modèles métier décrit maintenant le comportement réel selon la plateforme :
- **Application desktop** : stockage SQLite via le pont natif.
- **Web et WebView** : stockage local du navigateur (`localStorage`) pour les modèles configurés en mode persistant.
- **Mémoire** : données temporaires, non garanties après redémarrage.

Cette version clarifie l’interface et la documentation sans prétendre que `localStorage` est SQLite. La persistance Web dépend des règles du navigateur/WebView et de la conservation de ses données de site.

## Vérifications
- Les tests automatisés existants sont disponibles via `npm test`.
- La vérification de type et la compilation doivent être relancées dans un environnement où `npm ci` termine correctement. Dans cet environnement, l’installation des dépendances a expiré et laissé `node_modules` incomplet ; la compilation Vite n’est donc pas confirmée.
