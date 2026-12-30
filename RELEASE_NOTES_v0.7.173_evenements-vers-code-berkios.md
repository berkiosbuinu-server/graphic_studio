# v0.7.173 — Événements Excel → code BERKIOS CODE, écran d'activation

## Objectif
Un classeur importé devient une application autonome sans Excel : ses événements (clic, changement, ouverture) fonctionnent dans le Studio **et** dans l'application Flutter générée.

## Traducteur `excel_engine/src/events-to-berkios-code.mjs`
Convertit les **actions déclaratives** des événements importés (liste blanche de `event-runtime.mjs`) en commandes BERKIOS CODE que le Studio et le runtime Dart (`berkios_script.dart`) exécutent déjà. Le VBA n'est jamais traduit ni exécuté ici (le passage VBA → actions reste celui de `vba-event-actions.mjs`).

| Action importée | Code BERKIOS CODE |
|---|---|
| `ui-message` | `message "…"` |
| `ui-set-property` text/caption/value | `set "Composant" "valeur"` |
| `ui-set-property` visible / enabled | `show`/`hide`, `activer`/`desactiver` |
| `excel-write` | `stocker "excel:Feuille!A1" "valeur"` |
| `run-procedure` | actions de la procédure développées en ligne (procédure activée uniquement, récursion refusée) |
| `excel-read/-recalculate/-save` | commentaire (sans effet hors Excel) |

Déclencheurs : `ui.click` → `quand clic`, `ui.change` → `quand changement` (composant lié), `application.start` → `quand chargement` de l'interface principale. Les déclencheurs `sheet.*` ne sont pas traduits (diagnostic).

- `generateEventScripts`, `translateEventToCode`, `previewEventCode` (revue, y compris événements non activés).
- `applyEventScripts` : écrit le code dans `widget.script` / `interface.script` entre deux repères ; idempotent, le code de l'utilisateur hors repères est conservé, désactiver un événement retire son bloc.
- `projectWithEventCode(project)` : **copie** du projet pour l'export, le projet de travail n'est pas modifié.
- Seuls les événements `enabled` produisent du code appliqué.

## Écran « Événements et macros importés (activation) » (Studio, menu Fichier)
Liste des événements et procédures : déclencheur, source (fichier:ligne), composant lié (associable à la main si non résolu ou ambigu), actions en clair, diagnostics, code BERKIOS prévisualisé, boutons Activer / Désactiver (refusés avec la raison si une action est invalide, si le composant n'est pas résolu ou s'il n'y a aucune action). Logique testable dans `excel_engine/src/event-review.mjs`. Réassocier un événement activé le repasse « à valider ».

## Génération
`performBuild` envoie au Bridge la copie avec le code des événements activés : l'application Flutter les exécute avec son moteur de scripts, sans Excel.
Dans le Studio, les événements restent exécutés par le moteur déclaratif (pas de double exécution) ; `stocker "excel:Feuille!A1"` y écrit directement dans le classeur importé.

## Vérification
- Studio 882/885 (3 échecs antérieurs : contrats de modules v0.7.167) ; `excel_engine` 321/321 ; bridge 157/157 ; compiler 115/115 ; `tsc` identique à la base.
- Le code généré est analysé sans diagnostic par `parseComponentScript` et **exécuté** par le moteur de scripts du Studio avec un hôte simulé.
- **Non vérifié** : le runtime Dart n'a pas été compilé ni exécuté (pas de Flutter ici). On s'est limité à des commandes dont les alias existent dans `berkios_script.dart` (`stocker`, `activer`, `desactiver`, `show`, `hide`, `set`, `message`) et aux événements `clic`/`changement`/`chargement`.

## Limites
- Dans l'application exportée, une « cellule » est une valeur mémorisée (`excel:Feuille!A1`) : le classeur et ses formules ne sont pas embarqués, rien n'est recalculé et les cellules ne sont pas initialisées avec les valeurs du classeur. Prochaine étape : embarquer le classeur et un moteur de formules Dart.
- Seules les actions simples extraites par `vba-event-actions.mjs` sont traduites ; les macros VBA complexes (boucles, variables, appels) restent via le pipeline procédural (`vba-pipeline` → compilateur → `dart-procedural.mjs`), qui n'est pas encore relié aux composants de l'app Flutter.
- Les événements de feuille (`sheet.*`) ne sont pas traduits.
- Un texte littéral qui porte le nom d'un composant ou de variable est lu comme une référence par les commandes `set`/`stocker` (comportement existant du langage).
