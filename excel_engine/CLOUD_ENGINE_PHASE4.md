# BERKIOS Excel Cloud Engine — Phase 4 : intelligence du classeur

Cette phase fait évoluer l'analyse statique du classeur vers un inventaire plus exploitable avant toute génération PostgreSQL.

## Ajouts

- Version 2 du rapport `berkios-excel-cloud-analysis`.
- Sélection de plusieurs lignes candidates d'en-tête, avec score de confiance, afin de mieux distinguer les titres de tableaux.
- Détection de colonnes candidates à une clé primaire par sémantique et unicité des valeurs ; les candidats sans en-tête explicite restent à valider.
- Inventaire des références de formules inter-feuilles. Il s'agit d'une analyse statique, pas d'un moteur d'évaluation Excel.
- Détection des noms définis contenant `#REF!`.
- Recommandation PostgreSQL `TEXT` pour les identifiants, numéros, téléphones, références et champs secrets, afin de préserver les formats et les zéros initiaux.
- Les recommandations de types sont réutilisées par le générateur de mapping et le plan SQL.

## Sécurité des champs secrets

Le champ détecté comme mot de passe est signalé comme sensible et recommandé en `TEXT`, mais cela ne signifie pas qu'un mot de passe brut peut être stocké. L'application doit le transformer en empreinte cryptographique adaptée avant toute persistance. Le rapport et le plan ne doivent jamais afficher la valeur des cellules.

## Limites conservées

- Les macros VBA ne sont jamais exécutées pendant l'analyse.
- Les dépendances de formules sont partielles : les références complexes, fonctions volatiles, noms externes et références structurées nécessitent un analyseur de formules dédié.
- Les relations entre tables ne sont pas automatiquement appliquées à PostgreSQL à cette étape ; elles doivent faire l'objet d'une validation métier.
- Aucun provisionnement ni import réel n'est déclenché par `cloud:analyze` ou `cloud:plan`.

## Vérifications

Tests ciblés : `node --test tests/cloud/analyzer.test.mjs tests/cloud/cloud-engine.test.mjs`.
