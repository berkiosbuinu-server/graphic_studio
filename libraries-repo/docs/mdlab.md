# Bibliothèque `mdlab` — fichiers Markdown par le code

Moteur JavaScript pur (ESM, aucune dépendance) dans `mdlab/` : analyse CommonMark + extensions GFM, rendu HTML assaini, **mise en forme** (réécriture normalisée), **génération** (générateur fluide ou objet JSON), lecture/écriture de fichiers (Node et navigateur), outils d'analyse. L'application `examples/application/markdown/` (lecteur) l'utilise.

> **Pas encore branchée à BERKIOS CODE** : il n'y a ni `mdlab.bkl` ni commande native `md` (voir « Limites »). `MdSession` est prête pour ce branchement, sur le modèle de `PdfSession` / commande `pdf`.

## Utilisation
- Navigateur : `<script src="mdlab.js"></script>` → `window.mdLab` (`mdlab/dist/mdlab.js`, 115 Ko).
- Node / modules : `import * as md from "mdlab/dist/mdlab.mjs"` ; fichiers : `import { readMarkdown, … } from "mdlab/src/node.mjs"`.
- Régénérer le bundle : `node mdlab/tools/build-bundle.mjs`, puis recopier `mdlab/dist/mdlab.js` dans `examples/application/markdown/`.

