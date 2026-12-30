# BERKIOS GRAPHIC v0.7.80 — bibliothèque `datetime` (date et heure)

Base : v0.7.79 (bibliothèques BERKIOS CODE). Aucun changement du Studio, du Bridge ni du runtime : une bibliothèque n'est qu'un fichier `.bkl`.

## Ajouts
- **Bibliothèque `datetime` 1.0.0** (`libraries-repo/libraries/datetime.bkl`, référence `libraries-repo/docs/datetime.md`) : 13 commandes, chacune en français, anglais, espagnol et swahili.
  - Moment présent : `date-et-heure`, `heure-courte`, `jour-actuel`.
  - Formats : `date-courte` (JJ/MM/AAAA), `date-iso` (AAAA-MM-JJ).
  - Dates relatives et écarts : `dans-jours`, `dans-mois`, `jours-restants`, `jours-ecoules`, `est-passee`.
  - Durées : `formater-duree` (secondes → HH:MM:SS), chronomètre `chrono-demarrer` / `chrono-lire` (mémorisé avec `stocker`).
- Permission déclarée : `stockage` (chronomètre uniquement). Aucun conflit de nom avec les commandes intégrées ni avec `systeme`.
- **Exemple** `examples/bibliotheques/02-echeances-datetime.berkios.json` : heure et jour au démarrage, échéance à 30 jours, jours restants, résumé copié (`copier-valeur` de `systeme`), chronomètre.
- Dépôt `berkios-code` : le catalogue contient désormais `datetime` et `systeme` ; publier avec l'étiquette `v1.1.0` (voir `docs/PUBLIER_SUR_GITHUB.md`, §6).

## Limites connues
- **Traductions espagnole et swahilie** des noms de commandes écrites sans relecture par des locuteurs natifs : à relire avant diffusion large.
- « aujourd'hui » et « maintenant » suivent l'horloge locale de l'appareil. Les durées négatives ne sont pas prises en charge par `formater-duree`.
- Les variables internes `$dt…` sont réservées aux macros.
- Le Dart n'a pas été compilé ; toutes les commandes intégrées utilisées existent dans la table du runtime Dart et la génération du projet de l'exemple se fait sans avertissement.

## Tests
- `studio/tests/library-datetime.test.ts` (11) : validation, permissions, absence de conflit, comportement de chaque famille de commandes (dates calculées par rapport au jour courant, durées limites, chronomètre, noms en 4 langues).
- `studio/tests/example-bibliotheques.test.ts` : exemple 02 exécuté (chargement, calcul, copie, chronomètre).
- Bridge : catalogue de release à deux bibliothèques installées de bout en bout.
