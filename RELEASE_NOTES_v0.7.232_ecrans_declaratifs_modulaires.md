# BERKIOS GRAPHIC v0.7.232 — Écrans déclaratifs modulaires

## Objectif

Permettre de définir les interfaces graphiques dans des fichiers `.bk` séparés, puis de les assembler automatiquement avec le projet principal et les modules Core.

## Nouveautés

- Le manifeste `berkios.project.json` accepte `screens[].file` pour associer un écran à un fichier BERKIOS déclaratif.
- Chaque fichier d'écran est compilé individuellement avec le compilateur BERKIOS existant.
- Les interfaces compilées sont ajoutées au projet principal avant le montage Web/Desktop.
- Si `interfaceId` est omis, il est déduit lorsque le fichier déclare exactement une interface.
- Les erreurs de compilation, interfaces absentes, identifiants dupliqués et chemins hors projet sont rejetés.
- Les fichiers d'écran sont ajoutés à la liste de surveillance du rechargement à chaud.
- L'exemple `application-modulaire` sépare maintenant `main.bk`, le module Core et les interfaces graphiques.

## Manifeste

```json
{
  "entry": "main.bk",
  "initialScreen": "accueil",
  "modules": [{
    "id": "navigation",
    "entry": "src/screens/navigation.bk",
    "screens": [
      { "name": "accueil", "file": "src/screens/accueil-ui.bk" },
      { "name": "parametres", "file": "src/screens/parametres-ui.bk" }
    ]
  }]
}
```

Un fichier d'écran est une application BERKIOS de type interface, contenant une ou plusieurs déclarations `interface`. Les fichiers Core restent déclarés par `modules[].entry`.

## Limites

- Les fichiers d'écran sont des unités déclaratives compilées séparément ; ils ne sont pas encore des composants `.bk` réutilisables imbriqués.
- L'identifiant d'interface compilé reste généré par les règles habituelles du compilateur (par exemple `i_accueil`).
- Les interfaces sont assemblées au démarrage/compilation du projet ; ce n'est pas encore un chargement paresseux individuel à la demande.

## Validation

- 176 tests compilateur réussis.
- Exemple modulaire compilé : `i_racine`, `i_accueil`, `i_parametres`.
- Les deux écrans déclaratifs sont découverts depuis le manifeste et leurs fichiers sont surveillés.
