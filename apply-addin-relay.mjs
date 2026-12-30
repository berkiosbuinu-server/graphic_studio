// Applique le relais Excel au projet existant (idempotent) : node apply-addin-relay.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const MARK = "BERKIOS-EXCEL-RELAY";
const targets = [
  { file: "bridge/server.mjs", edits: [
    { anchor: 'import http from "node:http";', add: `import { createExcelRelay } from "./excel-relay.mjs"; // ${MARK}`, where: "after" },
    { anchor: "const server = http.createServer(async (req, res) => {", add: `const excelRelay = createExcelRelay({ token }); // ${MARK}`, where: "before" },
    { anchor: "const postRoutes = [", add: `if (url.pathname.startsWith("/api/excel/")) return excelRelay.handleStudioRequest(req, res, url, cors); // ${MARK}`, where: "before" },
    { anchor: "server.listen(port, host, () => {", add: `excelRelay.startPaneServer({ bridgeDir: here }); // ${MARK}`, where: "before" },
  ] },
  { file: "studio/index.html", edits: [
    { anchor: '<script type="module" src="/src/main.ts"></script>', add: `<script type="module" src="/src/excel-relay-shim.ts"></script><!-- ${MARK} -->`, where: "before" },
  ] },
];

const plan = [];
for (const { file, edits } of targets) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) { console.error(`Fichier introuvable : ${file}. Lancez ce script à la racine du projet (là où se trouve start.bat).`); process.exit(1); }
  let text = fs.readFileSync(full, "utf8");
  if (text.includes(MARK)) { console.log(`${file} : déjà patché.`); continue; }
  for (const edit of edits) {
    const count = text.split(edit.anchor).length - 1;
    if (count !== 1) { console.error(`${file} : repère « ${edit.anchor} » trouvé ${count} fois (1 attendu). Rien n'a été modifié.`); process.exit(1); }
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const lineStart = text.lastIndexOf("\n", text.indexOf(edit.anchor)) + 1;
    const indent = text.slice(lineStart).match(/^[ \t]*/)[0];
    text = edit.where === "after"
      ? text.replace(edit.anchor, edit.anchor + eol + edit.add)
      : text.replace(edit.anchor, edit.add + eol + indent + edit.anchor);
  }
  plan.push({ full, file, text });
}
for (const { full, file, text } of plan) {
  fs.copyFileSync(full, `${full}.bak-relay`);
  fs.writeFileSync(full, text, "utf8");
  console.log(`${file} : patché (sauvegarde .bak-relay créée).`);
}