## Ce qui est pris en charge
Titres ATX et Setext, paragraphes, sauts de ligne, citations, **alertes** (`> [!NOTE]`, TIP, IMPORTANT, WARNING, CAUTION), listes (ordonnées, imbriquées, serrées/espacées), **listes de tâches**, code indenté et encadré (``` et ~~~, info), lignes horizontales, HTML brut, références de liens, **notes de bas de page**, **tableaux** (alignements), emphase (règles CommonMark), `~~barré~~`, code en ligne, liens, images, liens automatiques (`<url>`, adresses brutes `https://…` et `www.…`), échappements, entités, **front matter YAML** (sous-ensemble : objets, listes, scalaires, `[a, b]`, `{a: 1}`, blocs `|` et `>`).

## Lecture
| Fonction | Rôle |
|---|---|
| `parse(texte, {frontMatter})` | texte → AST (`root`, `heading`, `paragraph`, `list`, `table`, `code`, `link`…) |
| `parseInline(texte)` | Markdown en ligne → nœuds |
| `toHtml(texte ou AST, options)` | HTML. Options : `html` (`"safe"` par défaut, `"escape"`, `"strip"`, `"allow"`), `headingIds`, `idPrefix`, `breaks`, `highlight`, `linkTarget`, `interactiveTasks`, `alertTitles`, `unsafeUrls` |
| `htmlDocument(texte ou AST, options)` | page HTML complète (CSS incluse, clair/sombre automatique) |
| `markdownToHtml`, `readDocument` | raccourcis |
| `splitFrontMatter`, `parseYaml` | front matter et YAML |
| `decodeText(octets)` | UTF-8, BOM UTF-8/UTF-16, repli windows-1252 |
| `readFileAsText(File)` | lecture d'un fichier du navigateur |
| `readMarkdown(chemin)` *(Node)* | `{ text, ast, frontMatter, eol, bom, encoding }` |

## Écriture et mise en forme
| Fonction | Rôle |
|---|---|
| `format(texte, options)` | analyse puis réécriture normalisée |
| `stringify(AST, options)` | AST → Markdown |
| `writeMarkdown(chemin, texte, {eol, bom})` *(Node)* | écrit en UTF-8, crée les dossiers |
| `formatFile(chemin, {check})` *(Node)* | met en forme sur place en conservant BOM et fins de ligne |
| `updateFrontMatter(texte, patch)`, `updateFileFrontMatter` | modifie le front matter (`undefined` supprime une clé) |
| `downloadMarkdown`, `downloadHtml`, `printHtml`, `openHtml` *(navigateur)* | enregistrer, imprimer |

Options de `format` / `stringify` : `bullet` (`-` `*` `+`), `ordered` (`increment` ou `one`), `emphasis` (`*` `_`), `strong` (`**` `__`), `fence` (`` ` `` ou `~`), `rule`, `wrap` (largeur de repli, 0 = aucun), `hardBreak` (`backslash` ou `spaces`), `tableAlign`, `normalizeFrontMatter`, `finalNewline`, `eol`.
La mise en forme est **sûre** : sur les 579 fichiers `.md` du projet, le résultat est idempotent (`format(format(x)) === format(x)`) et le HTML produit est identique avant et après.
Elle **change l'écriture, pas le sens** : Setext → ATX, `*`/`+` → `-`, `1)` → `1.`, code indenté → code encadré, entités décodées (`&copy;` → ©), liens par référence → liens en ligne (les définitions restent), tableaux alignés.

## Génération
```js
md.md()                                 // ou new md.MdBuilder()
  .frontMatter({ title: "Rapport" })
  .h1("Rapport").p("Un **texte** avec `code`.")
  .toc({ min: 2, max: 3 })              // sommaire automatique
  .h2("Données").table(["Nom", "Qté"], [["Clavier", 2]], { align: ["left", "right"] })
  .tasks(["[x] fait", { text: "reste", done: false }])
  .alert("note", "Important").code("js", "let a = 1;")
  .toString();                          // .toHtml(), .toAst()
```
Méthodes : `h1…h4`, `heading(n, t)`, `p` (Markdown), `text` (littéral), `quote`, `alert`, `ul`, `ol`, `tasks`, `table`, `tableFromObjects`, `code`, `hr`, `image`, `html`, `raw`, `footnote`, `definition`, `toc`.
`generate({ frontMatter, content: [...] })` produit du Markdown depuis un objet JSON (types `heading`, `paragraph`, `list`, `tasks`, `table`, `code`, `quote`, `alert`, `image`, `hr`, `toc`, `raw` ; une chaîne seule = paragraphe).
Aides en ligne : `bold`, `italic`, `strike`, `code`, `link`, `image`, `escapeMarkdown`.

## Outils
`headings`, `toc`, `insertToc` (met à jour `<!-- toc -->…<!-- /toc -->`), `shiftHeadings`, `links`, `images`, `codeBlocks`, `tasks`, `toggleTask(texte, n)` (coche la n-ième tâche, hors blocs de code), `plainText`, `excerpt`, `stats` (mots, temps de lecture, titres, liens…), `describe`, `lint` (niveaux de titres sautés, plusieurs `h1`, liens vides, images sans texte alternatif, doublons, espaces finaux, tabulations…), `parseTable` / `tableToMarkdown`, `csvToMarkdownTable` / `tableToCsv` / `parseCsv`, `walk` / `select` / `transform` (parcours et transformation d'AST), `highlightCode`, `slugify`.

## Session (préparation de la commande native)
`new MdSession().run(action, …args)` — actions françaises et anglaises : `nouveau`, `titre`, `section`, `sous-section`, `texte`, `citation`, `alerte`, `puces`, `numerotee`, `taches`, `tableau`, `code`, `image`, `ligne`, `sommaire`, `front-matter`, `html`, `brut`, `note`, `generer`, `formater`, `apercu`, `page`, `statistiques`, `controler`, `cocher`. Listes séparées par `;`, tableaux `A;B|1;2`, comme dans `pdflab`.

## Sécurité
Le HTML brut est assaini par défaut : liste blanche de balises et d'attributs, `script`/`style`/`iframe`… supprimés avec leur contenu, attributs `on*` et `style` retirés, balises refermées, adresses limitées à `http(s)`, `mailto`, `tel`, relatives, ancres (et `data:image/…` pour les images). Les liens externes reçoivent `rel="noopener noreferrer"`.

## Limites
- **Non branché à BERKIOS CODE / au Studio / au Bridge** : pas de `mdlab.bkl`, de commande native `md`, ni de services du protocole. À faire sur le modèle de `pdflab` (`scripts/build-bibliotheque-pdflab.mjs`, commande native `pdf`).
- **Pas du CommonMark intégral.** Comparé à `markdown-it` : 579 fichiers `.md` du projet → HTML identique (3 écarts expliqués : espaces avant `<pre>`, case à cocher) ; 182 cas limites écrits à la main → 167 identiques. Écarts connus : adresses non encodées en `%xx`, **entités nommées limitées à ~70** (les autres restent telles quelles), `~simple~` non barré (seul `~~double~~` l'est), liens automatiques GFM actifs (voulu), continuation « paresseuse » des citations et listes approchée.
- Pas de formules mathématiques, de raccourcis d'émojis (`:smile:`), de listes de définitions, de TOML/JSON en front matter ; YAML sans ancres ni clés complexes (le front matter est alors conservé mais `data` vaut `null` et `error` explique pourquoi). `.mdx` est lu comme du Markdown (le JSX n'est pas interprété).
- Les tableaux n'interrompent pas un paragraphe ; leurs cellules ne contiennent que du texte en ligne.
- La coloration de code (≈ 20 langages) repose sur des expressions régulières : pas un analyseur lexical complet.
- Hors navigateur, `readFileAsText`, `downloadText`, `printHtml`… lèvent `NO_DOM`.
