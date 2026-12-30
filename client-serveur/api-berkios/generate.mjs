// ApiBerkios — génération d'un backend à partir d'un projet BERKIOS.
// Entrée  : un projet (.berkios enveloppé, .berkios.json, ou simple { name, dataModels, dataRelations }).
// Sorties : manifeste (consommé par le runtime), OpenAPI 3.1, SQL SQLite et PostgreSQL.
// Les tables sont produites par data-core : EXACTEMENT le même schéma que sur le desktop.
import { createRequire } from "node:module";
const core = createRequire(import.meta.url)("../../data-core/src/index.cjs");

export const MANIFEST_FORMAT = "berkios-api-manifest";
export const MANIFEST_VERSION = 1;

/** Accepte une enveloppe .berkios ({ project }) ou un projet nu. Ne garde que ce dont le serveur a besoin. */
export function extractBackendSpec(input) {
  const project = input && typeof input === "object" && input.project && typeof input.project === "object" ? input.project : input;
  if (!project || typeof project !== "object") throw new Error("Projet invalide.");
  const dataModels = Array.isArray(project.dataModels) ? project.dataModels : [];
  if (dataModels.length === 0) throw new Error("Le projet ne contient aucun modèle de données : rien à exposer par l'API.");
  if (dataModels.length > 200) throw new Error("Trop de modèles (200 maximum).");
  return { name: String(project.name || "application"), dataModels, dataRelations: Array.isArray(project.dataRelations) ? project.dataRelations : [] };
}

const JSON_TYPE = {
  text: { type: "string" }, json: {}, integer: { type: "integer" }, real: { type: "number" }, boolean: { type: "boolean" },
  date: { type: "string", format: "date" }, time: { type: "string", format: "time" }, datetime: { type: "string", format: "date-time" },
};
function fieldSchema(field) {
  const base = { ...(JSON_TYPE[core.familyOf(field.type)] || {}) };
  if (field.type === "EMAIL") base.format = "email";
  if (field.type === "HYPERLINK") base.format = "uri";
  if (field.type === "DROPDOWN" && field.options?.length) base.enum = [...field.options];
  if (field.description) base.description = String(field.description);
  return base;
}

export function generateApi(input, { appSlug } = {}) {
  const spec = extractBackendSpec(input);
  const { plans, warnings } = core.buildSchemaPlan(spec.dataModels, spec.dataRelations);
  const slug = appSlug || core.slugifyDatabaseName(spec.name, "app");
  const models = [...plans.values()].map((p) => ({
    id: p.model.id, name: p.model.name, resource: p.table,
    fields: p.model.fields.map((f) => ({ name: f.name, type: f.type, required: f.required === true, primaryKey: f.primaryKey === true })),
  }));
  const manifest = { format: MANIFEST_FORMAT, version: MANIFEST_VERSION, app: { name: spec.name, slug }, models, schema: { models: spec.dataModels, relations: spec.dataRelations } };

  const schemas = {}, paths = {};
  const errorRef = { $ref: "#/components/schemas/Error" };
  const err = (d) => ({ description: d, content: { "application/json": { schema: errorRef } } });
  for (const p of plans.values()) {
    const props = {}, required = [];
    for (const c of p.columns) { props[c.field.name] = fieldSchema(c.field); if (c.notNull) required.push(c.field.name); }
    const name = p.table.replace(/(^|_)([a-z0-9])/g, (_m, _u, ch) => ch.toUpperCase());
    schemas[`${name}Values`] = { type: "object", properties: props, ...(required.length ? { required } : {}), additionalProperties: false };
    schemas[name] = { type: "object", required: ["id", "values", "updatedAt"], properties: { id: { type: "string", format: "uuid" }, values: { $ref: `#/components/schemas/${name}Values` }, createdAt: { type: "string", format: "date-time" }, updatedAt: { type: "string", format: "date-time" } } };
    const sec = [{ ApiKey: [] }];
    paths[`/v1/${p.table}`] = {
      get: { summary: `Lister « ${p.model.name} »`, security: sec, parameters: [
        { name: "where", in: "query", schema: { type: "string" }, description: 'JSON : {"champ":valeur} ou [{"field","op","value"}] (ops : eq ne lt lte gt gte like in isnull notnull)' },
        { name: "orderBy", in: "query", schema: { type: "string" }, description: 'JSON : [{"field":"Nom","dir":"asc"}]' },
        { name: "limit", in: "query", schema: { type: "integer", minimum: 0, maximum: 10000 } }, { name: "offset", in: "query", schema: { type: "integer", minimum: 0 } },
      ], responses: { 200: { description: "Liste", content: { "application/json": { schema: { type: "object", properties: { data: { type: "array", items: { $ref: `#/components/schemas/${name}` } }, total: { type: "integer" } } } } } }, 401: err("Clé API absente ou invalide"), 422: err("Filtre ou tri invalide") } },
      post: { summary: `Créer dans « ${p.model.name} »`, security: sec, requestBody: { required: true, content: { "application/json": { schema: { $ref: `#/components/schemas/${name}Values` } } } }, responses: { 201: { description: "Créé", content: { "application/json": { schema: { type: "object", properties: { data: { $ref: `#/components/schemas/${name}` } } } } } }, 401: err("Clé API invalide"), 403: err("Rôle insuffisant"), 409: err("Doublon ou intégrité référentielle"), 422: err("Validation") } },
    };
    const idParam = [{ name: "id", in: "path", required: true, schema: { type: "string" } }];
    paths[`/v1/${p.table}/{id}`] = {
      get: { summary: `Lire un enregistrement de « ${p.model.name} »`, security: sec, parameters: idParam, responses: { 200: { description: "Enregistrement" }, 404: err("Introuvable") } },
      patch: { summary: "Modifier (fusion des champs fournis)", security: sec, parameters: idParam, requestBody: { required: true, content: { "application/json": { schema: { $ref: `#/components/schemas/${name}Values` } } } }, responses: { 200: { description: "Modifié" }, 404: err("Introuvable"), 409: err("Conflit"), 422: err("Validation") } },
      delete: { summary: "Supprimer", security: sec, parameters: idParam, responses: { 200: { description: "Supprimé" }, 404: err("Introuvable"), 409: err("Intégrité référentielle") } },
    };
  }
  schemas.Error = { type: "object", properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" } } } } };
  const openapi = {
    openapi: "3.1.0",
    info: { title: `${spec.name} — ApiBerkios`, version: "1.0.0", description: "API générée par ApiBerkios à partir des modèles de données du projet." },
    servers: [{ url: "/" }], paths,
    components: { schemas, securitySchemes: { ApiKey: { type: "apiKey", in: "header", name: "X-Api-Key" } } },
  };
  return {
    manifest, openapi, warnings,
    sql: { sqlite: core.generateSchemaSql(spec.dataModels, spec.dataRelations, { dialect: "sqlite" }).sql, postgres: core.generateSchemaSql(spec.dataModels, spec.dataRelations, { dialect: "postgres" }).sql },
  };
}
