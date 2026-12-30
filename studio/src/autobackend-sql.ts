// BERKIOS GRAPHIC Studio — l'atelier BERKIOS SQL (Base de données) sur AutoBackend (v0.7.331).
// Le concepteur de tables peut cibler « AutoBackend » : ses tables deviennent les MODÈLES DU PROJET (project.dataModels / dataRelations),
// publiés dans la base PostgreSQL hébergée ; ses formulaires CRUD lisent et écrivent dans cette base. Tout passe par le plan de contrôle
// avec la session du compte : aucune clé d'API, aucune adresse de base de données, aucun SQL libre dans le navigateur.
import { backendPublishModels } from "./autobackend.ts";
import { describeError, hostingCall, HostingError, type Connection } from "./hosting.ts";
import type { DataModel, DataModelField, DataRelation } from "./model/project.ts";

export interface DesignerColumn { name: string; type: string; primary?: boolean; required?: boolean; unique?: boolean; defaultValue?: string }
export interface DesignerTable { id?: string; name: string; columns: DesignerColumn[] }
/** Relation telle que l'atelier l'envoie : `from` = table qui porte la clé étrangère (enfant), `to` = table référencée (parent). */
export interface DesignerRelation { fromTable?: string; fromTableName?: string; fromColumn: string; toTable?: string; toTableName?: string; toColumn: string; onDelete?: string }
export type SqlBridgeResult = { ok: boolean; status: number; data: Record<string, any> };

const TYPE_MAP: Record<string, DataModelField["type"]> = {
  TEXTE: "TEXT", CHAINE: "TEXT", ENTIER: "INTEGER", GRANDENTIER: "INTEGER", AUTOENTIER: "AUTONUMBER", DECIMAL: "DECIMAL", BOOLEEN: "BOOLEAN", DATE: "DATE", HORODATAGE: "DATETIME",
};
const modelId = (table: string) => `bsql_${table.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`.slice(0, 100);

function defaultOf(value: string | undefined): string | number | boolean | undefined {
  if (value === undefined || value === null || String(value).trim() === "") return undefined;
  const v = String(value).trim();
  if (/^VRAI$/i.test(v)) return true;
  if (/^FAUX$/i.test(v)) return false;
  if (/^NUL$/i.test(v)) return undefined;
  if (/^-?\d+(?:\.\d+)?$/.test(v)) return Number(v);
  return undefined;
}

/** Tables du concepteur BERKIOS SQL → modèles et relations du projet (mêmes règles que le moteur de données du Bridge). */
export function designerToModels(tables: DesignerTable[], relations: DesignerRelation[] = []): { models: DataModel[]; relations: DataRelation[] } {
  const models: DataModel[] = tables.map((t) => ({
    id: modelId(t.name), name: t.name, persistence: "sqlite" as const,
    fields: t.columns.map((c): DataModelField => {
      const type = TYPE_MAP[String(c.type).toUpperCase()];
      if (!type) throw new Error(`Type de colonne « ${c.type} » non pris en charge par AutoBackend (colonne ${t.name}.${c.name}).`);
      const f: DataModelField = { name: c.name, type };
      if (c.primary) f.primaryKey = true;
      if ((c.required || c.primary) && type !== "AUTONUMBER") f.required = true;
      if (c.unique && !c.primary) f.unique = true;
      const d = defaultOf(c.defaultValue); if (d !== undefined && type !== "AUTONUMBER") f.defaultValue = d;
      return f;
    }),
  }));
  const byName = new Map(tables.map((t) => [t.name, t]));
  const out: DataRelation[] = [];
  for (const r of relations) {
    const child = String(r.fromTableName ?? r.fromTable ?? ""), parent = String(r.toTableName ?? r.toTable ?? "");
    if (!byName.has(child) || !byName.has(parent)) throw new Error("Une relation référence une table absente.");
    out.push({ id: `bsql_rel_${out.length + 1}`, name: `${parent}_${child}`.slice(0, 100), parentModelId: modelId(parent), parentField: r.toColumn, childModelId: modelId(child), childField: r.fromColumn, type: "one-to-many", enforceIntegrity: true, cascadeUpdate: false, cascadeDelete: r.onDelete === "CASCADE", joinType: 1 });
  }
  return { models, relations: out };
}

/** Fusionne les modèles issus de l'atelier dans ceux du projet : un modèle de même nom est remplacé (il garde son identifiant), les autres sont conservés. */
export function mergeModels(existing: DataModel[], existingRelations: DataRelation[], incoming: { models: DataModel[]; relations: DataRelation[] }): { models: DataModel[]; relations: DataRelation[] } {
  const models = existing.map((m) => structuredClone(m)), remap = new Map<string, string>();
  for (const m of incoming.models) {
    const at = models.findIndex((x) => x.name.toLowerCase() === m.name.toLowerCase());
    if (at >= 0) { remap.set(m.id, models[at].id); models[at] = { ...structuredClone(m), id: models[at].id, ...(models[at].seed ? { seed: models[at].seed } : {}) }; }
    else { remap.set(m.id, m.id); models.push(structuredClone(m)); }
  }
  const touched = new Set([...remap.values()]);
  const relations = existingRelations.filter((r) => !(touched.has(r.parentModelId) && touched.has(r.childModelId))).map((r) => structuredClone(r));
  const names = new Set(relations.map((r) => r.name.toLowerCase()));
  for (const r of incoming.relations) {
    let name = r.name; while (names.has(name.toLowerCase())) name += "_2"; names.add(name.toLowerCase());
    relations.push({ ...structuredClone(r), name, parentModelId: remap.get(r.parentModelId) ?? r.parentModelId, childModelId: remap.get(r.childModelId) ?? r.childModelId });
  }
  return { models, relations };
}

