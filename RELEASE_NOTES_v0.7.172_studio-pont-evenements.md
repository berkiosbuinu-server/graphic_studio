# v0.7.172 — Le Studio déclenche le pont événements Excel

## Problème (limite de v0.7.171)
`runWidgetEvents` n'appelait pas `handleComponentEvent`, et le modèle du Studio ne conservait pas `events` / `procedures` : un projet importé perdait ses événements au premier `parseProject`.

## Modèle (`studio/src/model/`)
- `project.ts` : `BerkiosProject.events` et `.procedures` ; `parseProject` les conserve (seuls les objets sont gardés ; champ absent si vide, donc aucun changement pour les projets existants).
- `project-folder.ts` : `events` et `procedures` écrits dans `excel/events.json` et `excel/procedures.json` (projet modulaire), relus par `assembleProject`.

## Studio (`studio/src/main.ts`)
- `runExcelEventBridge` : appelé par `runWidgetEvents` pour `click` et `change`, il appelle `handleComponentEvent`.
- Les messages `ui-message` s'affichent en toast ; les propriétés modifiées (`ui-set-property`) redessinent l'aperçu ; le projet est marqué modifié et sauvegardé seulement si un événement a réellement été exécuté.
- Garde-fous : uniquement en aperçu, avec un classeur importé, hors Office.js (Excel reste alors la source de vérité), et seulement si le projet a des événements.
- Un événement encore « à valider » n'est pas exécuté ; un avertissement unique par événement est affiché.
- Aucune valeur n'est transmise au pont : le gestionnaire existant a déjà écrit la cellule liée, le pont ne fait que déclencher `ui.change` (pas de double écriture). L'appel est différé d'un micro-cycle pour que l'événement voie la cellule à jour.

## Nouveaux fichiers
- `excel_engine/src/component-event-bridge.d.mts` : types du pont.
- `studio/tests/excel-event-bridge-studio.test.ts` : 8 tests (conservation dans le modèle et le dossier, clic exécuté après rechargement, événement non validé inerte, `ui.change` sans réécriture, câblage de `main.ts`).

## Vérification
- Studio : 875 tests, 872 réussis. Les 3 échecs (contrats de modules, `module-contracts.test.ts`) existaient déjà : `project.ts` ne porte pas encore `contract` / `ModuleContract` (v0.7.167).
- `excel_engine` : 316/316.
- `tsc` : mêmes 9 erreurs qu'avant, aucune nouvelle.
- Non vérifié : un clic réel dans un navigateur (`vite`/npm indisponibles dans cet environnement).

## Limites
- `sheet.change` n'est pas déclenché par une saisie faite dans le Studio : l'écriture passe par `setImportedExcelCell`, pas par le pont.
- `convertExcelFileInBrowser` (import navigateur) ne produit pas encore `events` : seuls les projets issus de `excel_engine` (CLI/desktop) en ont.
- L'activation d'un événement (statut `enabled`) n'a pas encore d'écran dans le Studio.
