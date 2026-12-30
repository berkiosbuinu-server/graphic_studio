# v0.7.194 — Commandes de gestion de projet et de build

## Ajouté
22 commandes système (registre du Bridge, 4 langues, permissions dédiées) : `version-actuelle`, `version-incrementer`, `build-configurer`,
`variable-environnement-lire/-lister/-ajouter/-modifier/-editer/-supprimer`, `feature-flag-verifier/-activer/-desactiver/-lister`, `asset-charger`,
`arbre-dependance`, `dependance-verifier`, `paquet-installer`, `paquet-mettre-a-jour`, `signer-application`, `publier-application`,
`changelog-generer`, `migration-schema`.

Référence complète : `docs/COMMANDES_PROJET_BUILD.md`.

## Points de conception
- Les variables d'environnement se lisent **et** s'écrivent (ajouter, modifier, éditer = ajouter-ou-modifier, supprimer) dans `.env` / `.env.<profil>`, valeurs sensibles masquées.
- Rien n'est exécuté : l'installation de paquets, la publication en boutique et les migrations SQL passent par des adaptateurs de l'hôte (`packageManager`, `publisher`, `db`, `git`), comme `db`/`media`/`storage` depuis la v0.7.176.
- `publier-application` est en **simulation par défaut** ; la publication réelle exige signature valide et inchangée, entrée de changelog, adaptateur et, en production, une confirmation explicite.
- Nouvelles permissions : `project.read`, `project.write`, `project.env.read`, `project.env.write`, `package.install`, `app.sign`, `app.publish`, `sql.migrate` (équivaut à du SQL libre).

## Fichiers
`bridge/project-build-commands.mjs` (nouveau), `bridge/system-commands-extra.mjs` et `bridge/system-command-registry.mjs` (branchement), `compiler/src/system-command-registry.json` (resynchronisé : 238 commandes), `bridge/tests/project-build-commands.test.mjs` (24 tests).

## Vérification
- Bridge : 235/235 (dont 24 nouveaux) ; compilateur : 124/124. Le test de dénombrement `system-commands-extra.test.mjs` passe de 157/216 à 179/238 commandes.
- Les migrations sont testées sur une vraie base `node:sqlite` ; l'installation de paquets et la publication sont testées avec des adaptateurs simulés — **aucun registre npm ni boutique réels n'ont été contactés**.
- `scripts/check-consistency.mjs` : les 6 écarts de numéros de version présents dans l'archive d'origine (README, studio, bridge, office-addin…) sont résolus ; tout est aligné sur 0.7.194 (voir `CHANGELOG.md`). `scripts/sync-version.mjs` propage désormais `VERSION.txt` aux fichiers qui répètent la version.
