# BERKIOS Excel Cloud Engine — commandes CLI

Les commandes `cloud:analyze`, `cloud:plan` et `cloud:import` forment un flux progressif. Les fichiers intermédiaires sont générés dans le dossier courant, sauf si un chemin explicite est donné.

## 1. Analyse du classeur

```powershell
npm run cloud:analyze -- FACTURE.xlsm --out mon-application-berkios.cloud-analysis.json
```

Le rapport indique les feuilles, tableaux candidats, champs, formules, macros inventoriées et diagnostics. `review_required` signifie que l'analyse est terminée mais que les choix détectés doivent être vérifiés.

## 2. Génération du plan

```powershell
npm run cloud:plan -- mon-application-berkios.cloud-analysis.json --tenant entreprise-001 --mapping mapping.json --out mon-application-berkios.cloud-plan.json
```

Si `mapping.json` n'existe pas, la commande crée automatiquement un mapping initial depuis le rapport (tables, champs, types estimés et clés candidates), puis génère le plan. **Ce mapping est un brouillon à contrôler** : confirmez les clés primaires, les types et les noms avant tout provisionnement réel. Si le mapping existe, il est lu et validé ; une erreur JSON ou une configuration invalide arrête la commande.

Le plan ne se connecte pas à PostgreSQL et ne crée aucune table.

## 3. Simulation d'importation

```powershell
npm run cloud:import -- FACTURE.xlsm --analysis mon-application-berkios.cloud-analysis.json --plan mon-application-berkios.cloud-plan.json --relations relations.json --dry-run
```

Si `relations.json` est absent, la commande crée un fichier initial `[]` (aucune relation déclarée). Le mode `--dry-run` lit et contrôle les lignes, les types, les doublons et les références sans connexion ni écriture en base. Consultez le rapport JSON/Markdown et les suggestions de relations avant un import réel.

Pour déclarer une relation, remplacez `[]` par un tableau JSON de relations conforme au format attendu par l'importeur. Ne lancez pas un import réel tant que le mapping, les clés et les relations n'ont pas été vérifiés.

## En cas d'erreur

- `ENOENT mapping.json` : avec cette version, un mapping absent est créé automatiquement.
- `ENOENT ...cloud-plan.json` : corrigez d'abord `cloud:plan`; l'import ne peut pas démarrer sans plan.
- `ENOENT relations.json` : avec cette version, le fichier est initialisé automatiquement à `[]`.
- `review_required` : ce n'est pas un échec technique ; cela demande une validation humaine du modèle détecté.
