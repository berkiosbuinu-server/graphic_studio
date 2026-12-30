/**
 * Relations entre modèles de données (comportement inspiré de Microsoft Access).
 * Module pur, sans DOM : utilisable par le Studio, les tests et les runtimes générés.
 */
import type { DataModel, DataModelField, DataRelation, DataRelationJoin, DataRelationType } from "./project.ts";

export type RelationRecord = Record<string, unknown>;
export type RelationStore = Record<string, RelationRecord[]>;

type Family = "text" | "number" | "date" | "boolean" | "other";
const FAMILY: Record<string, Family> = {
  TEXT: "text", string: "text", EMAIL: "text", PHONE: "text", HYPERLINK: "text", DROPDOWN: "text",
  INTEGER: "number", DECIMAL: "number", CURRENCY: "number", PERCENTAGE: "number", AUTONUMBER: "number", number: "number",
  DATE: "date", TIME: "date", DATETIME: "date", date: "date",
  BOOLEAN: "boolean", boolean: "boolean",
};
export const familyOf = (type: string): Family => FAMILY[type] ?? "other";

/** Deux champs sont reliables s'ils sont de la même famille (un NuméroAuto se relie à un Entier, comme dans Access). */
export function fieldsCompatible(a: DataModelField, b: DataModelField): boolean {
  const fa = familyOf(a.type), fb = familyOf(b.type);
  return fa !== "other" && fa === fb;
}

/** Champ considéré comme clé : clé primaire déclarée, NuméroAuto, ou champ nommé « id ». */
export function isKeyField(field: DataModelField): boolean {
  return field.primaryKey === true || field.type === "AUTONUMBER" || field.name.toLowerCase() === "id";
}

export function sidesOf(type: DataRelationType): { parent: string; child: string } {
  return type === "one-to-one" ? { parent: "1", child: "1" } : { parent: "1", child: "∞" };
}

export function joinLabel(join: DataRelationJoin, parentName: string, childName: string): string {
  if (join === 2) return `Inclure TOUS les enregistrements de « ${parentName} » et seulement ceux de « ${childName} » où les champs joints sont égaux.`;
  if (join === 3) return `Inclure TOUS les enregistrements de « ${childName} » et seulement ceux de « ${parentName} » où les champs joints sont égaux.`;
  return `Inclure seulement les lignes où les champs joints des deux tables sont égaux.`;
}

export function relationName(parent: DataModel, child: DataModel): string {
  return `${parent.name}_${child.name}`;
}

/** Valide une relation (nouvelle ou modifiée). Retourne un message d'erreur ou `null`. */
export function validateRelation(models: DataModel[], relations: DataRelation[], draft: DataRelation): string | null {
  const parent = models.find((m) => m.id === draft.parentModelId);
  const child = models.find((m) => m.id === draft.childModelId);
  if (!parent || !child) return "Sélectionnez deux modèles existants.";
  const pf = parent.fields.find((f) => f.name === draft.parentField);
  const cf = child.fields.find((f) => f.name === draft.childField);
  if (!pf || !cf) return "Sélectionnez un champ de chaque côté de la relation.";
  if (parent.id === child.id && pf.name === cf.name) return "Un champ ne peut pas être relié à lui-même.";
  if (!fieldsCompatible(pf, cf)) return `Les champs « ${pf.name} » (${pf.type}) et « ${cf.name} » (${cf.type}) n'ont pas des types compatibles.`;
  const dup = relations.find((r) => r.id !== draft.id && r.parentModelId === parent.id && r.childModelId === child.id && r.parentField === pf.name && r.childField === cf.name);
  if (dup) return "Cette relation existe déjà.";
  if (draft.enforceIntegrity && !isKeyField(pf)) {
    return `Intégrité référentielle impossible : « ${parent.name}.${pf.name} » doit être une clé (type NuméroAuto ou champ « id »).`;
  }
  if (draft.type === "one-to-one" && !isKeyField(cf)) {
    return `Relation un-à-un impossible : « ${child.name}.${cf.name} » doit aussi être une clé (NuméroAuto ou « id »). Utilisez une relation un-à-plusieurs.`;
  }
  if (!draft.enforceIntegrity && (draft.cascadeUpdate || draft.cascadeDelete)) return "Les cascades nécessitent l'intégrité référentielle.";
  return null;
}

