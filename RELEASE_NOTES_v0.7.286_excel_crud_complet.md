# BERKIOS GRAPHIC v0.7.286 — Mode Excel : CRUD complet dans le classeur (doublons, ligne suivante)

## Problème
En mode Excel, le bouton « Ajouter » d'un formulaire (ex. ajouter un utilisateur) ne se comportait pas comme dans une application de gestion :
- aucun contrôle de **doublon** sur les champs d'identification (login, e-mail, matricule…) — seule la clé primaire déclarée était vérifiée ;
- le formulaire restait rempli après l'ajout et rien n'indiquait **où** la ligne avait été écrite ni quelle était la **suivante** ;
- le bouton « + » d'un tableau lié créait une ligne vide qui disparaissait aussitôt (une ligne de feuille vide met fin au bloc de données) ;
- les macros (BERKIOS CODE, issues du VBA) n'avaient aucune commande pour ajouter / chercher / modifier / supprimer une ligne d'une feuille ordinaire : seuls les « tableaux Excel » (ListObject) étaient gérés.

## Ce qui change

### 1. Formulaire « Valider le formulaire et enregistrer » (Studio, mode Excel)
1. Vérifie les champs (obligatoire, type, e-mail, liste de choix).
2. **Vérifie les doublons** : clé primaire, champs marqués *Valeur unique*, et — pour un modèle de comptes / personnes (Utilisateurs, Clients, Membres, Employés…) — les champs `login`, `username`, `identifiant`, `matricule`, `email`, `mail`, `courriel`. Casse, accents et espaces ignorés. Sans champ unique, seule une ligne **strictement identique** est refusée.
3. Écrit la ligne **sous la dernière ligne de données** (formules des colonnes non saisies recopiées, SOMME étendues, ligne « Total » repoussée).
4. Message : « Enregistrement ajouté à la ligne 4 de la feuille « Utilisateurs ». Prochaine ligne : 5. » ; le formulaire est **vidé** et le curseur revient sur le premier champ.
5. En cas de doublon ou de valeur invalide : rien n'est écrit, le message s'affiche sous le champ fautif et le curseur s'y place.
La modification (bouton ✎ d'une ligne) applique les mêmes contrôles (une ligne peut garder sa propre valeur).

### 2. Réglage « Valeur unique (sans doublon) » (Éditeur de modèle → champ)
`Auto` (défaut) / `Oui` / `Non`. S'applique aussi aux modèles SQLite et mémoire (champ `unique` du modèle).

### 3. Tableau lié : bouton « + »
Dans une feuille Excel, une ligne n'existe qu'une fois renseignée : le bouton explique quoi saisir (champs obligatoires) et place le curseur dans le formulaire au lieu de créer une ligne fantôme.

### 4. Sept commandes BERKIOS CODE « Classeur Excel » (feuille ordinaire, sans ListObject)
La ligne d'en-têtes donne les noms de colonnes (accents/casse ignorés ; lettre « B » ou numéro acceptés). Le résultat est placé en 2ᵉ argument.

| Commande | Rôle |
|---|---|
| `enregistrement-prochaine-ligne "Feuille" "$n"` | prochaine ligne libre (VBA : `End(xlUp).Row + 1`) |
| `enregistrement-compter "Feuille" "$n"` | nombre d'enregistrements |
| `enregistrement-chercher "Feuille" "$ligne" "Col" val [...]` | n° de ligne ou vide → **détection de doublon** |
| `enregistrement-ajouter "Feuille" "$ligne" "Col" val [...]` | écrit sous le dernier enregistrement |
| `enregistrement-ajouter-unique "Feuille" "$ligne" "ColUnique" val [...]` | idem, refuse si la 1ʳᵉ colonne existe déjà |
| `enregistrement-modifier "Feuille" ligne "Col" val [...]` | modifie la ligne |
| `enregistrement-supprimer "Feuille" ligne` | supprime (les lignes du dessous remontent, formules ajustées) |

Exemple (bouton « Ajouter un utilisateur ») :
```text
quand clic
  enregistrement-chercher "Utilisateurs" "$deja" "Login" "{Login}"
  si "$deja" != "" alors message "Ce login existe déjà (ligne {$deja})."
  si "$deja" != "" alors quitter
  enregistrement-ajouter "Utilisateurs" "$ligne" "Login" "{Login}" "Mot de passe" "{MotDePasse}"
  enregistrement-prochaine-ligne "Utilisateurs" "$suivante"
  message "Utilisateur ajouté (ligne {$ligne}). Prochaine ligne : {$suivante}"
  vider "Login" "MotDePasse"
```
Ces commandes fonctionnent aussi sur les feuilles dont les lignes de données contiennent des formules (feuilles « grille »), et étendent le tableau Excel (ListObject) qui couvre les données.

## Fichiers
- `excel_engine/src/sheet-records.mjs` : doublons (`uniqueFieldNames`, `findDuplicate`, `DuplicateError`), refus des lignes vides, trim, `sheetRecordInfo`, CRUD par feuille (`appendSheetRow`, `findSheetRow`, `updateSheetRow`, `deleteSheetRow`).
- `excel_engine/src/excel-script-host.mjs` : actions `record.*`.
- `studio/src/main.ts` : soumission du formulaire, `resetBoundModelForm`, `focusBoundModelField`, `FieldError`, `checkDeclaredUnique`, bouton « + » du tableau.
- `studio/src/model-designer.ts`, `studio/src/model/project.ts` : champ `unique`.
- `studio/src/model/component-script-commands.ts` : 7 commandes (catalogue : 386) ; `formation/08-cent-nouvelles-commandes.md` régénéré.
- `bridge/runtime/berkios_excel_host.dart`, `berkios_script.dart` : port Dart des 7 commandes (application Flutter exportée).

## Vérifications
- `node --test excel_engine/tests/sheet-records-crud.test.mjs` : 14 réussis (nouveau) ; `sheet-records.test.mjs` : 8 réussis.
- Studio : `model-records-integrity` 13/13, `component-script-commands` 186/186 (5 nouveaux tests dont le scénario « bouton Ajouter »). `tsc --noEmit` : aucune erreur nouvelle.
- Suites complètes : mêmes échecs qu'avant ce lot (Excel Engine 8, Studio 11 : COUNTIF/VLOOKUP, `window.prompt`, icônes du catalogue, etc.) — aucun nouveau.

## Limites (non masquées)
- **Dart non compilé ici** (aucun SDK Dart/Flutter) : le port Dart (`record.*`) et ses 3 tests (`excel_host_test.dart`) sont à exécuter chez vous (`cd bridge/runtime/dart_tests && dart pub get && dart test`). Version Dart plus simple : les plages `SOMME(D2:D10)` ne sont **pas** étendues automatiquement (les formules des colonnes non saisies sont recopiées).
- `node scripts/generate-dart-script-tables.mjs --check` signalait déjà un fichier Dart périmé avant ce lot (100 commandes métier v0.7.283 non portées) ; seules les 7 nouvelles commandes ont été ajoutées à la main dans `berkios_script.dart`.
- L'application Flutter exportée n'enregistre toujours pas le classeur entre deux lancements pour les modèles de formulaire (`classeur-enregistrer` : voir v0.7.262/263).
- Classeur réellement ouvert via Office.js : non couvert. Essai manuel dans l'application desktop et build Vite non exécutés.
- La détection automatique des doublons d'un modèle de personnes repose sur le nom du modèle/champ : pour tout autre cas, réglez « Valeur unique » sur `Oui`.
