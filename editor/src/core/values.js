// Instantanés de valeurs pour le débogueur : structures JSON sûres (pas de références vivantes), tailles bornées.
const MAX_DEPTH = 4, MAX_ITEMS = 30, MAX_STR = 300;
const instanceType = (v) => { for (const s of Object.getOwnPropertySymbols(v)) if (s.description === "berkios.instance.type") return v[s]; return null; };

export function snapshot(v, depth = 0, seen = new Set()) {
  if (v === null || v === undefined) return null;
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "string") return v.length > MAX_STR ? v.slice(0, MAX_STR) + "…" : v;
  if (typeof v === "function") return { $: "other", s: "fonction" };
  if (typeof v !== "object") return { $: "other", s: String(v) };
  if (v instanceof Error) return { $: "error", message: v.message };
  if (seen.has(v)) return { $: "other", s: "↻ référence circulaire" };
  if (depth >= MAX_DEPTH) return { $: "other", s: "…" };
  seen.add(v);
  try {
    if (Array.isArray(v)) return { $: "list", n: v.length, items: v.slice(0, MAX_ITEMS).map((x) => snapshot(x, depth + 1, seen)) };
    if (v instanceof Map) return { $: "map", n: v.size, entries: [...v].slice(0, MAX_ITEMS).map(([k, x]) => [snapshot(k, depth + 1, seen), snapshot(x, depth + 1, seen)]) };
    const type = instanceType(v);
    const fields = {};
    for (const k of Object.keys(v).slice(0, MAX_ITEMS)) fields[k] = snapshot(v[k], depth + 1, seen);
    return { $: "obj", type, fields };
  } finally { seen.delete(v); }
}

export function snapshotType(s) {
  if (s === null) return "null";
  if (typeof s === "number") return Number.isInteger(s) ? "Int" : "Float";
  if (typeof s === "boolean") return "Bool";
  if (typeof s === "string") return "Text";
  return { list: "List", map: "Map", error: "Error", other: "?" }[s.$] ?? s.type ?? "Objet";
}

export function formatSnapshot(s, max = 120) {
  const f = (x) => {
    if (x === null) return "null";
    if (typeof x === "string") return JSON.stringify(x);
    if (typeof x !== "object") return String(x);
    switch (x.$) {
      case "list": return `[${x.items.map(f).join(", ")}${x.n > x.items.length ? ", …" : ""}]`;
      case "map": return `{${x.entries.map(([k, v]) => `${f(k)} → ${f(v)}`).join(", ")}${x.n > x.entries.length ? ", …" : ""}}`;
      case "error": return `Erreur(${JSON.stringify(x.message)})`;
      case "obj": return `${x.type ?? "Objet"}{${Object.entries(x.fields).map(([k, v]) => `${k}: ${f(v)}`).join(", ")}}`;
      default: return x.s ?? "?";
    }
  };
  const t = f(s);
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
}

/** Résout `a.b[0]` dans une liste de variables [[nom, instantané]] : variable, champ, index. Retourne { found, value }. */
export function resolvePath(vars, expr) {
  const m = /^\s*([\p{L}_][\p{L}\p{N}_]*)((?:\.[\p{L}_][\p{L}\p{N}_]*|\[\s*(?:\d+|"[^"]*")\s*\])*)\s*$/u.exec(String(expr));
  if (!m) return { found: false, error: "Expression non prise en charge : utilisez variable, variable.champ ou variable[0]." };
  const base = vars.find(([n]) => n === m[1]);
  if (!base) return { found: false };
  let cur = base[1];
  for (const part of m[2].match(/\.[\p{L}_][\p{L}\p{N}_]*|\[[^\]]+\]/gu) ?? []) {
    if (cur === null || typeof cur !== "object") return { found: false };
    if (part[0] === ".") {
      const k = part.slice(1);
      if (cur.$ === "obj" && k in cur.fields) cur = cur.fields[k]; else return { found: false };
    } else {
      const raw = part.slice(1, -1).trim();
      if (cur.$ === "list" && /^\d+$/.test(raw) && Number(raw) < cur.items.length) cur = cur.items[Number(raw)];
      else if (cur.$ === "map") { const key = raw.replace(/^"|"$/g, ""); const e = cur.entries.find(([k]) => k === key || String(k) === key); if (!e) return { found: false }; cur = e[1]; }
      else return { found: false };
    }
  }
  return { found: true, value: cur };
}