/** Type de relation proposé automatiquement à la création : clé côté enfant ⇒ un-à-un, sinon un-à-plusieurs (comme Access). */
export function inferRelationType(child: DataModelField): DataRelationType {
  return isKeyField(child) ? "one-to-one" : "one-to-many";
}

export function emptyRelation(id: string, parent: DataModel, parentField: string, child: DataModel, childField: string): DataRelation {
  const cf = child.fields.find((f) => f.name === childField);
  return {
    id, name: relationName(parent, child),
    parentModelId: parent.id, parentField, childModelId: child.id, childField,
    type: cf ? inferRelationType(cf) : "one-to-many",
    enforceIntegrity: false, cascadeUpdate: false, cascadeDelete: false, joinType: 1,
  };
}

/** Relations qui touchent un modèle. */
export const relationsOfModel = (relations: DataRelation[], modelId: string) =>
  relations.filter((r) => r.parentModelId === modelId || r.childModelId === modelId);

/** Supprime les relations d'un modèle supprimé. */
export const dropModelRelations = (relations: DataRelation[], modelId: string) =>
  relations.filter((r) => r.parentModelId !== modelId && r.childModelId !== modelId);

/**
 * Resynchronise les relations après modification des champs d'un modèle :
 * les relations dont un champ a disparu sont supprimées ; si `renames` est fourni, elles suivent le renommage.
 */
export function syncRelationsAfterFieldChange(
  relations: DataRelation[], model: DataModel, renames: Record<string, string> = {},
): DataRelation[] {
  const has = (name: string) => model.fields.some((f) => f.name === name);
  return relations.flatMap((r) => {
    const next = { ...r };
    if (r.parentModelId === model.id) { next.parentField = renames[r.parentField] ?? r.parentField; if (!has(next.parentField)) return []; }
    if (r.childModelId === model.id) { next.childField = renames[r.childField] ?? r.childField; if (!has(next.childField)) return []; }
    return [next];
  });
}

/**
 * Détecte les relations probables par convention de nommage :
 * un champ `client_id`, `idClient` ou `clientId` d'un modèle pointe vers le champ clé du modèle « client(s) ».
 */
export function detectRelations(models: DataModel[], existing: DataRelation[], newId: () => string): DataRelation[] {
  const norm = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  /** Formes singulières plausibles d'un nom (clients → client, commandes → commande/command, categories → category). */
  const forms = (v: string): Set<string> => {
    const out = new Set<string>([v]);
    if (/ies$/.test(v)) out.add(v.replace(/ies$/, "y"));
    if (/(s|x)$/.test(v)) out.add(v.slice(0, -1));
    if (/es$/.test(v)) out.add(v.slice(0, -2));
    return out;
  };
  const matches = (a: string, b: string) => { const fb = forms(b); return [...forms(a)].some((x) => fb.has(x)); };
  const found: DataRelation[] = [];
  for (const child of models) {
    for (const cf of child.fields) {
      const raw = cf.name;
      const m = /^(?:id[_-]?)(.+)$/i.exec(raw) ?? /^(.+?)[_-]?id$/i.exec(raw);
      if (!m || !m[1]) continue;
      const target = norm(m[1]);
      if (!target) continue;
      const parent = models.find((p) => p.id !== child.id && matches(norm(p.name), target))
        ?? models.find((p) => p.id !== child.id && matches(norm(p.id), target));
      if (!parent) continue;
      const pf = parent.fields.find(isKeyField) ?? parent.fields.find((f) => fieldsCompatible(f, cf));
      if (!pf || !fieldsCompatible(pf, cf)) continue;
      const draft = emptyRelation(newId(), parent, pf.name, child, cf.name);
      draft.type = "one-to-many";
      if (validateRelation(models, [...existing, ...found], draft) === null) found.push(draft);
    }
  }
  return found;
}

/* ─────────────── Intégrité référentielle (logique réutilisable par le CRUD) ─────────────── */

const same = (a: unknown, b: unknown) => a === b || (a != null && b != null && String(a) === String(b));
const isBlank = (v: unknown) => v === null || v === undefined || v === "";

