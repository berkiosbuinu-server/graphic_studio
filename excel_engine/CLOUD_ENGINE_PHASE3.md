# BERKIOS Excel Cloud Engine — Phase 3 : importation initiale des données

Cette phase copie les lignes d'un classeur Excel vers les tables PostgreSQL créées en phase 2, en validant les données, en gardant la trace de chaque ligne et en pouvant reprendre après une interruption.

## Chaîne complète

```bash
cd excel_engine
npm run cloud:analyze -- ./classeur.xlsx --out ./classeur.cloud-analysis.json
npm run cloud:plan    -- ./classeur.cloud-analysis.json --tenant entreprise-001 --mapping mapping.json --out ./classeur.cloud-plan.json
# (provisionCloudSchema(pool, plan) : phase 2, côté serveur)

# 1. Simulation : aucune connexion, aucune écriture — doublons, données invalides, orphelins
npm run cloud:import -- ./classeur.xlsx --analysis ./classeur.cloud-analysis.json --plan ./classeur.cloud-plan.json --relations relations.json --dry-run

# 2. Importation réelle (nécessite le paquet `pg`, fourni par le serveur hôte)
DATABASE_URL=postgres://… npm run cloud:import -- ./classeur.xlsx --analysis … --plan … --relations relations.json
```

Le CLI écrit `classeur.xlsx.import-report.json` et un `.md` lisible. Codes de sortie : 0 terminé, 3 interrompu/échec de contrôle, 4 rejets avec `--strict`, 5 import déjà en cours.

Depuis le code serveur : `importExcelToPostgres(pool, plan, report, options)` (module `src/cloud/importer.mjs`).

## Ce qui est garanti

