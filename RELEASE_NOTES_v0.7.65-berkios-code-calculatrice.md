# BERKIOS GRAPHIC v0.7.65 — BERKIOS CODE exécuté par le Studio (calculatrice scientifique)

## Ce qui change
- **Chaque touche de `examples/calculatrice-scientifique.berkios.json` contient son propre code BERKIOS CODE** (`widget.script`), exécuté par l'aperçu du Studio. L'action codée en dur `calculator-key` n'est plus utilisée par l'exemple (elle reste acceptée pour les anciens projets).
- Nouveau module `studio/src/model/component-script.ts` : analyseur + interpréteur de scripts de composants, sans `eval()`, avec numéros de ligne dans les erreurs.
- Nouvelles commandes (FR / EN) : `ajouter`/`append`, `effacer`/`clear`, `retirer`/`backspace`, `evaluer`/`evaluate "Expression" "Résultat" [silencieux]`. Les commandes existantes (`message`, `set`, `increment`, `decrement`, `show`, `hide`, `toggle`, `open`, `calculate`) sont conservées.
- Événements de script : `quand clic`, `changement`, `soumettre`, `chargement`, `focus`, `blur`.
- Le bouton « Vérifier » du code d'un composant utilise désormais le vrai analyseur (au lieu d'une liste de mots).
- Évaluateur : angles en degrés, parenthèses ouvertes refermées automatiquement, résultats arrondis à 12 chiffres (`sin(30) = 0.5`).

Exemple de touche :
```text
quand clic
  ajouter "panneau_expression" "7"
  evaluer "panneau_expression" "panneau_resultat" silencieux
```
Touche `=` : `evaluer "panneau_expression" "panneau_resultat"` ; `AC` : `effacer` + `set "panneau_resultat" "0"` ; `⌫` : `retirer` + `evaluer … silencieux`.

## Correction importante
`studio/src/main.ts` appelait `runWidgetEvents`, `runComponentScript` et `formatCalculatorNumber` sans qu'elles soient définies : chaque clic en aperçu levait une `ReferenceError`. Ces fonctions sont rétablies (`runWidgetEvents`, `eventConditionMatches`, `normalizeLocalizedEventObject`, `runtimeLoadedEvents`, `runComponentScript`). Les 20 exemples `evenements/` et `code-composants/` ont été cliqués dans Chromium sans erreur.

## Tests
- `tests/component-script.test.ts` : évaluateur, analyseur, commandes, erreurs, et simulation des touches de la calculatrice à partir du fichier d'exemple.
- `npm test` : 194 réussis, 7 échecs **préexistants** (voir ci-dessous).

## Limites connues
- Le code des composants n'est exécuté que dans l'aperçu du Studio, pas dans le runtime Flutter généré.
- Absents de `main.ts` dans cette archive (non restaurés ici) : `listModelRecords`, `createModelRecord`, `updateModelRecord`, `deleteModelRecord`, `refreshModelTableWidgets`, `loadModelRecordIntoForm`, `collectBoundModelValues`, `importFormData`, type `ModelRecord`. Ils causent 7 tests en échec et des erreurs `tsc` ; les tableaux liés à un modèle, la soumission vers un modèle et l'import JSON/CSV ne fonctionnent donc pas tant qu'ils ne sont pas rétablis.
- `npm ci` / `vite build` n'ont pas pu être lancés (pas d'accès au registre npm dans l'environnement de travail) ; le bundle a été vérifié avec esbuild et Chromium.

## Révision : un seul label « ecran »
L'exemple n'utilise plus de champs de saisie : un unique label `ecran` reçoit la saisie (`ajouter`/`retirer`/`effacer`) et affiche le résultat quand on clique sur `=` (`evaluer "ecran" "ecran"`). Rien n'est calculé avant `=` ; en cas d'erreur, la saisie est conservée et un message s'affiche.

## Exemple à deux interfaces : `examples/chargement-bienvenue.berkios.json`
- Interface **Chargement** : une barre de progression (`layout.linearprogress`) dont le script avance de 2 % toutes les 100 ms ; à 100 %, `ouvrir "Bienvenue"`.
- Interface **Bienvenue** : message de bienvenue en circulation (`circuler "message"` toutes les 120 ms) et bouton « Recommencer » (retour à l'interface 1, la barre repart de 0).

Nouveautés BERKIOS CODE / Studio :
- `toutes les 100 ms` / `chaque 2 s` / `every 100 ms` : minuterie, active en aperçu tant que le composant est affiché (20 ms minimum).
- `si "Cible" >= 100 alors commande …` (comparateurs `= != < <= > >=`), `arreter` (stoppe la minuterie), `circuler "Cible"` (déplace le premier caractère à la fin).
- `quand chargement` fonctionne aussi dans les scripts et se relance à chaque affichage de l'interface.
- Les composants « Barre de progression » du catalogue sont désormais dessinés comme de vraies barres (valeur 0–100 lue/écrite par `set`, `increment`, `si`).
