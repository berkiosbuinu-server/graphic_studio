// Remplit les sections « generated » de bridge/runtime/berkios_script.dart (alias de commandes et syntaxes)
// à partir du catalogue TypeScript du Studio, pour que l'application Flutter reconnaisse exactement les mêmes commandes.
// Usage : node scripts/generate-dart-script-tables.mjs [--check]   (Node 22.18+ ; --check échoue si le fichier est périmé)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dartPath = path.join(root, "bridge/runtime/berkios_script.dart");
const model = (f) => import(pathToFileURL(path.join(root, "studio/src/model", f)).href);
const { SCRIPT_COMMAND_ALIASES } = await model("component-script.ts");
const { EXTRA_COMMANDS, EXCEL_COMMAND_SPECS } = await model("component-script-commands.ts");

const dq = (s) => "'" + String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\$/g, "\\$").replace(/\n/g, "\\n") + "'";
const entries = [...Object.entries(SCRIPT_COMMAND_ALIASES)];
for (const c of EXTRA_COMMANDS) for (const n of c.names) entries.push([n, c.id]);
const lines = [
  "// <generated:aliases>",
  "const Map<String, String> _commandAliases = <String, String>{",
  ...entries.map(([k, v]) => `  ${dq(k)}: ${dq(v)},`),
  "};",
  "const Map<String, String> _extraUsage = <String, String>{",
  ...EXTRA_COMMANDS.map((c) => `  ${dq(c.id)}: ${dq(c.usage)},`),
  "};",
  "// </generated:aliases>",
].join("\n");

const excelSpecs = [
  "// <generated:excel-specs>",
  "const Map<String, _ExcelSpec> _excelSpecs = <String, _ExcelSpec>{",
  ...EXCEL_COMMAND_SPECS.map((c) => {
    const choice = c.choice ? `${c.choice.index}, ${dq(c.choice.label)}, <String, String>{${Object.entries(c.choice.values).map(([k, v]) => `${dq(k)}: ${dq(v)}`).join(", ")}}` : "-1, '', <String, String>{}";
    return `  ${dq(c.id)}: _ExcelSpec(${dq(c.action)}, ${c.min}, ${c.result}, ${c.flag ?? -1}, ${choice}),`;
  }),
  "};",
  "// </generated:excel-specs>",
].join("\n");
const excelCases = ["      // <generated:excel-cases>", ...EXCEL_COMMAND_SPECS.map((c) => `      case ${dq(c.id)}:`), "      // </generated:excel-cases>"].join("\n");
// Commandes « Tableau de données » : id, opération et spécification lus dans les def("dt-…", …, runDataTableCommand(c, "op", {…})) du Studio.
const scriptSource = readFileSync(path.join(root, "studio/src/model/component-script-commands.ts"), "utf8");
const dtDefs = [...scriptSource.matchAll(/def\("(dt-[a-z-]+)",[^\n]*runDataTableCommand\(c, "([a-z-]+)", (\{[^}]*\})\)\),?\s*$/gm)].map((m) => ({ id: m[1], op: m[2], spec: Function(`return (${m[3]})`)() }));
if (dtDefs.length < 30) throw new Error(`Commandes dt-* : ${dtDefs.length} trouvées dans component-script-commands.ts (au moins 30 attendues).`);
const intList = (v) => `<int>[${(v ?? []).join(", ")}]`;
const dtSpecs = [
  "// <generated:dt-specs>",
  "const Map<String, _DtSpec> _dtSpecs = <String, _DtSpec>{",
  ...dtDefs.map((d) => `  ${dq(d.id)}: _DtSpec(${dq(d.op)}, ${d.spec.min}, ${d.spec.result ?? -1}, ${d.spec.optionalResult === true}, ${intList(d.spec.literal)}, ${intList(d.spec.col)}, ${intList(d.spec.row)}),`),
  "};",
  "// </generated:dt-specs>",
].join("\n");
const dtCases = ["      // <generated:dt-cases>", ...dtDefs.map((d) => `      case ${dq(d.id)}:`), "      // </generated:dt-cases>"].join("\n");
const replaceBlock = (text, tag, block) => {
  const start = text.indexOf(`// <generated:${tag}>`), end = text.indexOf(`// </generated:${tag}>`);
  if (start < 0 || end < 0) throw new Error(`Marqueurs « generated:${tag} » introuvables dans berkios_script.dart.`);
  const lineStart = text.lastIndexOf("\n", start) + 1;
  return text.slice(0, lineStart) + block + text.slice(end + `// </generated:${tag}>`.length);
};
const source = readFileSync(dartPath, "utf8");
const a = source.indexOf("// <generated:aliases>"), b = source.indexOf("// </generated:aliases>");
if (a < 0 || b < 0) throw new Error("Marqueurs « generated:aliases » introuvables dans berkios_script.dart.");
const next = replaceBlock(replaceBlock(replaceBlock(replaceBlock(source.slice(0, a) + lines + source.slice(b + "// </generated:aliases>".length), "excel-specs", excelSpecs), "excel-cases", excelCases), "dt-specs", dtSpecs), "dt-cases", dtCases);
if (process.argv.includes("--check")) {
  if (next !== source) { console.error("✗ berkios_script.dart est périmé : relancez node scripts/generate-dart-script-tables.mjs"); process.exit(1); }
  console.log("✓ tables Dart à jour"); process.exit(0);
}
writeFileSync(dartPath, next);
console.log(`✓ ${entries.length} alias, ${EXTRA_COMMANDS.length} syntaxes écrits dans bridge/runtime/berkios_script.dart`);
