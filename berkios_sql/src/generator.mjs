import { parse } from "./parser.mjs";

const typeMap = {
  INTEGER: "number", BIGINT: "number", SERIAL: "number", NUMERIC: "number",
  TEXT: "string", DATE: "string", TIMESTAMP: "string", BOOLEAN: "boolean",
};
function safeName(name) {
  return name.split(/[^A-Za-z0-9]+/).filter(Boolean).map(part => part[0].toUpperCase()+part.slice(1)).join("") || "Model";
}
export function generateModels(source) {
  const commands = parse(source);
  const tables = new Map();
  for (const command of commands) {
    if (command.object === "table" && command.action === "create") {
      tables.set(command.name, {
        name: command.name,
        database: command.database ?? null,
        columns: command.columns.map(column => ({
          name: column.name,
          sqlType: column.type,
          type: typeMap[column.type.split("(")[0]] || "unknown",
          nullable: !column.constraints.includes("NOT NULL") && !column.constraints.includes("PRIMARY KEY"),
          primaryKey: column.constraints.includes("PRIMARY KEY"),
          unique: column.constraints.includes("UNIQUE"),
          default: (column.constraints.find(value => value.startsWith("DEFAULT ")) || null)?.slice(8) ?? null,
          reference: column.reference ?? null,
        })),
        foreignKeys: command.foreignKeys ?? [],
      });
    }
    if (command.action === "add_column") {
      const table = tables.get(command.name);
      if (table) table.columns.push({
        name: command.column, sqlType: command.type, type: typeMap[command.type.split("(")[0]] || "unknown",
        nullable: !command.constraints.includes("NOT NULL"), primaryKey: false,
        unique: command.constraints.includes("UNIQUE"), default: null, reference: command.reference ?? null,
      });
    }
  }
  const models = [...tables.values()];
  const typescript = models.map(model => {
    const fields = model.columns.map(column => `  ${JSON.stringify(column.name)}${column.nullable ? "?" : ""}: ${column.type}${column.nullable ? " | null" : ""};`).join("\n");
    return `export interface ${safeName(model.name)} {\n${fields}\n}`;
  }).join("\n\n");
  return {
    format: "berkios-models/v1",
    generatedAt: new Date().toISOString(),
    models,
    typescript,
  };
}
