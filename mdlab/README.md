# mdLab

Prise en charge des fichiers **Markdown** (`.md`) en JavaScript (ESM, sans dépendance) : **lecture**, **écriture**, **génération**, **mise en forme**, rendu HTML, outils d'analyse.

- Sources : `src/` — bundle navigateur : `npm run build` → `dist/mdlab.js` (IIFE, `window.mdLab`) et `dist/mdlab.mjs`
- Tests : `node --test tests/mdlab.test.mjs` (46 tests) ; lecteur dans un navigateur : `python3 tests/lecteur-browser.py` (Playwright + Chromium)
- Référence complète : `../libraries-repo/docs/mdlab.md`
- Application : `../examples/application/markdown/` (lecteur de fichiers Markdown)

```js
import * as md from "./dist/mdlab.mjs";

md.toHtml("# Salut\n\n- [x] fait");             // lecture → HTML (assaini)
md.format("Titre\n=====\n\n* a\n* b");          // mise en forme → "# Titre\n\n- a\n- b\n"
md.md().h1("Rapport").p("Un **texte**.")        // génération fluide
  .table(["Nom", "Qté"], [["Clavier", 2]]).toString();
md.generate({ content: [{ type: "heading", level: 1, text: "Titre" }, "Paragraphe"] }); // depuis un objet JSON
```

Sous Node, `mdlab/node` (`src/node.mjs`) lit et écrit des fichiers en conservant BOM et fins de ligne :

```js
import { readMarkdown, writeMarkdown, formatFile } from "./src/node.mjs";
const doc = await readMarkdown("README.md");    // { text, ast, frontMatter, eol, bom, encoding }
await formatFile("README.md");                   // met en forme sur place (check: true pour seulement vérifier)
```
