# v0.7.209 — Commandes CLI de build multilingues

## Ajouté
- Alias français `berkios construire <fichier.bk>` et anglais `berkios build <file.bk>`.
- Le build écrit par défaut l'artefact compilé dans `dist/`.
- L'option `-o <chemin>` permet de choisir un chemin de sortie personnalisé ; les dossiers parents sont créés automatiquement.
- Les commandes `compiler` / `compile` et leurs comportements historiques restent inchangés.

## Vérification
- Tests du compilateur : 129/129 réussis.
- Test CLI dédié : vérifie `construire` et `build`, les deux langues et le chemin `-o`.