export interface SqlAutobackendDeps {
  connection(): Connection | null;
  /** Identifiant du serveur AutoBackend relié au projet, sinon null. */
  backendId(): string | null;
  /** Modèles et relations actuels du projet. */
  current(): { models: DataModel[]; relations: DataRelation[] };
  /** Enregistre les modèles fusionnés dans le projet. */
  apply(next: { models: DataModel[]; relations: DataRelation[] }): void;
  /** Client (mode SaaS) dont on lit les données dans l'atelier. */
  client?(): string;
}

type Rec = { id: string; values: Record<string, unknown> };
const flat = (r: Rec) => ({ ...r.values });
const fail = (status: number, message: string): SqlBridgeResult => ({ ok: false, status, data: { error: "autobackend", message } });

/** Fonction `bridgePost` de l'atelier pour le moteur « AutoBackend » : mêmes routes `/api/donnees/*`, mêmes réponses que le Bridge local. */
export function createAutobackendSqlPost(deps: SqlAutobackendDeps) {
  return async function post(route: string, body: unknown): Promise<SqlBridgeResult> {
    const b = (body ?? {}) as Record<string, any>, c = deps.connection(), id = deps.backendId();
    if (!c) return fail(401, "Connectez-vous à votre compte BERKIOS pour utiliser AutoBackend (Déploiements → Hébergement).");
    if (!id) return fail(409, "Ce projet n'a pas de serveur AutoBackend : créez-le (nouvelle application client-serveur) ou reliez-le dans Déploiements → Hébergement → Serveur AutoBackend.");
    const enc = encodeURIComponent, client = deps.client?.() ?? "", cq = client ? `client=${enc(client)}` : "";
    const base = (table: string, rid = "", extra = "") => `/autobackends/${enc(id)}/data/${enc(table)}${rid ? `/${enc(rid)}` : ""}${[extra, cq].filter(Boolean).length ? `?${[extra, cq].filter(Boolean).join("&")}` : ""}`;
    const table = String(b.table ?? "");
    const find = async (conditions: Record<string, unknown>) => (await hostingCall<{ items: Rec[]; total: number }>(c, "GET", base(table, "", `where=${enc(JSON.stringify(conditions ?? {}))}&limit=500`))).items;
    try {
      if (route === "/api/donnees/schema") {
        const tables = (b.tables ?? []) as DesignerTable[];
        if (!Array.isArray(tables) || !tables.length) return fail(422, "Ajoutez au moins une table avant de synchroniser.");
        const merged = mergeModels(deps.current().models, deps.current().relations, designerToModels(tables, (b.relations ?? []) as DesignerRelation[]));
        const r = await backendPublishModels(c, id, merged.models, merged.relations);
        deps.apply(merged); // le projet garde ces modèles seulement si le serveur les a acceptés
        return { ok: true, status: 200, data: { engine: "autobackend", tables: tables.map((t) => t.name), created: r.report?.created ?? [], altered: r.report?.altered ?? [], warnings: r.report?.warnings ?? [], note: "Les tables sont aussi des modèles de votre projet. Les tables existantes ne sont jamais supprimées." } };
      }
      if (!table) return fail(422, "Table manquante.");
      if (route === "/api/donnees/lire") { const items = await hostingCall<{ items: Rec[]; total: number }>(c, "GET", base(table, "", `where=${enc(JSON.stringify(b.conditions ?? {}))}&limit=${Math.max(1, Math.min(500, Number(b.limit) || 100))}`)); return { ok: true, status: 200, data: { rows: items.items.map(flat), count: items.items.length, total: items.total } }; }
      if (route === "/api/donnees/creer") { const r = await hostingCall<Rec>(c, "POST", base(table), b.data ?? {}); return { ok: true, status: 200, data: { row: flat(r), id: r.id, count: 1 } }; }
      if (route === "/api/donnees/modifier" || route === "/api/donnees/supprimer") {
        const conditions = (b.conditions ?? {}) as Record<string, unknown>;
        if (!Object.keys(conditions).length) return fail(422, "Une condition est obligatoire pour modifier ou supprimer.");
        const rows = await find(conditions);
        for (const r of rows) await hostingCall(c, route === "/api/donnees/modifier" ? "PATCH" : "DELETE", base(table, r.id), route === "/api/donnees/modifier" ? b.data ?? {} : undefined);
        return { ok: true, status: 200, data: { count: rows.length } };
      }
      return fail(404, "Route inconnue.");
    } catch (e) {
      const status = e instanceof HostingError ? e.status || 500 : 500;
      return fail(status, describeError(e));
    }
  };
}
