# BERKIOS GRAPHIC v0.5.45 — Déploiements avancés

## Nouveautés

- Les paramètres de build sont regroupés dans l’onglet **Déploiements**.
- Version Android facultative (`--build-name`) et numéro de build (`--build-number`).
- Génération d’APK séparés par architecture avec `--split-per-abi`.
- Obfuscation Dart Android en Profile/Release avec `--obfuscate` et `--split-debug-info=build/debug-info`.
- Les préférences restent mémorisées dans le navigateur du Studio.
- Le Bridge rejette les valeurs incorrectes et les combinaisons non prises en charge avant de lancer Flutter.

## Compatibilité et limites

- Windows conserve les paramètres Windows précédents ; les paramètres version/ABI/obfuscation s’appliquent aux paquets Android.
- La séparation ABI est réservée aux APK, pas aux AAB.
- L’obfuscation n’est autorisée qu’en Profile ou Release Android. Conservez le dossier `build/debug-info` avec les symboles pour analyser les rapports de crash.
- La signature de production Android (keystore) n’est pas encore automatisée : aucun mot de passe ou secret de signature n’est stocké dans le Studio.
- Les builds natifs doivent être exécutés sur une machine disposant du SDK Flutter et des outils de plateforme requis.

## Vérifications

Exécuter `npm test` dans `bridge` et `npm test` dans `studio`, puis `npm run typecheck` dans `studio`. La compilation Flutter elle-même dépend des SDK installés sur la machine de build.
