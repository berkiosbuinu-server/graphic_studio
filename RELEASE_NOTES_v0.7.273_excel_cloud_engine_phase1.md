# v0.7.273 — BERKIOS Excel Cloud Engine, phase 1

## Ajouts
- Ajout de `excel_engine/src/cloud/analyzer.mjs` pour inventorier un classeur Excel avant hébergement collaboratif.
- Détection des feuilles visibles/masquées, plages utilisées, formules, noms définis, colonnes et tables candidates.
- Inférence indicative des types, nullabilité, unicité et candidats de clés primaires.
- Empreinte SHA-256 du classeur source pour identifier précisément la version analysée.
- Diagnostic de préparation et avertissements pour les clés manquantes et les noms de champs ambigus.
- CLI `npm run cloud:analyze` et documentation de la phase 1.

## Sécurité et limites
- Aucun code VBA n'est exécuté.
- Le classeur maître n'est pas modifié.
- Aucun appel réseau, aucune création de base PostgreSQL et aucune synchronisation ne sont activés.
- Les tables détectées sont des propositions heuristiques à valider par le développeur.

## Vérification
- Tests unitaires de l'analyseur : 2/2 réussis.
- Vérification syntaxique Node.js des nouveaux modules : réussie.
- L'analyse sur de vrais classeurs XLSX/XLSM reste à effectuer avec la dépendance `xlsx` installée dans `excel_engine/`.
- Campagne de régression Excel complète lancée : 382 tests réussis, 10 échecs liés à l'environnement incomplet (dépendance `cfb` absente et chargement d'un fichier TypeScript `.ts` non pris en charge directement par Node 22.16.0). Ces échecs ne sont pas attribués à l'analyseur ; la suite complète devra être relancée après installation des dépendances et avec la version/runtime attendu par le projet.
