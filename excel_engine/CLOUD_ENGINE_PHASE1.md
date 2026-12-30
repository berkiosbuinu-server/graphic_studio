# BERKIOS Excel Cloud Engine — Phase 1 : analyse du classeur

Cette première brique produit un rapport JSON d'analyse sans modifier le classeur et sans contacter de serveur.

## Commande

Depuis `excel_engine/` :

```bash
npm install
npm run cloud:analyze -- ../chemin/gestion-scolaire.xlsm --out ./rapport-cloud.json
```

Le rapport décrit les feuilles, états (visible/masquée), plages utilisées, formules, noms définis, présence du projet VBA, empreinte SHA-256 et tables candidates (en-têtes, champs, types observés, nullabilité, unicité et candidats de clé primaire).

## Règle de sécurité et de migration

- Le fichier Excel maître n'est jamais modifié.
- Aucune macro VBA n'est exécutée.
- Aucune donnée n'est envoyée à PostgreSQL dans cette phase.
- La détection des tables est une proposition heuristique : les correspondances et clés doivent être validées avant toute génération SQL.
- Les formules sont inventoriées, pas recalculées ni déplacées vers le serveur.

## Suite

Après validation du rapport sur un vrai classeur pilote, la phase 2 ajoutera un manifeste de mapping validé, puis la génération PostgreSQL/API. La synchronisation ne doit pas être activée avant validation des clés, des règles de concurrence et de l'idempotence.
