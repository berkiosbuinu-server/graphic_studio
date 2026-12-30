# comptaLib — bibliothèque de comptabilité

## Ajouté
- `libraries-repo/comptalib/` : bibliothèque native (même structure que `kpartage`) — `src/` (moteur, outils, commandes), `test/`, `scripts/` (manifeste et documentation générés), `comptalib.manifest.json`, `COMMANDES.md`, `README.md`.
- 37 commandes `compta-*` : plan comptable, journaux, exercices et clôture, écritures (saisie, brouillon, validation, extourne), lettrage, états (grand livre, balance, journal, solde, résultat, bilan, contrôle d'intégrité), TVA, amortissements, générateurs d'écritures (facture/avoir, règlement, paie, dotation), sauvegarde JSON et export CSV.
- Référence ajoutée dans `libraries-repo/README.md`.

## Vérification
- `comptalib` : 33 tests (`cd libraries-repo/comptalib && npm test`), dont arrondis, équilibre, numérotation continue, immuabilité, verrouillage, clôture + à-nouveaux (sans double compte), import corrompu refusé, grands montants (> 2^53), CSV, amortissements (somme exacte de la base).
- `libraries-repo` : 4 tests inchangés, réussis. Aucun fichier existant du moteur, du Studio ou du Bridge n'est modifié (seul `libraries-repo/README.md` reçoit un paragraphe).

## Limites explicites
- **Non branché au Bridge** : pas d'adaptateur `bridge/comptalib-commands.mjs` ni d'entrée dans `compiler/src/system-command-registry.json` (modèle : `bridge/kpartage-commands.mjs`).
- Le plan SYSCOHADA est un extrait simplifié, non validé par un expert-comptable ; le bilan est « par signe de solde », pas la présentation officielle.
- Pas de multi-devises, d'analytique (classe 9), de rapprochement bancaire ni d'affectation automatique du résultat.
- Le livre est en mémoire : la persistance passe par `compta-exporter` / `compta-importer`.
- Libellés des commandes en français et anglais seulement.
