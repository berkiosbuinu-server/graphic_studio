# golib — chemins « pathlib » pour BERKIOS CODE

## Ce qui est ajouté
1. **Moteur** `studio/src/model/path-engine.ts` (module pur, sans DOM ni disque) : `PurePath` (POSIX et Windows) et fonctions `os.path` (`normpath`, `abspath`, `relpath`, `commonpath`, `splitext`, `split`), règles de CPython 3.12.
2. **37 commandes intégrées**, catégorie « Chemins » (français + alias `pathlib-*`), dans `component-script-commands.ts`. Catalogue : 521 → **558 commandes**.
3. **Bibliothèque `golib` 1.0.0** (`libraries-repo/libraries/golib.bkl`) : les mêmes 37 commandes sous leur nom Python (`name`, `stem`, `joinpath`, `with_suffix`, `relative_to`, `match`, `normpath`…), et en français, espagnol, swahili. Aucune permission. Référence : `libraries-repo/docs/golib.md`.
4. Outils : `scripts/gen-path-reference.py` (vecteurs CPython), `scripts/build-golib.py` (génère le `.bkl`).

## Fichiers ajoutés ou modifiés
Ajoutés : `studio/src/model/path-engine.ts`, `studio/tests/path-engine.test.ts`, `studio/tests/library-golib.test.ts`, `studio/tests/fixtures/path-engine-reference.json`, `libraries-repo/libraries/golib.bkl`, `libraries-repo/docs/golib.md`, `scripts/gen-path-reference.py`, `scripts/build-golib.py`, `RELEASE_NOTES_golib.md`.
Modifiés : `studio/src/model/component-script-commands.ts`, `studio/tests/component-script-commands.test.ts` (558 commandes, catégorie « Chemins »), `scripts/generate-commands-doc.mjs`, `formation/08-cent-nouvelles-commandes.md` (régénéré), `libraries-repo/README.md`, `docs/LIBRARIES.md`, `CHANGELOG.md`.

## Vérification
- `path-engine.test.ts` : 6 tests ; le moteur est identique à CPython 3.12.3 sur 2 405 opérations et les propriétés de 73 chemins (POSIX + Windows).
- `library-golib.test.ts` : 8 tests (validité, aucun conflit de nom, noms en 4 langues, résultats pathlib, chemins Windows, style/cwd, erreurs).
- Suite Studio : 1187 tests, 1176 réussis ; les 11 échecs restants sont préexistants (mêmes échecs sur l'archive d'origine v0.7.295, qui en compte 1173 dont 11 en échec).
- `libraries-repo` : 4 tests, `build-release` construit 12 bibliothèques dont golib.

## Limites explicites
- **Lexical uniquement** : pas de `exists`, `is_file`, `read_text`, `write_text`, `mkdir`, `iterdir`, `glob`. Ces opérations restent dans la bibliothèque `fichiers` ; une macro de bibliothèque ne peut pas appeler une autre bibliothèque.
- **Le port Dart n'est pas fait** : les commandes fonctionnent dans l'aperçu du Studio, pas encore dans l'application Flutter générée (Dart non compilable ici ; `scripts/generate-dart-script-tables.mjs` non régénéré).
- `full_match` suit Python 3.13 et n'a pas été comparé à CPython 3.13 (absent) : cas écrits à la main.
- Dans un texte BERKIOS CODE, les antislash s'écrivent doublés (`"C:\\Users"`).
- `joinpath` / `commonpath` de la bibliothèque : 8 chemins au plus (limite de 9 arguments des macros).
- Traductions espagnoles et swahilies non relues par des locuteurs natifs.
- `VERSION.txt` et les numéros de version des paquets ne sont pas modifiés.
