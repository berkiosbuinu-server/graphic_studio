# BERKIOS GRAPHIC v0.7.248 — Liaison réelle du VBA et démarrage modal

## Cause du défaut constaté

L'importation par le Studio navigateur conservait les sources VBA dans `excelTranslation.macros`, mais ne passait pas ces sources au liant commun `bindVbaMacros`. Les événements des contrôles UserForm et les macros affectées aux dessins restaient donc des métadonnées non reliées au runtime. La correction précédente agissait surtout sur l'importeur desktop et ne corrigeait pas le chemin réellement utilisé par l'importation navigateur.

## Correctifs

- Le chemin navigateur transmet maintenant `content` comme `source` au liant commun VBA → BERKIOS CODE.
- `bindVbaMacros` attache les procédures aux contrôles UserForm, aux interfaces et aux dessins Excel ; les liaisons et diagnostics sont conservés dans `excelTranslation.componentCode`.
- Les macros non traduites restent signalées et ne sont pas exécutées comme VBA natif.
- Quand `mainInterfaceId` désigne un UserForm modal, `openApp()` démarre maintenant sur une page visible sous-jacente puis ouvre le formulaire dans la pile modale. La fermeture du formulaire retrouve l'interface précédente.
- Ajout de la déclaration TypeScript du liant commun.

## Vérification du classeur FACTURE AUTOMATISEE.xlsm

Audit de structure effectué sans exécuter les macros :
- 5 feuilles : ACCUEIL, STOCK, VENTE, FACTURE et PARAMETRE.
- Les données de PARAMETRE comprennent un tableau de comptes avec noms d'utilisateurs et valeurs de mot de passe ; ces cellules sont conservées comme données de feuille, sans recopier les secrets dans les journaux.
- VENTE contient les en-têtes B9:J9, les ventes B10:J13 et deux cellules de filtre vides G6 et I6.
- 9 noms définis du classeur pointent vers `#REF!` ; ils sont à réparer/remapper pour les listes qui les utilisent.
- Les cinq feuilles sont marquées visibles dans le fichier analysé par openpyxl. L'état de visibilité ne doit donc pas être forcé à `veryHidden` par l'importeur.

## Tests exécutés

- `tsc --noEmit` dans `studio/` : réussi.
- `node --experimental-strip-types --test studio/tests/excel-browser-import.test.ts` : 10/10 réussis.
- `node --experimental-strip-types --test excel_engine/tests/vba-component-code.test.mjs excel_engine/tests/userform-parser.test.mjs excel_engine/tests/navigation-mode.test.mjs excel_engine/tests/sheet-layout.test.mjs` : 18/18 réussis.

## Limites non masquées

L'exécution intégrale de l'importeur XLSM n'a pas été possible dans cet environnement : l'installation de la dépendance `xlsx` a expiré et la lecture complète de `vbaProject.bin` n'a donc pas été rejouée ici. Le classeur et ses macros n'ont jamais été exécutés. Cette version corrige le raccordement du chemin navigateur, mais l'authentification, chaque macro et chaque contrôle doivent encore être validés sur le poste Windows avec l'import réel. Les neuf noms `#REF!` nécessitent également un remappage explicite.
