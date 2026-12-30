// Schéma SQL typé embarqué dans l'application Flutter exportée (config.dataSchema).
// Il est calculé ICI, avec data-core (la même fonction pure que le desktop, le Bridge et ApiBerkios) : l'application Dart n'a donc
// aucun SQL à inventer, elle exécute des instructions déjà prêtes → même DDL partout (conformance/ddl-golden.json).
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const DDL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data-core/src/ddl.cjs");

/** @returns {{ version: number, models: object[], warnings: string[] }} */
export function buildDartSchema(project) {
  const models = (Array.isArray(project?.dataModels) ? project.dataModels : []).filter((m) => m && m.persistence === "sqlite");
  const empty = { version: 1, models: [], warnings: [] };
  if (!models.length) return empty;
  if (!existsSync(DDL)) return { ...empty, warnings: ["data-core introuvable : l'application utilise l'ancien stockage générique (berkios_records)."] };
  const { buildSchemaPlan, createTableSql, tableParts, addColumnSql, indexStatements, TECH } = require(DDL);
  const ids = new Set(models.map((m) => m.id));
  const relations = (Array.isArray(project.dataRelations) ? project.dataRelations : []).filter((r) => ids.has(r.parentModelId) && ids.has(r.childModelId));
  const { plans, warnings } = buildSchemaPlan(models, relations, { dialect: "sqlite" });
  const out = [];
  for (const plan of plans.values()) {
    out.push({
      id: plan.model.id,
      table: plan.table,
      create: createTableSql(plan, "sqlite"),
      // Pièces du CREATE TABLE pour reconstruire une table existante (ajout de CHECK / clé étrangère, champ renommé).
      parts: { ...tableParts(plan, "sqlite"), tech: { id: TECH.id, createdAt: TECH.createdAt, updatedAt: TECH.updatedAt } },
      indexes: indexStatements(plan).map((ix) => ix.sql),
      columns: plan.columns.map((c) => ({
        field: c.field.name, column: c.name, family: c.family, type: c.field.type,
        notNull: c.notNull, auto: c.autonumber, formula: c.field.type === "FORMULA",
        check: c.checkSql ? c.checkName : null, add: addColumnSql(plan, c), renamedFrom: c.renamedFrom,
      })),
      // CHECK / clés étrangères attendus : repérés dans le DDL d'une table existante pour avertir (ajoutés par reconstruction de la table).
      checks: plan.columns.filter((c) => c.checkSql).map((c) => ({ field: c.field.name, name: c.checkName })),
      foreignKeys: plan.fks.map((f) => ({ column: f.column, parent: f.parentTable, parentColumn: f.parentColumn })),
    });
  }
  return { version: 1, models: out, warnings };
}