| Exigence | Mécanisme |
|---|---|
| **Préserver les identifiants** | Si la feuille a une clé (mapping `primaryKeyField` ou candidat détecté), sa valeur Excel devient la clé primaire PostgreSQL, telle quelle. Sinon un UUID est généré et relié à la ligne par la table de correspondance. |
| **Préserver les relations** | Relations déclarées (`relations.json`) : chaque référence est vérifiée contre les clés réellement importées du parent, **y compris en cascade** (une ligne rejetée retire sa clé et peut orpheliner ses enfants). Une fois l'import terminé, de vraies clés étrangères PostgreSQL sont posées. |
| **Doublons** | Même clé → la première ligne est conservée ; les suivantes sont rejetées : `DUPLICATE_ROW_IDENTICAL` (contenu identique) ou `DUPLICATE_KEY_CONFLICT` (contenu différent, avec renvoi à la première ligne). Clés quasi identiques (casse, accents, espaces) : avertissement `PRIMARY_KEY_NEAR_DUPLICATE`. Sans clé : avertissement `DUPLICATE_ROW_CONTENT` (ou rejet avec `--reject-identical-rows`). |
| **Données invalides** | `TYPE_MISMATCH`, `OUT_OF_RANGE`, `REQUIRED_VALUE_MISSING`, `PRIMARY_KEY_MISSING`, `CELL_ERROR` (#N/A, #REF!…), `ORPHAN_REFERENCE`. Une ligne invalide n'est jamais importée à moitié. Conversions tolérées mais signalées (`VALUE_COERCED`) : `12,5` → 12.5, `1.234,56`, `oui/non/vrai/faux`, `jj/mm/aaaa`. |
| **Rapport** | JSON + Markdown : lecture, rejets par motif et par ligne, avertissements, relations, contrôle de cohérence. Le journal complet (avec le contenu d'origine des lignes rejetées) est aussi dans `_berkios_import_issues`. |
| **Reprise** | Voir ci-dessous. |
| **Correspondance Excel ↔ PostgreSQL** | Table `_berkios_row_map` (`source_id`, `excel_sheet`, `excel_row`, `record_id`, `row_hash`, `run_id`, `workbook_sha256`). Écrite **dans la même transaction** que l'enregistrement : il n'existe jamais l'un sans l'autre. `createRowMapLookup` donne `byExcelRow` / `byRecordId`. |

## Reprise après interruption

- Les lignes sont écrites par lots (500 par défaut). Chaque lot = une transaction : enregistrements + correspondance + progression.
- Un arrêt brutal (kill -9, coupure réseau ou électrique) laisse donc uniquement des lots complets. **Relancer exactement la même commande** reprend après le dernier lot validé, dans la même exécution (`run_id`).
- La reprise n'est acceptée que si classeur (SHA-256), plan et options sont identiques (`RESUME_MISMATCH` sinon).
- Un verrou consultatif PostgreSQL empêche deux importations simultanées du même schéma (`IMPORT_IN_PROGRESS`) ; il tombe tout seul si le processus meurt.
- Rejouer une importation terminée ne fait rien et renvoie le même rapport (`alreadyCompleted`).

## Sécurité des données existantes

- Une clé déjà présente en base (non issue de cet import) est **rejetée** (`PRIMARY_KEY_EXISTS_IN_DATABASE`), jamais écrasée.
- Le classeur doit avoir le SHA-256 du rapport d'analyse (`STALE_ANALYSIS` sinon) : les numéros de ligne ne peuvent pas dériver.
- Le schéma doit avoir été provisionné (`SCHEMA_MISSING`). Les identifiants SQL passent par la même liste blanche qu'en phase 2 ; les valeurs sont toujours liées en paramètres.
- Un classeur *modifié* après une importation terminée n'est pas une importation initiale (`IMPORT_ALREADY_DONE`) : c'est le rôle de la synchronisation (phase suivante).

## Fichiers de configuration

`relations.json` — la cible est toujours la clé primaire (venant d'Excel) de la table parent :

```json
[
  { "from": { "source": "sheet_2_eleves", "field": "classe" },    "to": { "source": "sheet_1_classes" } },
  { "from": { "source": "sheet_3_notes",  "field": "matricule" }, "to": { "source": "sheet_2_eleves" } }
]
```

`--orphans warn` importe quand même les références orphelines (avec avertissement) et **ne pose pas** la clé étrangère correspondante.

Le rapport propose aussi des relations non déclarées (`relations.suggestions`) quand une colonne porte le nom de la clé d'une autre feuille et que ≥ 80 % de ses valeurs y existent. Elles ne sont jamais appliquées automatiquement.

## ⚠ Deux pièges du mapping

1. **Clé primaire avec doublons.** Si une colonne d'identifiant contient des doublons, l'analyseur ne la propose pas comme clé et la table reçoit un `id` généré : les doublons ne peuvent alors plus être rejetés. Le rapport ajoute une remarque (`GENERATED_KEY_WITH_REPEATED_IDENTIFIERS`) ; déclarez la colonne dans le mapping (`primaryKeyField`) pour activer la détection.
2. **Types inférés.** Une colonne numérique contenant une seule cellule texte est inférée `TEXT` par l'analyseur. Forcez le type dans le mapping (`"type": "NUMERIC"`) pour que les valeurs invalides soient rejetées au lieu d'être importées en texte. Les clés du mapping sont les identifiants de feuille (`sheet_1_classes`), pas les noms de feuille.

## Limites

- Les valeurs importées sont les valeurs **calculées** enregistrées dans le classeur ; les formules ne sont pas recréées en base. Une formule sans valeur enregistrée est importée vide (avertissement).
- Les dates sont lues par le lecteur Excel puis interprétées en UTC. Un nombre brut dans une colonne de dates n'est pas deviné comme numéro de série.
- Il n'y a pas d'option de remise à zéro : pour repartir de zéro après un mauvais mapping, supprimez le schéma et reprovisionnez (le plan est déterministe).
- Le rôle PostgreSQL utilisé doit pouvoir créer les tables `_berkios_*` du schéma.
- Pas encore de synchronisation bidirectionnelle, ni de WebSocket, ni de complément Excel : la correspondance et `row_hash` en sont les fondations.

## Vérifications effectuées

Voir `RELEASE_NOTES_v0.7.275_excel_cloud_engine_phase3.md`.
