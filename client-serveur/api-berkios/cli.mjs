#!/usr/bin/env node
// ApiBerkios CLI (hors hébergeur) :
//   node cli.mjs generate <projet.berkios|.json> --out <dossier>   → manifest.json, openapi.json, schema.*.sql
//   node cli.mjs new-key <read|write|admin>                         → clé (à noter) + enregistrement à placer dans keys.json
import fs from "node:fs";
import path from "node:path";
import { generateApi } from "./generate.mjs";
import { generateKey } from "./keys.mjs";

const [cmd, ...rest] = process.argv.slice(2);
const fail = (m) => { console.error(m); process.exit(1); };
if (cmd === "generate") {
  const file = rest[0]; const out = rest[rest.indexOf("--out") + 1];
  if (!file || rest.indexOf("--out") < 0 || !out) fail("Usage : generate <projet> --out <dossier>");
  const api = generateApi(JSON.parse(fs.readFileSync(file, "utf8")));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(api.manifest, null, 2));
  fs.writeFileSync(path.join(out, "openapi.json"), JSON.stringify(api.openapi, null, 2));
  fs.writeFileSync(path.join(out, "schema.sqlite.sql"), api.sql.sqlite); fs.writeFileSync(path.join(out, "schema.postgres.sql"), api.sql.postgres);
  for (const w of api.warnings) console.error(`avertissement : ${w}`);
  console.log(`${api.manifest.models.length} ressource(s) générée(s) dans ${out}`);
} else if (cmd === "new-key") {
  const { key, record } = generateKey(rest[0] || "read");
  console.log(`Clé (affichée une seule fois) : ${key}\nÀ ajouter dans keys.json : ${JSON.stringify(record)}`);
} else fail("Commandes : generate, new-key");
