# BERKIOS GRAPHIC v0.7.180 — raccordement des commandes au générateur Flutter

## Changements

- Le générateur `bridge/generator.mjs` copie maintenant `runtime_flutter/lib/data_command_runtime.dart` dans le `lib/` de chaque application Flutter générée.
- Le code Dart généré importe ce runtime et initialise son stockage dans le répertoire privé fourni par `path_provider`.
- Les actions de composant de type `data-command` appellent `BerkiosDataCommandRuntime.execute`, acceptent `command` (ou `commandName`) et `arguments` (ou `args`), puis affichent le résultat JSON dans `targetWidgetId` si ce champ est renseigné.
- Les erreurs de commande sont affichées à l'utilisateur via un message de l'interface.
- Test de génération ajouté pour vérifier le fichier copié, l'import et le branchement de l'action.

## Exemple de configuration d'action

```json
{
  "type": "data-command",
  "command": "charger",
  "arguments": ["utilisateur"],
  "targetWidgetId": "resultat"
}
```

## Limites

- Les commandes de tableaux et le stockage JSON sont disponibles dans le runtime Dart.
- Les commandes SQL et médias restent dépendantes des adaptateurs; ce changement ne prétend pas activer caméra, audio ou toutes les opérations SQL.
- Le test de génération vérifie la structure du Dart généré, mais le SDK Flutter n'est pas disponible dans cet environnement pour une compilation native de confirmation.
