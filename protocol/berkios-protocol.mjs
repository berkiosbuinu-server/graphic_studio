// BERKIOS Runtime Protocol (BRP) v1 — implémentation de référence côté moteur.
// Spécification : docs/PROTOCOLE_RUNTIME_v1.md. Aucune dépendance (Node.js seul).
// Ce module est la référence : le client Dart (runtime_flutter/berkios_client) doit se comporter
// de façon identique sur les vecteurs de protocol/vectors/*.json.

export const PROTOCOL_VERSION = 1;

export class ProtocolError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isStr = (v) => typeof v === "string" && v.length > 0;

/** Messages client → moteur et moteur → client, avec leurs champs obligatoires. */
const SHAPES = {
  hello:    (m) => Number.isInteger(m.v),
  init:     (m) => isObj(m.app) && Array.isArray(m.interfaces) && m.interfaces.every((i) => isObj(i) && isStr(i.id) && Array.isArray(i.widgets)),
  patch:    (m) => Number.isInteger(m.seq) && Array.isArray(m.ops) && m.ops.every(validOp),
  cmd:      (m) => Number.isInteger(m.seq) && isStr(m.name),
  service:  (m) => isStr(m.id) && isStr(m.name),
  event:    (m) => isStr(m.iface) && isStr(m.id) && isStr(m.name),
  result:   (m) => isStr(m.id) && typeof m.ok === "boolean",
  viewport: (m) => Number(m.w) > 0 && Number(m.h) > 0,
  error:    (m) => isStr(m.code),
  bye:      () => true,
};

function validOp(op) {
  if (!isObj(op) || !isStr(op.iface)) return false;
  if (op.op === "set") return isStr(op.id) && isStr(op.path) && "value" in op;
  if (op.op === "add") return isObj(op.node) && isStr(op.node.id) && (op.index === undefined || Number.isInteger(op.index));
  if (op.op === "remove") return isStr(op.id);
  return false;
}

export function validateMessage(m) {
  if (!isObj(m) || typeof m.t !== "string") throw new ProtocolError("bad_message", "message sans champ « t »");
  const check = SHAPES[m.t];
  if (!check) throw new ProtocolError("unknown_type", `type de message inconnu : ${m.t}`);
  if (!check(m)) throw new ProtocolError("bad_shape", `message « ${m.t} » invalide`);
  return m;
}

/** Une ligne JSON terminée par \n (JSON Lines). */
export const encode = (msg) => JSON.stringify(validateMessage(msg)) + "\n";

export function decode(line) {
  let msg;
  try { msg = JSON.parse(line); } catch { throw new ProtocolError("bad_json", "ligne JSON invalide"); }
  return validateMessage(msg);
}

/** Chemin pointé « style.color » → ["style","color"]. Refuse les clés dangereuses. */
export function parsePath(path) {
  const parts = String(path).split(".");
  if (!parts.length || parts.some((p) => !p || FORBIDDEN_KEYS.has(p))) throw new ProtocolError("bad_path", `chemin invalide : ${path}`);
  return parts;
}

/**
 * Construit le message `init` à partir d'un projet .berkios.json (schéma 1.x), comme le fait le générateur Flutter.
 * Le code BERKIOS (propriété `script` des composants et des interfaces) n'est PAS transmis au client : il ne sert
 * qu'au moteur. `withScripts: true` le conserve (usage interne du moteur pour indexer les sources).
 */
export function buildInit(project, { withScripts = false } = {}) {
  const cleanWidget = (w) => { const c = structuredClone(w); if (!withScripts) delete c.script; return c; };
  const fallback = {
    id: "main", name: project.name || "Accueil", kind: "page",
    canvas: project.canvas || { width: 1280, height: 800, background: "#ffffff" },
    widgets: Array.isArray(project.widgets) ? project.widgets : [],
  };
  const src = Array.isArray(project.interfaces) && project.interfaces.length ? project.interfaces : [fallback];
  const interfaces = src.map((it, i) => ({
    id: String(it.id || `interface_${i + 1}`),
    name: String(it.name || `Interface ${i + 1}`),
    kind: ["page", "modal", "drawer"].includes(it.kind) ? it.kind : "page",
    canvas: it.canvas || fallback.canvas,
    layout: it.layout || project.layout || { mode: "absolute" },
    ...(withScripts && it.script ? { script: structuredClone(it.script) } : {}),
    widgets: (Array.isArray(it.widgets) ? it.widgets : []).map(cleanWidget),
  }));
  return {
    t: "init", v: PROTOCOL_VERSION,
    app: {
      name: project.name || "Application BERKIOS",
      mainInterfaceId: project.mainInterfaceId || interfaces.find((i) => i.kind === "page")?.id || interfaces[0].id,
    },
    interfaces,
  };
}

/** Arbre de composants tenu à jour par application des `patch`. Même sémantique que tree.dart. */
export class TreeStore {
  constructor() { this.interfaces = new Map(); this.app = null; this.lastSeq = 0; }

  load(init) {
    validateMessage(init);
    this.app = init.app;
    this.interfaces = new Map(init.interfaces.map((i) => [i.id, structuredClone(i)]));
    this.lastSeq = 0;
  }

  widgets(ifaceId) { return this.interfaces.get(ifaceId)?.widgets ?? null; }
  get(ifaceId, id) { return this.widgets(ifaceId)?.find((w) => w.id === id) ?? null; }

  /** Applique un `patch` ; renvoie le nombre d'opérations appliquées. Les opérations sur cible inconnue sont ignorées (pas d'exception) car un événement peut croiser une suppression. */
  apply(patch) {
    validateMessage(patch);
    if (patch.seq <= this.lastSeq) throw new ProtocolError("stale_seq", `seq ${patch.seq} ≤ dernier ${this.lastSeq}`);
    const applied = this.applyOps(patch.ops);
    this.lastSeq = patch.seq;
    return applied;
  }

  /** Applique des opérations sans numéro de séquence (utilisé par le moteur, qui numérote à l'émission). Atomique vis-à-vis des chemins invalides. */
  applyOps(ops) {
    for (const op of ops) if (op.op === "set") parsePath(op.path);
    let applied = 0;
    for (const op of ops) {
      const list = this.widgets(op.iface);
      if (!list) continue;
      if (op.op === "set") {
        const w = list.find((x) => x.id === op.id);
        if (!w) continue;
        const parts = parsePath(op.path);
        let cur = w;
        for (const p of parts.slice(0, -1)) { if (!isObj(cur[p])) cur[p] = {}; cur = cur[p]; }
        cur[parts.at(-1)] = structuredClone(op.value);
        applied++;
      } else if (op.op === "add") {
        if (list.some((x) => x.id === op.node.id)) continue;
        const idx = op.index === undefined ? list.length : Math.max(0, Math.min(op.index, list.length));
        list.splice(idx, 0, structuredClone(op.node));
        applied++;
      } else if (op.op === "remove") {
        const i = list.findIndex((x) => x.id === op.id);
        if (i >= 0) { list.splice(i, 1); applied++; }
      }
    }
    return applied;
  }
}
