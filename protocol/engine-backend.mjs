#!/usr/bin/env node
// Moteur BRP complet (étape 2) sur stdin/stdout (JSON Lines) : exécute BERKIOS CODE avec l'interpréteur du Studio.
// Usage : node protocol/engine-backend.mjs <projet.berkios.json> [--store fichier.json]
//   --workbook-out : fichier où « classeur-enregistrer » écrit le projet/classeur modifié.
//   --store : fichier JSON où « stocker » / « lire » / « oublier » conservent leurs valeurs entre deux lancements.
// stdout : uniquement des messages BRP. Les journaux (commande « journal ») et erreurs internes vont sur stderr.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { decode, encode, ProtocolError } from "./berkios-protocol.mjs";
import { BrpEngine } from "./engine.mjs";

function main() {
  const args = process.argv.slice(2);
  const file = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--store" && args[i - 1] !== "--workbook-out");
  const storeAt = args.indexOf("--store");
  const outAt = args.indexOf("--workbook-out");
  if (!file) { console.error("Usage : node engine-backend.mjs <projet.berkios.json> [--store fichier.json] [--workbook-out projet.json]"); process.exit(2); }
  const send = (m) => process.stdout.write(encode(m));
  const engine = new BrpEngine(JSON.parse(readFileSync(file, "utf8")), send, {
    storePath: storeAt >= 0 ? args[storeAt + 1] : undefined,
    workbookOut: outAt >= 0 ? args[outAt + 1] : undefined,
    log: (text) => process.stderr.write(`[journal] ${text}\n`),
  });
  const rl = createInterface({ input: process.stdin });
  rl.on("line", (line) => {
    if (!line.trim()) return;
    try { engine.receive(decode(line)); }
    catch (e) {
      const code = e instanceof ProtocolError ? e.code : "internal";
      if (code === "internal") process.stderr.write(`${e.stack ?? e}\n`);
      send({ t: "error", code, message: String(e.message), fatal: false });
    }
  });
  rl.on("close", async () => {
    await Promise.race([engine.idle(), new Promise((r) => setTimeout(r, 2000))]);
    engine.dispose();
    process.exit(0);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
