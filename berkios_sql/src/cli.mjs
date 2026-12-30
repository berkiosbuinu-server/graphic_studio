#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { execute } from "./postgres.mjs";
import { applyMigration } from "./migrations.mjs";
import { generateModels } from "./generator.mjs";

const args = process.argv.slice(2);
async function main() {
  let mode = "execute", migrationId = null;
  if (args[0] === "--migration") { mode = "migration"; migrationId = args[1]; args.splice(0, 2); }
  else if (args[0] === "--models") mode = "models";
  const file = args[mode === "models" ? 1 : 0] || args[0];
  if (!file || (mode === "migration" && !migrationId)) {
    console.error("Usage: berkios-sql [--migration ID | --models] <fichier.bsql>");
    process.exitCode = 2; return;
  }
  const source = await readFile(file, "utf8");
  if (mode === "migration") {
    const result = await applyMigration({ id: migrationId, source });
    console.log(result.alreadyApplied ? `Déjà appliquée : ${result.id}` : `Migration appliquée : ${result.id} (${result.statements} instructions)`);
  } else if (mode === "models") {
    const result = generateModels(source);
    await writeFile("berkios-models.json", JSON.stringify(result, null, 2), "utf8");
    await writeFile("berkios-models.ts", result.typescript + "\n", "utf8");
    console.log(`${result.models.length} modèle(s) exporté(s) dans berkios-models.json et berkios-models.ts`);
  } else {
    const result = await execute(source);
    for (const item of result) {
      if (item.skipped) console.log(`Ignoré : ${item.name} existe déjà ou est absente.`);
      else console.log(`OK : ${item.action} ${item.object} ${item.name ?? item.table ?? ""}`);
    }
  }
}
main().catch(error => { console.error(`BERKIOS SQL: ${error.message}`); process.exitCode = 1; });
