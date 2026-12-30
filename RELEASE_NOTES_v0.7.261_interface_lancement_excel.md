# BERKIOS GRAPHIC v0.7.261 — Interface de lancement des applications importées d'Excel

## Fusion
Base v0.7.259 (impression PDF de feuille) + patch v0.7.260 (filtre des tableaux Excel importés), appliqué sans conflit (10/10 remplacements). Correction du patch : `excel-script-host.d.mts` ne déclarait pas `filterOfRange` (erreur `tsc` dans `main.ts`) ni `matchesFilterValue`.

## Cause
FACTURE AUTOMATISEE : `Workbook_Open` → `UserForm1.Show`. Depuis la v0.7.248, le Studio posait ACCUEIL sous le formulaire et l'ouvrait dans la pile modale. De plus, `Unload Me` (`interface-fermer`) sur un formulaire sans pile fermait toute l'application ; côté Flutter, l'écran de connexion était « l'interface principale » : fermer/retour y ramenaient toujours.

## Correctifs
- Studio (`openApp`) : l'interface de démarrage s'ouvre seule, aucune page empilée. Nouvelles fonctions `launcherInterfaceId`, `launcherHomeId`, `leaveLauncherTo` : naviguer vers une page (`aller`, `feuille-activer`) ou fermer (`Unload Me`) depuis l'interface de lancement mène à l'accueil (première page), sans empiler la connexion et sans fermer l'application. Un UserForm ouvert par un autre UserForm ou une page reste modal.
- Flutter (`bridge/generator.mjs`) : `homeInterfaceId` (= interface principale si c'est une page, sinon la première page) ; `close-interface`, `naviguer-retour`, bouton Retour, coquille (barre latérale / zone de contenu) utilisent l'accueil ; `_goHome()` redimensionne et recentre la fenêtre de bureau ; `workbookCommand` traite `form.close` et `sheet.activate`.
- Tests : `studio/tests/excel-browser-import.test.ts` (ancien test « vraie modale » remplacé), `bridge/tests/generator.test.mjs` (+1 test, 36/36).

## Limites (non masquées)
- Le classeur Excel n'est toujours pas embarqué dans l'application Flutter : les commandes de données (`cellule-*`, `table-*`) lèvent une erreur explicite. Le contrôle d'identifiant/mot de passe de UserForm1 (recherche dans le tableau UTILISATEUR de PARAMETRE) ne peut donc pas s'exécuter dans l'application Flutter compilée. Étape suivante : embarquer le classeur (feuilles + tableaux) et porter l'hôte `excel-script-host` en Dart.
- Non exécuté ici : compilation Dart/Flutter (SDK absent), `npm run typecheck` complet et import réel du .xlsm (dépendance `xlsx` non installable dans l'environnement). Vérifié : structure Dart (`checkDartStructure`), tests Node, `tsc` sans nouvelle erreur sur `main.ts`.
