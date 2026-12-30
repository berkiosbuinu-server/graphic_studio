// Génère bridge/runtime/berkios_rest_server.dart : gabarit du serveur Node.js autonome (moteur EasyAPI) pour l'interpréteur Dart,
// qui y insère la spécification et le document OpenAPI (commande api-exporter-serveur dans les applications Flutter).
// Usage : node scripts/generate-dart-rest-server.mjs [--check]   (Node 22.18+ : exécute directement le TypeScript)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "bridge/runtime/berkios_rest_server.dart");
const { ApiBuilder } = await import(pathToFileURL(path.join(root, "studio/src/model/rest-api-engine.ts")).href);

const MARK = "QQNAMEQQ";
const b = new ApiBuilder(); b.create(MARK, "/api", "1.0.0"); b.addResource("a", "n:texte");
const server = b.exportServer();
const comment = `${MARK} v1.0.0`;
const specAt = server.indexOf("const SPEC = "), routerAt = server.indexOf("\n// ── Routeur");
if (specAt < 0 || routerAt < 0 || !server.includes(comment)) throw new Error("Structure inattendue du serveur exporté.");
const head = server.slice(0, specAt), tail = server.slice(routerAt);
if (head.includes("'''") || tail.includes("'''")) throw new Error("Le gabarit contient ''' : impossible de l'écrire en chaîne brute Dart.");
const text = [
  "// GÉNÉRÉ par scripts/generate-dart-rest-server.mjs — ne pas modifier à la main.",
  "// Gabarit du serveur Node.js exporté par EasyAPI : en-tête (avec le nom de l'API), puis le routeur et le démarrage.",
  "// La spécification (const SPEC) et le document OpenAPI (const OPENAPI) sont insérés entre les deux par buildStandaloneServer().",
  `const String berkiosRestServerNameMarker = '${comment}';`,
  `const String berkiosRestServerHead = r'''${head}''';`,
  `const String berkiosRestServerTail = r'''\n${tail}''';`,
  "",
].join("\n");
if (process.argv.includes("--check")) {
  if (readFileSync(out, "utf8") !== text) { console.error("✗ berkios_rest_server.dart est périmé : relancez node scripts/generate-dart-rest-server.mjs"); process.exit(1); }
  console.log("✓ gabarit du serveur Dart à jour"); process.exit(0);
}
writeFileSync(out, text);
console.log(`✓ gabarit écrit (${text.length} caractères)`);