export interface IntegrityResult { ok: boolean; error?: string }

/** Insertion/modification d'un enregistrement enfant : la valeur de clé étrangère doit exister côté parent. */
export function checkChildWrite(
  models: DataModel[], relations: DataRelation[], childModelId: string, record: RelationRecord, store: RelationStore,
): IntegrityResult {
  for (const r of relations) {
    if (r.childModelId !== childModelId || !r.enforceIntegrity) continue;
    const value = record[r.childField];
    if (isBlank(value)) continue;
    const parentRows = store[r.parentModelId] ?? [];
    if (!parentRows.some((row) => same(row[r.parentField], value))) {
      const p = models.find((m) => m.id === r.parentModelId)?.name ?? r.parentModelId;
      return { ok: false, error: `Intégrité référentielle : aucune ligne « ${p}.${r.parentField} » ne vaut « ${String(value)} ».` };
    }
    if (r.type === "one-to-one") {
      const dup = (store[childModelId] ?? []).some((row) => row !== record && same(row[r.childField], value));
      if (dup) return { ok: false, error: `Relation un-à-un : la valeur « ${String(value)} » est déjà utilisée dans « ${r.childField} ».` };
    }
  }
  return { ok: true };
}

export interface CascadeOperation {
  kind: "delete" | "update";
  modelId: string;
  row: RelationRecord;
  /** Pour `update` : champ et nouvelle valeur. */
  field?: string;
  value?: unknown;
}
export interface CascadePlan extends IntegrityResult { operations: CascadeOperation[] }

/** Suppression d'un enregistrement parent : bloquée, ou plan de suppressions en cascade (récursif, sans boucle). */
export function planParentDelete(
  models: DataModel[], relations: DataRelation[], parentModelId: string, record: RelationRecord, store: RelationStore,
  visited: Set<RelationRecord> = new Set(),
): CascadePlan {
  const operations: CascadeOperation[] = [];
  if (visited.has(record)) return { ok: true, operations };
  visited.add(record);
  for (const r of relations) {
    if (r.parentModelId !== parentModelId || !r.enforceIntegrity) continue;
    const key = record[r.parentField];
    if (isBlank(key)) continue;
    const children = (store[r.childModelId] ?? []).filter((row) => same(row[r.childField], key) && !visited.has(row));
    if (!children.length) continue;
    if (!r.cascadeDelete) {
      const c = models.find((m) => m.id === r.childModelId)?.name ?? r.childModelId;
      return { ok: false, operations: [], error: `Suppression impossible : ${children.length} enregistrement(s) de « ${c} » y font encore référence.` };
    }
    for (const child of children) {
      const sub = planParentDelete(models, relations, r.childModelId, child, store, visited);
      if (!sub.ok) return sub;
      operations.push(...sub.operations, { kind: "delete", modelId: r.childModelId, row: child });
    }
  }
  return { ok: true, operations };
}

/** Modification de la clé d'un parent : bloquée, ou plan de mises à jour en cascade des clés étrangères. */
export function planParentKeyUpdate(
  models: DataModel[], relations: DataRelation[], parentModelId: string, before: RelationRecord, after: RelationRecord, store: RelationStore,
): CascadePlan {
  const operations: CascadeOperation[] = [];
  for (const r of relations) {
    if (r.parentModelId !== parentModelId || !r.enforceIntegrity) continue;
    const oldKey = before[r.parentField], newKey = after[r.parentField];
    if (same(oldKey, newKey) || isBlank(oldKey)) continue;
    const children = (store[r.childModelId] ?? []).filter((row) => same(row[r.childField], oldKey));
    if (!children.length) continue;
    if (!r.cascadeUpdate) {
      const c = models.find((m) => m.id === r.childModelId)?.name ?? r.childModelId;
      return { ok: false, operations: [], error: `Modification impossible : ${children.length} enregistrement(s) de « ${c} » référencent la valeur actuelle de « ${r.parentField} ».` };
    }
    for (const child of children) operations.push({ kind: "update", modelId: r.childModelId, row: child, field: r.childField, value: newKey });
  }
  return { ok: true, operations };
}
