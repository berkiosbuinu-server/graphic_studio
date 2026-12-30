# BERKIOS GRAPHIC v0.5.32 — fiabilisation

Version de correctifs issue d’un audit de l’archive v0.5.31. Aucune fonctionnalité nouvelle.

## Correctifs

- **Version de l’application** : l’expression régulière de `appVersion` (`studio/src/model/project.ts`) contenait des antislash doublés et ne correspondait jamais ; la version était toujours remplacée par « 1.0.0 ». Corrigé, avec test de non-régression (point signalé en v0.5.30).
- **Catalogue de composants** : 9 noms contenaient des titres de section collés par l’extraction du PDF (par exemple « … 2. Affichage de données & Tableaux avancés (26 à 65) »). Noms nettoyés ; le catalogue compte toujours 250 entrées uniques. Les doublons fonctionnels éventuels sont conservés en attendant une décision.
- **Limites d’édition** : les valeurs de démonstration du backend (Free 30, Pro 250 composants) différaient de celles du Studio (Free 12, Pro 100). Le backend reprend celles du Studio ; un test échoue désormais si elles divergent.
- **Versions** : README principal (titre resté en v0.5.27), README du Bridge (v0.2.0 au lieu de 0.3.0), README et journal de démarrage du backend (v0.5.14 au lieu de 0.5.16), manifeste Office (0.4.0.0), titre de `examples/INDEX.md`.
- **Documentation** : section « Limites connues » et tableau de feuille de route du README réécrits pour refléter l’état réel (les builds Windows et Android existent ; les actions de boutons sont livrées depuis la v0.5.x). Ajout de `RELEASE_NOTES_v0.5.29.md`, qui manquait.

## Ajouts d’outillage

- `scripts/check-consistency.mjs` : vérifie que `VERSION.txt`, le Studio, le README, le CHANGELOG, les notes de version, les composants (Bridge, backend) et le manifeste Office annoncent des versions cohérentes. Lancé sur l’archive v0.5.31, il détecte 6 incohérences.
- `.github/workflows/ci.yml` : tests du compilateur et du Bridge sous Linux **et Windows**, tests, vérification TypeScript et build du Studio, contrôle de cohérence.
- `.gitignore` : ajoute les projets générés (`bridge/output/`), les bases SQLite du backend, les fichiers `.env` et les fichiers système.

## Non fait (volontairement)

- **Pas de `LICENSE`** : le choix de la licence et du titulaire des droits vous revient.
- **Pas de `package-lock.json`** : il doit être généré par `npm install` avec accès au réseau. Une fois créé et versionné, remplacez `npm install` par `npm ci` dans la CI.

## Validation

- Tests automatisés : compilateur 49/49, Bridge 9/9, Studio 88/88 (2 tests ajoutés).
- **Non validé :** `tsc`/`vite build` (pas de `npm install` possible dans l’environnement de préparation), exécution de la CI, `flutter analyze`/`flutter build`, exécution sous Windows, Excel réel.
