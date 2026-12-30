# BERKIOS GRAPHIC v0.7.150 — Import Excel : une interface par feuille

## Changements
- L'import Excel (Studio web, Studio desktop et CLI) crée désormais **une interface par feuille** au lieu d'une unique page de synthèse ; la feuille d'accueil devient l'interface principale.
- Les feuilles de données deviennent des **modèles SQLite** (types, clé primaire, `seed`), avec tableau lié et formulaire de saisie fonctionnel (`data-create`). Les colonnes d'identifiant sont reliées par des **relations** entre modèles.
- Les tableaux de bord deviennent des cartes KPI liées aux modèles quand le calcul est exact ; sinon `⚠ à vérifier` et un diagnostic.
- Détection d'une formule suspecte du classeur source (ex. « Solde global » calculé comme *Nombre de clients − Total des dépôts*).
- CLI : `--frm formulaire.frm` convertit un UserForm exporté en interface modale (contrôles, positions, `Unload Me`, `frmX.Show`, écriture dans une feuille → `data-create`).
- Correctif : le CLI écrivait `targets: ["desktop","web"]` (plateforme invalide pour le bridge) et le schéma `1.2` ; il produit maintenant un projet `1.3`, mode `standalone`, cibles `web` + `windows`.
- `excelTranslation` conserve `sheetInterfaces`, `kpiMappings` et `assumptions`.

## Vérifications
- `node --test excel_engine/tests/*.test.mjs` : 29 réussis (16 nouveaux).
- Studio : 851 tests réussis ; `tsc --noEmit` sans nouvelle erreur.
- Projet généré depuis un classeur d'épargne : accepté par `parseProject` (Studio, 0 composant perdu) et `analyzeProject` (bridge, 0 erreur).
- Chaîne de conversion testée avec un module `xlsx` simulé (SheetJS non installable dans l'environnement de test) ; **à rejouer avec un vrai `npm install`**.

## Limites
- Les UserForms synthétiques des tests respectent le format d'export `.frm`, mais n'ont pas été comparés à un export réel complexe (MultiPage, listes `.frx`, contrôles ActiveX non gérés).
- L'import navigateur ne lit pas les `.frm` (CLI/desktop uniquement).
- Le KPI du Studio ne filtre pas : totaux par type, par période ou par client restent à relier.
- La logique VBA (numérotation, soldes, rapports) n'est pas traduite.
