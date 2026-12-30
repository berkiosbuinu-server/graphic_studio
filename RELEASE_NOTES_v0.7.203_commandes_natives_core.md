# BERKIOS GRAPHIC v0.7.203 — commandes applicatives natives

## Objectif
Rendre les commandes applicatives ajoutées en v0.7.202 utilisables directement dans BERKIOS Core (`.bks`), au lieu de n’être disponibles que via l’API JavaScript du navigateur.

## Utilisation

```berkios
module "Exemple"
fn main() -> Int
  let texte = texte_majuscules("berkios graphic")
  let taux = nombre_pourcentage(250, 16)
  let version = commande("application-version")
  print texte
  print taux
  print version
  return 0
```

Deux styles d’appel sont disponibles :
- Alias de fonction avec `_` à la place des tirets : `texte_majuscules(...)`, `nombre_somme(...)`, `donnees_filtrer(...)`.
- Appel générique avec l’identifiant exact du registre : `commande("texte-majuscules", ...)`, ou `commande_systeme(...)` / `system_command(...)`.

## Intégration hôte
`runCore()` accepte maintenant l’option `systemCommand(command, args, storage)`. Les applications hôtes peuvent ainsi connecter les commandes de navigation, dialogue, notification ou chargement à leur vraie interface. Sans adaptateur d’hôte, les commandes d’interface renvoient leurs descripteurs déclaratifs ; elles ne pilotent pas magiquement la fenêtre de Studio.

Les commandes de données travaillent sur les valeurs fournies en mémoire. Elles ne créent pas automatiquement une base SQLite/SQL persistante ; la persistance doit être raccordée par le service de données de l’application.

## Fichiers modifiés / ajoutés
- `compiler/src/core-language.mjs` : dispatch des commandes applicatives depuis le langage.
- `compiler/tests/system-command-runtime.test.mjs` : tests des alias, appels génériques, données et injection d’hôte.
- `compiler/examples/core/commandes_applicatives_natives.bks` : exemple exécutable.
- `compiler/src/system-command-registry.json` et `compiler/web/system-commands.mjs` : registre et implémentations applicatives ajoutés en v0.7.202.

## Vérification
- Exemple exécuté avec `node bin/berkios.mjs core examples/core/commandes_applicatives_natives.bks`.
- Suite `npm test` du compilateur : **128 tests réussis, 0 échec**.
