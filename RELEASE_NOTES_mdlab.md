# mdLab — bibliothèque Markdown et lecteur de fichiers `.md`

## Ajouté
- `mdlab/` : moteur JavaScript sans dépendance (ESM + bundle navigateur `dist/mdlab.js`, 115 Ko, 77 exports) — **lecture** (analyse CommonMark + GFM : tableaux, tâches, barré, notes, alertes, liens automatiques, front matter YAML), **écriture** (`stringify`, fichiers Node avec BOM et fins de ligne conservés, encodages UTF-8/UTF-16/windows-1252), **génération** (générateur fluide `md()`, `generate(objet JSON)`, sommaire automatique, CSV → tableau), **mise en forme** (`format`, idempotente, 12 options), rendu HTML assaini, page HTML autonome, coloration de code, outils (plan, sommaire, liens, statistiques, cases à cocher, lint, transformations d'AST) et `MdSession` (actions fr/en prêtes pour une commande native).
- `examples/application/markdown/` : **lecteur Markdown** autonome (plan, recherche, thèmes, modes Lecture/Source/Double, fichiers et dossiers multiples avec liens et images relatifs, outils, impression, export HTML).
- `libraries-repo/docs/mdlab.md` (référence), `mdlab/README.md`, `examples/application/markdown/README.md`.

## Vérification
- `node --test mdlab/tests/mdlab.test.mjs` : **46 tests réussis** (analyse, sécurité, front matter, mise en forme, génération, outils, session, encodages, fichiers Node, robustesse sur entrées pathologiques, parité du bundle avec les sources).
- Les **579 fichiers `.md` du projet** : mise en forme idempotente et HTML identique avant/après, 0 erreur (≈ 2 s au total).
- Comparaison avec `markdown-it` (CommonMark) : 579 fichiers → 576 identiques, les 3 écarts expliqués (deux espaces avant `<pre>`, une case à cocher que `markdown-it` n'a pas) ; 182 cas limites → 167 identiques (écarts : encodage `%xx` des adresses, entités nommées rares, liens automatiques GFM).
- Deux défauts trouvés et corrigés grâce à ces comparaisons (définition de lien mal acceptée, lettres accentuées perdues dans la classe de langage) ; un troisième par le test du navigateur (coloration des langages sans commentaire de bloc).
- Lecteur : 47 vérifications automatisées dans **Chromium** (Playwright) : ouverture, plan, recherche, cases à cocher, modes, thèmes, outils, export, rechargement, multi-fichiers avec images et liens relatifs, windows-1252, collage assaini, mobile. Aucune erreur console. Test fourni : `python3 mdlab/tests/lecteur-browser.py` (nécessite Playwright et Chromium ; non lancé par la CI).

## Limites explicites
- **Non branché à BERKIOS CODE, au Studio, au Bridge ni au protocole** : pas de `mdlab.bkl`, pas de commande native `md` (modèle : `pdflab` — `scripts/build-bibliotheque-pdflab.mjs`, commande native `pdf`). Aucun fichier existant du moteur, du Studio, du Bridge ou du protocole n'est modifié ; les tests de `mdlab` ne sont pas ajoutés à `.github/workflows/ci.yml`.
- Pas du CommonMark intégral (entités nommées limitées à ~70, `~simple~` non barré, continuation paresseuse approchée) ; pas de formules, d'émojis `:code:`, de listes de définitions ; YAML sans ancres.
- Lecteur testé dans Chromium seulement (pas Firefox ni Safari) ; « Enregistrer » télécharge un fichier au lieu d'écrire en place.
