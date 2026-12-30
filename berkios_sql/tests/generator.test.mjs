import test from "node:test";
import assert from "node:assert/strict";
import { generateModels } from "../src/generator.mjs";

test("génère un modèle TypeScript et ses métadonnées", () => {
  const result = generateModels(`
    CREATE TABLE clients DANS app (
      id SERIAL PRIMARY KEY,
      nom TEXT NOT NULL,
      actif BOOLEAN DEFAULT TRUE
    );
    CREATE TABLE commandes DANS app (
      id SERIAL PRIMARY KEY,
      client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE
    );
  `);
  assert.equal(result.format, "berkios-models/v1");
  assert.equal(result.models.length, 2);
  assert.equal(result.models[0].columns[1].name, "nom");
  assert.match(result.typescript, /export interface Clients/);
  assert.equal(result.models[1].columns[1].reference.table, "clients");
});
