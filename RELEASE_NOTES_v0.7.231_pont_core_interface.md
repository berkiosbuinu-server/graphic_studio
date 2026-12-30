# BERKIOS GRAPHIC v0.7.231 — Pont Core ↔ Interface

## Nouveautés
- Ajout de `runCoreFunction(program, functionName, args)` pour appeler une fonction Core et récupérer sa valeur de retour.
- Le chargement des modules conserve leur programme Core interprétable, en plus des métadonnées de validation.
- `createProjectModuleRuntime` enregistre un service `core:<moduleId>` exposant `call()` et la liste des fonctions.
- `mountModularApp` expose `app.callCore(moduleId, functionName, args)`.
- Ajout de l’action UI `core-call`, avec arguments et widget cible facultatif pour afficher le résultat.
- Le runtime Web et la WebView Desktop partagent ce même pont.

## Sécurité et limites
- Exécution via l’interpréteur Core BERKIOS, sans `eval` ni `Function`.
- Les contrôles de types, limites de pas et profondeur d’appel de Core restent actifs.
- Les fonctions importées restent accessibles via les alias déclarés.
- Les interfaces restent déclarées dans `main.bk`; la syntaxe `écran` dans les modules `.bk` n’est pas encore implémentée.

## Vérification
- Suite `npm test` : 173 tests réussis, 0 échec.
