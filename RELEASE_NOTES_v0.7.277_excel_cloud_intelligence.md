# BERKIOS GRAPHIC v0.7.277 — Excel Cloud Intelligence Engine

## Analyse du classeur

- Rapport `berkios-excel-cloud-analysis` version 2.
- Sélection multi-candidats des lignes d'en-tête avec score de confiance pour limiter les faux tableaux sur les feuilles de facture et tableaux de bord.
- Détection des clés candidates par en-tête sémantique et unicité. Les colonnes uniques sans en-tête d'identifiant restent soumises à validation, particulièrement pour les petits tableaux.
- Inventaire des références de formules inter-feuilles (analyse statique, sans exécution).
- Détection des noms définis cassés (`#REF!`).

## Mapping PostgreSQL et protection des données

- Recommandations `TEXT` pour numéros, références, téléphones, codes, identifiants et champs de mot de passe afin de préserver les zéros initiaux et formats.
- Les champs sensibles sont identifiés dans le plan SQL.
- L'importateur bloque les valeurs sensibles non transformées et ne les reproduit pas dans les rapports d'importation. Un traitement cryptographique applicatif doit être configuré avant toute persistance de ces valeurs.
- Le plan SQL et son empreinte tiennent compte du caractère sensible des champs.

## Tests

- 31 tests Cloud exécutés : 22 réussis, 0 échec, 9 ignorés car aucun PostgreSQL de test n'était disponible sur `127.0.0.1:54329`.
- Les 9 tests ignorés sont les tests d'intégration PostgreSQL ; les tests unitaires et dry-run concernés passent.
- L'installation des dépendances npm a expiré dans cet environnement. L'exécution réelle de `FACTURE.xlsm` avec SheetJS et la suite complète de l'Excel Engine restent donc à valider sur une machine disposant des dépendances.

## Commandes de vérification

```bash
cd excel_engine
node --test tests/cloud/*.test.mjs
npm install
npm run cloud:analyze -- FACTURE.xlsm --out FACTURE.cloud-analysis.json
npm run cloud:plan -- FACTURE.cloud-analysis.json --tenant entreprise-001 --mapping mapping.json --out FACTURE.cloud-plan.json
npm run cloud:import -- FACTURE.xlsm --analysis FACTURE.cloud-analysis.json --plan FACTURE.cloud-plan.json --relations relations.json --dry-run
```

Aucun import réel ni provisionnement PostgreSQL n'est exécuté automatiquement.
