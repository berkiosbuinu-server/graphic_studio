import { embedProjectImages, copyProjectAssets } from "./project-assets.mjs";
import { normalizeRichText } from "./engines/site/richtext.generated.mjs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sanitizeProjectLibraries } from "./libraries.mjs";
import { buildDartSchema } from "./dart-schema.mjs";
import { buildAppBundle } from "../compiler/src/app-bundle.mjs";
import { createHash } from "node:crypto";
import { loadExtensionRegistry, resolveProjectExtensions, extensionDirectory, EXTENSION_IMPORT_RE } from "./extensions.mjs";

/** Version de la distribution BERKIOS GRAPHIC (VERSION.txt à la racine), jamais écrite en dur dans le générateur. */
export const DISTRIBUTION_VERSION = (() => {
  try { return readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "VERSION.txt"), "utf8").trim() || "inconnue"; }
  catch { return "inconnue"; }
})();

const GENERATED_README_RUNTIME_NOTE = "Le runtime BERKIOS (identique pour tous les types d'application) prend en charge les interfaces, les styles, les actions configurées, les modèles de données avec données initiales (seed) et les actions SQLite data-create/read/update/delete. Les actions Excel nécessitent une intégration spécifique à la plateforme.";
const dart = (value) => JSON.stringify(String(value ?? "")).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const safeName = (value) => String(value || "berkios_app").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48) || "berkios_app";
const titleCase = (value) => String(value || "Application BERKIOS").replace(/'/g, "\\'");
const DEFAULT_GENERATED_THEME = {
  name: "Océan", mode: "auto",
  color: { primary: "#2563eb", onPrimary: "#ffffff", surface: "#ffffff", surfaceAlt: "#f5f7fb", text: "#172033", textMuted: "#566074", border: "#e2e6f0", success: "#0f7a57", warning: "#a45f0a", danger: "#c8312f", focusRing: "#2563eb" },
  colorDark: { primary: "#7aa2ff", onPrimary: "#101a33", surface: "#111827", surfaceAlt: "#1f2937", text: "#f3f4f6", textMuted: "#c0c8d5", border: "#374151", success: "#55d6a0", warning: "#f6c56b", danger: "#ff8585", focusRing: "#9bb8ff" },
  typography: { fontFamily: "Roboto", baseSize: 14, headingScale: 1.25, lineHeight: 1.4 },
  spacing: { unit: 8, radius: 10, controlHeight: 44 },
  states: { hover: "#1d4ed8", disabledOpacity: 0.55, focusWidth: 2 },
};

const EXCEL_MEDIA_URI = /^data:image\/(?:png|jpeg|gif|bmp|webp);base64,[A-Za-z0-9+/=]+$/i;
/**
 * Médias Excel (images, fonds) des interfaces importées : chaque image n'est embarquée qu'une fois (clé « m0 », « m1 »…)
 * et référencée par `imageKey` / `backgroundImageKey`. Lu par le runtime Dart (`_mediaBytes`).
 */
function createExcelMediaRegistry(project) {
  const keys = new Map();
  const registry = project?.excelMediaRegistry && typeof project.excelMediaRegistry === "object" ? project.excelMediaRegistry : {};
  const keyOf = (uri) => {
    if (typeof uri !== "string" || !EXCEL_MEDIA_URI.test(uri)) return null;
    let key = keys.get(uri);
    if (!key) { key = `m${keys.size}`; keys.set(uri, key); }
    return key;
  };
  const dataOf = (item) => (typeof item?.imageData === "string" && item.imageData) || (item?.assetId && typeof registry[item.assetId]?.data === "string" ? registry[item.assetId].data : null);
  const slimLayer = (layer, depth = 0) => {
    if (!layer || typeof layer !== "object") return null;
    const out = { kind: String(layer.kind || "shape") };
    for (const k of ["x", "y", "width", "height", "zOrder", "rotation"]) if (layer[k] !== undefined && layer[k] !== null && Number.isFinite(Number(layer[k]))) out[k] = Number(layer[k]);
    if (layer.flipH === true) out.flipH = true;
    if (layer.flipV === true) out.flipV = true;
    if (typeof layer.text === "string" && layer.text) out.text = layer.text.slice(0, 2000);
    const key = keyOf(dataOf(layer));
    if (key) out.imageKey = key;
    if (layer.textStyle && typeof layer.textStyle === "object") {
      const ts = layer.textStyle, t = {};
      if (Number.isFinite(Number(ts.fontSize))) t.fontSize = Number(ts.fontSize);
      if (ts.fontWeight === "bold") t.fontWeight = "bold";
      if (ts.fontStyle === "italic") t.fontStyle = "italic";
      if (ts.textDecoration === "underline") t.textDecoration = "underline";
      if (typeof ts.color === "string" && /^#[0-9a-f]{6}$/i.test(ts.color)) t.color = ts.color;
      if (typeof ts.fontFamily === "string" && ts.fontFamily) t.fontFamily = ts.fontFamily.slice(0, 80);
      if (Object.keys(t).length) out.textStyle = t;
    }
    if (depth < 6 && Array.isArray(layer.children)) {
      const children = layer.children.slice(0, 200).map((child) => slimLayer(child, depth + 1)).filter(Boolean);
      if (children.length) out.children = children;
    }
    return out;
  };
  return {
    drawing(raw) {
      if (!raw || typeof raw !== "object") return null;
      const out = slimLayer(raw);
      if (!out) return null;
      delete out.x; delete out.y; delete out.width; delete out.height;
      if (Array.isArray(raw.composite)) {
        const composite = raw.composite.slice(0, 200).map((layer) => slimLayer(layer)).filter(Boolean);
        if (composite.length) out.composite = composite;
      }
      return out.imageKey || out.composite ? out : null;
    },
    canvas(raw) {
      const canvas = raw && typeof raw === "object" ? { ...raw } : { width: 1280, height: 800, background: "#ffffff" };
      const key = keyOf(canvas.backgroundImage);
      delete canvas.backgroundImage;
      if (key) canvas.backgroundImageKey = key;
      return canvas;
    },
    media() { return Object.fromEntries([...keys].map(([uri, key]) => [key, uri])); },
  };
}

function normalizeGeneratedTheme(raw) {
  const validHex = (value) => typeof value === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
  const palette = (input, fallback) => Object.fromEntries(Object.entries(fallback).map(([key, value]) => [key, validHex(input?.[key]) ? (input[key].length === 4 ? `#${[...input[key].slice(1)].map((ch) => ch + ch).join("")}` : input[key].toLowerCase()) : value]));
  const bounded = (value, fallback, min, max) => typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  const typography = raw?.typography && typeof raw.typography === "object" ? raw.typography : {};
  const spacing = raw?.spacing && typeof raw.spacing === "object" ? raw.spacing : {};
  const states = raw?.states && typeof raw.states === "object" ? raw.states : {};
  const hover = validHex(states.hover) ? (states.hover.length === 4 ? `#${[...states.hover.slice(1)].map((ch) => ch + ch).join("")}` : states.hover.toLowerCase()) : DEFAULT_GENERATED_THEME.states.hover;
  return {
    name: typeof raw?.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 80) : DEFAULT_GENERATED_THEME.name,
    mode: ["light", "dark", "auto"].includes(raw?.mode) ? raw.mode : "auto",
    color: palette(raw?.color, DEFAULT_GENERATED_THEME.color), colorDark: palette(raw?.colorDark, DEFAULT_GENERATED_THEME.colorDark),
    typography: {
      fontFamily: typeof typography.fontFamily === "string" && /^[\w ,\-"']{1,80}$/.test(typography.fontFamily) ? typography.fontFamily : DEFAULT_GENERATED_THEME.typography.fontFamily,
      baseSize: bounded(typography.baseSize, DEFAULT_GENERATED_THEME.typography.baseSize, 10, 32),
      headingScale: bounded(typography.headingScale, DEFAULT_GENERATED_THEME.typography.headingScale, 1, 2),
      lineHeight: bounded(typography.lineHeight, DEFAULT_GENERATED_THEME.typography.lineHeight, 1, 2.5),
    },
    spacing: { unit: bounded(spacing.unit, 8, 2, 24), radius: bounded(spacing.radius, 10, 0, 32), controlHeight: bounded(spacing.controlHeight, 44, 28, 80) },
    states: { hover, disabledOpacity: bounded(states.disabledOpacity, 0.55, 0.2, 0.9), focusWidth: bounded(states.focusWidth, 2, 1, 5) },
  };
}

const NUMERIC_FIELD_TYPES = new Set(["number", "INTEGER", "DECIMAL", "CURRENCY", "PERCENTAGE", "AUTONUMBER"]);
export function analyzeProject(project) {
  const errors = [];
  const warnings = [];
  if (!project || typeof project !== "object" || Array.isArray(project)) errors.push("Le projet doit être un objet JSON.");
  if (!project?.name || typeof project.name !== "string") errors.push("Le projet doit avoir un nom.");
  if (!["1.0", "1.1", "1.2", "1.3"].includes(String(project?.schemaVersion))) errors.push("Version schemaVersion non prise en charge (1.0, 1.1, 1.2, 1.3).");
  if (!Array.isArray(project?.widgets)) errors.push("Le projet doit contenir une liste widgets.");
  const targets = Array.isArray(project?.targets) ? project.targets : [];
  if (!targets.length) errors.push("Aucune plateforme cible n'est configurée.");
  const supported = new Set(["windows", "macos", "linux", "android", "ios", "web", "excel"]);
  for (const target of targets) if (!supported.has(target)) errors.push(`Plateforme inconnue : ${target}`);
  const allProjectWidgets = [ ...(Array.isArray(project?.widgets) ? project.widgets : []), ...(Array.isArray(project?.interfaces) ? project.interfaces.flatMap((iface) => Array.isArray(iface?.widgets) ? iface.widgets : []) : []) ];
  const hasAdvancedSchema13 = project?.layout?.mode === "flex" || project?.layout?.mode === "grid" || (Array.isArray(project?.interfaces) && project.interfaces.some((iface) => iface?.layout?.mode === "flex" || iface?.layout?.mode === "grid")) || (Array.isArray(project?.dataModels) && project.dataModels.length > 0) || allProjectWidgets.some((w) => Array.isArray(w?.events) && w.events.length > 0);
  if (String(project?.schemaVersion) === "1.3" && hasAdvancedSchema13) warnings.push("Le runtime prend en charge les dispositions flex/grille, les événements load/change/submit, les actions SQLite génériques et les liaisons simples ; les règles métier complexes et la compilation native restent à valider dans l’application cible.");
  if (project?.mode === "excel" || targets.includes("excel")) warnings.push("Le projet utilise le mode Excel ; les API Office/Excel ne sont pas disponibles dans une application Flutter autonome.");
  const modelIds = new Set();
  const modelFields = new Map();
  const allowedFieldTypes = new Set(["string", "number", "boolean", "date", "TEXT", "INTEGER", "DECIMAL", "CURRENCY", "PERCENTAGE", "AUTONUMBER", "BOOLEAN", "DATE", "TIME", "DATETIME", "EMAIL", "PHONE", "HYPERLINK", "DROPDOWN", "FORMULA", "IMAGE", "FILE", "JSON"]);
  if (project?.dataModels !== undefined && !Array.isArray(project.dataModels)) errors.push("dataModels doit être une liste.");
  for (const model of Array.isArray(project?.dataModels) ? project.dataModels : []) {
    if (!model || typeof model !== "object" || Array.isArray(model)) { errors.push("Un modèle de données doit être un objet."); continue; }
    if (typeof model.id !== "string" || !model.id.trim()) errors.push("Un modèle de données doit avoir un identifiant non vide.");
    else if (modelIds.has(model.id)) errors.push(`Identifiant de modèle dupliqué : ${model.id}`);
    else modelIds.add(model.id);
    if (model.persistence !== undefined && !["memory", "sqlite"].includes(model.persistence)) errors.push(`Persistance inconnue pour le modèle « ${model.id} » : ${model.persistence}`);
    if (!Array.isArray(model.fields)) { errors.push(`Le modèle « ${model.id || "?"} » doit contenir une liste fields.`); continue; }
    const names = new Set();
    for (const field of model.fields) {
      if (!field || typeof field !== "object" || Array.isArray(field)) { errors.push(`Un champ du modèle « ${model.id || "?"} » doit être un objet.`); continue; }
      if (typeof field.name !== "string" || !field.name.trim()) { errors.push(`Un champ du modèle « ${model.id || "?"} » doit avoir un nom non vide.`); continue; }
      if (names.has(field.name)) errors.push(`Champ dupliqué « ${field.name} » dans le modèle « ${model.id} ».`);
      names.add(field.name);
      if (!allowedFieldTypes.has(field.type)) errors.push(`Type « ${field.type} » invalide pour ${model.id}.${field.name} (string, number, boolean, date ou types du Studio : TEXT, INTEGER, DECIMAL, CURRENCY… attendus).`);
      if (field.required !== undefined && typeof field.required !== "boolean") errors.push(`Le champ ${model.id}.${field.name} doit avoir required de type booléen.`);
    }
    if (model.seed !== undefined) {
      if (!Array.isArray(model.seed)) errors.push(`Le champ seed du modèle « ${model.id} » doit être une liste d'enregistrements.`);
      else {
        if (model.persistence !== "sqlite") warnings.push(`Les données initiales (seed) du modèle « ${model.id} » sont ignorées : la persistance « sqlite » est requise.`);
        const declared = new Map(model.fields.filter((f) => f && typeof f.name === "string").map((f) => [f.name, f]));
        model.seed.forEach((record, index) => {
          const where = `seed[${index}] du modèle « ${model.id} »`;
          if (!record || typeof record !== "object" || Array.isArray(record)) { errors.push(`${where} doit être un objet.`); return; }
          for (const [key, value] of Object.entries(record)) {
            const field = declared.get(key);
            if (!field) { errors.push(`${where} : champ inconnu « ${key} ».`); continue; }
            if (value === null || value === undefined) continue;
            const okType = field.type === "number" ? typeof value === "number" && Number.isFinite(value) : field.type === "boolean" ? typeof value === "boolean" : typeof value === "string";
            if (!okType) errors.push(`${where} : « ${key} » doit être de type ${field.type}.`);
          }
          for (const field of declared.values()) if (field.required === true && (record[field.name] === undefined || record[field.name] === null || String(record[field.name]).trim() === "")) errors.push(`${where} : le champ obligatoire « ${field.name} » est absent.`);
        });
      }
    }
    if (typeof model.id === "string") modelFields.set(model.id, names);
  }
  const interfaceWidgets = Array.isArray(project?.interfaces)
    ? project.interfaces.flatMap((iface) => Array.isArray(iface?.widgets) ? iface.widgets : [])
    : [];
  const widgetsToValidate = interfaceWidgets.length ? interfaceWidgets : (Array.isArray(project?.widgets) ? project.widgets : []);
  if (widgetsToValidate.length) {
    const ids = new Set();
    for (const w of widgetsToValidate) {
      if (!w || typeof w !== "object") { errors.push("Un composant n'est pas un objet."); continue; }
      if (typeof w.id !== "string" || !w.id) errors.push("Un composant n'a pas d'identifiant.");
      else if (ids.has(w.id)) errors.push(`Identifiant de composant dupliqué : ${w.id}`);
      else ids.add(w.id);
      if (w.type === "datepicker") warnings.push(`Le sélecteur de date « ${w.id} » n'est pas encore pris en charge par l'export Flutter : il est rendu comme texte et les commandes dp-* y sont indisponibles. Il fonctionne dans le Studio (aperçu) et dans l'export site web.`);
      else if (!["label", "button", "input", "checkbox", "table", "panel", "switch", "dropdown", "select", "slider", "radio", "chart", "kpi", "image", "video", "datatable"].includes(w.type)) warnings.push(`Type de composant « ${w.type} » rendu comme texte.`);
      if (w.type === "chart" && w.chartDataModelId) {
        if (!modelIds.has(w.chartDataModelId)) errors.push(`Modèle « ${w.chartDataModelId} » introuvable pour le graphique « ${w.id} ».`);
        else {
          const fields = modelFields.get(w.chartDataModelId);
          if (!w.chartLabelField || !fields?.has(w.chartLabelField)) errors.push(`Champ des libellés manquant ou introuvable pour le graphique « ${w.id} ».`);
          if (!w.chartValueField || !fields?.has(w.chartValueField)) errors.push(`Champ des valeurs manquant ou introuvable pour le graphique « ${w.id} ».`);
          if (w.chartValueField && fields?.has(w.chartValueField)) {
            const model = (project.dataModels || []).find((m) => m.id === w.chartDataModelId);
            const field = model?.fields?.find((f) => f.name === w.chartValueField);
            if (field && !NUMERIC_FIELD_TYPES.has(field.type)) errors.push(`Le champ du graphique « ${w.chartValueField} » doit être numérique.`);
          }
        }
      }
      if (w.type === "kpi" && w.kpiDataModelId) {
        if (!modelIds.has(w.kpiDataModelId)) errors.push(`Modèle « ${w.kpiDataModelId} » introuvable pour le KPI « ${w.id} ».`);
        else if (w.kpiAggregation !== "count" && (!w.kpiField || !modelFields.get(w.kpiDataModelId)?.has(w.kpiField))) errors.push(`Champ numérique manquant ou introuvable pour le KPI « ${w.id} ».`);
        else if (w.kpiField && modelFields.get(w.kpiDataModelId)?.has(w.kpiField)) {
          const model = (project.dataModels || []).find((m) => m.id === w.kpiDataModelId);
          const field = model?.fields?.find((f) => f.name === w.kpiField);
          if (field && !NUMERIC_FIELD_TYPES.has(field.type)) errors.push(`Le champ du KPI « ${w.kpiField} » doit être numérique.`);
        }
        if (w.kpiAggregation !== undefined && !["sum", "avg", "count", "min", "max"].includes(w.kpiAggregation)) errors.push(`Agrégation KPI invalide : ${w.kpiAggregation}.`);
      }
      const emptyBinding = w.binding && typeof w.binding === "object" && !Array.isArray(w.binding) && Object.keys(w.binding).length === 0;
      if (w.binding !== undefined && !emptyBinding) {
        const binding = w.binding;
        if (!binding || typeof binding !== "object" || Array.isArray(binding)) errors.push(`Liaison de données invalide sur le composant « ${w.id} ».`);
        else {
          const modelId = binding.modelId;
          const fieldName = binding.field;
          if (typeof modelId !== "string" || !modelIds.has(modelId)) errors.push(`Modèle « ${modelId ?? ""} » introuvable pour la liaison du composant « ${w.id} ».`);
          else if (typeof fieldName !== "string" || !modelFields.get(modelId)?.has(fieldName)) errors.push(`Champ « ${fieldName ?? ""} » introuvable dans le modèle « ${modelId} » (composant « ${w.id} »).`);
          if (binding.direction !== undefined && !["two-way", "read", "write"].includes(binding.direction)) errors.push(`Direction de liaison invalide sur le composant « ${w.id} » : ${binding.direction}.`);
        }
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings, summary: { name: project?.name ?? "", schemaVersion: project?.schemaVersion ?? "", mode: project?.mode ?? "excel", targets, widgetCount: interfaceWidgets.length || (Array.isArray(project?.widgets) ? project.widgets.length : 0), interfaceCount: Array.isArray(project?.interfaces) ? project.interfaces.length : 1, generator: "runtime" } };
}

function flutterIconExpression(raw) {
  const value = String(raw || "");
  if (!value.startsWith("bg:")) return null;
  const key = value.slice(3);
  const parts = key.split(":");
  const family = parts.length > 1 ? parts[0] : "material";
  const name = (parts.length > 1 ? parts.slice(1).join(":") : key).toLowerCase();
  if (!/^[a-z][a-z0-9_]*$/.test(name)) return null;
  if (family === "cupertino") return `const Icon(CupertinoIcons.${name})`;
  if (family === "material") return `const Icon(Icons.${name})`;
  return null;
}

/** Style de cellule utile à l'impression : gras, alignement, fond uni, bordure (forme compacte), ou null. */
function printStyleOf(cell) {
  const st = cell && typeof cell === "object" ? cell.style : null;
  if (!st || typeof st !== "object") return null;
  const out = {};
  if (st.font?.bold) out.b = true;
  const h = st.alignment?.horizontal;
  if (h === "center" || h === "right" || h === "left") out.h = h;
  if (st.fill?.patternType === "solid" && typeof st.fill.fgColor === "string" && /^[0-9a-fA-F]{6,8}$/.test(st.fill.fgColor)) out.f = st.fill.fgColor.slice(-6).toUpperCase();
  if (st.border && Object.values(st.border).some((b) => b && b.style)) out.bd = true;
  return Object.keys(out).length ? out : null;
}

/**
 * Classeur Excel importé, allégé pour l'application exportée (v0.7.262) : valeurs et formules des cellules (sans styles ni images),
 * tableaux déclarés (ListObject) et état des feuilles. Lu par runtime/berkios_excel_host.dart ; absent pour un projet non importé d'Excel.
 */
export function excelEmbedConfig(project) {
  const sheets = project?.excelWorkbook?.sheets;
  if (!Array.isArray(sheets) || !sheets.length) return {};
  const slimCell = (cell) => {
    let v = cell && typeof cell === "object" && "value" in cell ? cell.value : cell;
    if (v && typeof v === "object") {
      const out = {};
      if (typeof v.formula === "string") out.formula = v.formula;
      if (v.calculatedValue !== undefined && v.calculatedValue !== null) out.calculatedValue = v.calculatedValue;
      if (v.value !== undefined && v.value !== null) out.value = v.value;
      return Object.keys(out).length ? { value: out } : null;
    }
    return v === null || v === undefined || v === "" ? null : v;
  };
  const excelSheetStates = {};
  const outSheets = sheets.filter((sh) => sh && typeof sh.name === "string" && sh.name).map((sh) => {
    excelSheetStates[sh.name] = ["visible", "hidden", "veryHidden"].includes(sh.state) ? sh.state : "visible";
    const cells = {};
    const styles = {};
    for (const [address, cell] of Object.entries(sh.cells || {})) {
      const v = slimCell(cell); if (v !== null) cells[address] = v;
      const st = printStyleOf(cell); if (st) styles[address] = st;
    }
    const out = { name: sh.name, cells };
    // Mise en page pour l'impression / le PDF (v0.7.263) : plage utilisée, zone d'impression, fusions, largeurs, hauteurs, styles.
    if (typeof sh.range === "string") out.range = sh.range;
    if (sh.print && typeof sh.print === "object") out.print = { areas: Array.isArray(sh.print.areas) ? sh.print.areas.filter((a) => typeof a === "string").slice(0, 4) : [], orientation: sh.print.orientation === "landscape" ? "landscape" : "portrait", paperSize: sh.print.paperSize ?? null };
    if (Array.isArray(sh.merges) && sh.merges.length) out.merges = sh.merges.filter((m) => typeof m === "string");
    if (Array.isArray(sh.columns) && sh.columns.length) out.columns = sh.columns.filter((c) => c && Number.isFinite(c.index)).map((c) => ({ index: c.index, width: Number.isFinite(c.width) ? c.width : null, hidden: c.hidden === true }));
    if (Array.isArray(sh.rows) && sh.rows.length) out.rows = sh.rows.filter((r) => r && Number.isFinite(r.index)).map((r) => ({ index: r.index, height: Number.isFinite(r.height) ? r.height : null, hidden: r.hidden === true }));
    if (Object.keys(styles).length) out.styles = styles;
    return out;
  });
  const excelTables = [];
  for (const inv of project?.excelPackage?.inventory?.sheets || []) {
    for (const t of inv?.features?.tables || []) {
      if (inv?.name && t?.name && t?.ref) excelTables.push({ name: String(t.name), sheet: String(inv.name), ref: String(t.ref) });
    }
  }
  const definedNames = (Array.isArray(project.excelWorkbook.definedNames) ? project.excelWorkbook.definedNames : [])
    .filter((n) => n && typeof n.name === "string" && typeof n.formula === "string" && !/#REF!/i.test(n.formula)).map((n) => ({ name: n.name, formula: n.formula }));
  return { excelWorkbook: { sheets: outSheets, definedNames }, excelTables, excelSheetStates };
}

function multiInterfaceDart(project, bundledIconCases = []) {
  const fallbackInterface = {
    id: "main", name: project.name || "Accueil", kind: "page",
    canvas: project.canvas || { width: 1280, height: 800, background: "#ffffff" },
    widgets: Array.isArray(project.widgets) ? project.widgets : [],
  };
  const interfaces = Array.isArray(project.interfaces) && project.interfaces.length
    ? project.interfaces
    : [fallbackInterface];
  const excelMedia = createExcelMediaRegistry(project);
  const config = {
    name: project.name || "Application BERKIOS",
    mainInterfaceId: project.mainInterfaceId || interfaces.find((it) => it.kind === "page")?.id || interfaces[0].id,
    icon: project.icon || null,
    // Import Excel sans thème enregistré : rendu clair (comme le classeur) et police Calibri.
    designTheme: normalizeGeneratedTheme(project.designTheme ?? (Array.isArray(project.excelWorkbook?.sheets) ? { mode: "light", typography: { fontFamily: "Calibri" } } : undefined)),
    dataModels: Array.isArray(project.dataModels) ? project.dataModels : [],
    dataSchema: buildDartSchema(project),
    localAccounts: project.localAccounts && typeof project.localAccounts === "object" ? project.localAccounts : {},
    libraries: sanitizeProjectLibraries(project.libraries),
    layout: project.layout || { mode: "absolute" },
    ...excelEmbedConfig(project),
    interfaces: interfaces.map((it, index) => ({
      id: String(it.id || `interface_${index + 1}`),
      name: String(it.name || `Interface ${index + 1}`),
      kind: ["page", "modal", "drawer"].includes(it.kind) ? it.kind : "page",
      ...Object.fromEntries(["contentHostWidgetId", "sidebarWidgetId", "footerWidgetId", "contentDefaultInterfaceId"].filter(key => typeof it[key] === "string" && it[key]).map(key => [key, it[key]])),
      canvas: excelMedia.canvas(it.canvas),
      layout: it.layout || project.layout || { mode: "absolute" },
      ...(typeof it.script?.source === "string" && it.script.source.trim() ? { script: { language: it.script.language === "en" ? "en" : "fr", source: it.script.source } } : {}),
      windowSettings: {
        minWidth: Number(it.windowSettings?.minWidth) > 0 ? Number(it.windowSettings.minWidth) : 0,
        minHeight: Number(it.windowSettings?.minHeight) > 0 ? Number(it.windowSettings.minHeight) : 0,
        maxWidth: Number(it.windowSettings?.maxWidth) > 0 ? Number(it.windowSettings.maxWidth) : 0,
        maxHeight: Number(it.windowSettings?.maxHeight) > 0 ? Number(it.windowSettings.maxHeight) : 0,
        resizable: it.windowSettings?.resizable !== false,
        showTitleBar: it.windowSettings?.showTitleBar !== false,
        frameless: it.windowSettings?.frameless === true,
        fullscreen: it.windowSettings?.fullscreen === true,
        fixedSize: it.windowSettings?.fixedSize === true,
        fixedWidth: Number(it.windowSettings?.fixedWidth) > 0 ? Number(it.windowSettings.fixedWidth) : 0,
        fixedHeight: Number(it.windowSettings?.fixedHeight) > 0 ? Number(it.windowSettings.fixedHeight) : 0,
        positionX: Number.isFinite(Number(it.windowSettings?.positionX)) ? Number(it.windowSettings.positionX) : null,
        positionY: Number.isFinite(Number(it.windowSettings?.positionY)) ? Number(it.windowSettings.positionY) : null,
        state: ['normal','minimized','maximized'].includes(it.windowSettings?.state) ? it.windowSettings.state : 'normal',
        transition: ['none','fade','slide','scale'].includes(it.windowSettings?.transition) ? it.windowSettings.transition : 'none',
        scrollable: it.windowSettings?.scrollable === true,
        scrollDirection: ['vertical','horizontal','both'].includes(it.windowSettings?.scrollDirection) ? it.windowSettings.scrollDirection : 'vertical',
        scrollContentWidth: Number(it.windowSettings?.scrollContentWidth) > 0 ? Math.min(50000, Math.round(Number(it.windowSettings.scrollContentWidth))) : 0,
        scrollContentHeight: Number(it.windowSettings?.scrollContentHeight) > 0 ? Math.min(50000, Math.round(Number(it.windowSettings.scrollContentHeight))) : 0
      },
      widgets: (Array.isArray(it.widgets) ? it.widgets : []).map(w => ({
        id: String(w.id || "widget"), name: String(w.name || w.id || "widget"), type: String(w.type || "label"), componentId: String(w.componentId || ""), catalogType: String(w.catalogType || ""), script: w.script || null, text: String(w.text || ""), richText: normalizeRichText(w.richText) || null,
        options: Array.isArray(w.options) ? w.options : [], min: Number.isFinite(Number(w.min)) ? Number(w.min) : 0, max: Number.isFinite(Number(w.max)) ? Number(w.max) : 100, step: Number.isFinite(Number(w.step)) && Number(w.step) > 0 ? Number(w.step) : 1,
        x: Number(w.x) || 0, y: Number(w.y) || 0, width: Math.max(24, Number(w.width) || 120), height: Math.max(24, Number(w.height) || 40),
        visible: w.visible !== false, icon: String(w.icon || ""), style: w.style || {},
        ...(w.runtimeAction ? { runtimeAction: w.runtimeAction } : {}), ...(Array.isArray(w.runtimeEvents) ? { runtimeEvents: w.runtimeEvents } : {}),
        validation: w.validation || {}, inputKind: w.inputKind || "text", buttonAction: w.buttonAction || w.action || { type: "none" },
        layout: w.layout || {}, anchors: w.anchors && typeof w.anchors === "object" ? { left: w.anchors.left === true, right: w.anchors.right === true, top: w.anchors.top === true, bottom: w.anchors.bottom === true } : null, events: Array.isArray(w.events) ? w.events : [], binding: w.binding || {},
        chartLabels: Array.isArray(w.chartLabels) ? w.chartLabels : [], chartValues: Array.isArray(w.chartValues) ? w.chartValues : [], chartKind: w.chartKind || "bar", chartDataModelId: String(w.chartDataModelId || ""), chartLabelField: String(w.chartLabelField || ""), chartValueField: String(w.chartValueField || ""), kpiValue: w.kpiValue, kpiUnit: w.kpiUnit || "FC", kpiTrend: w.kpiTrend, kpiDataModelId: String(w.kpiDataModelId || ""), kpiField: String(w.kpiField || ""), kpiAggregation: String(w.kpiAggregation || "sum"),
        ...(excelMedia.drawing(w.excelDrawing) ? { excelDrawing: excelMedia.drawing(w.excelDrawing) } : {}),
        ...(w.excelCell && typeof w.excelCell.sheet === "string" && typeof w.excelCell.address === "string" ? { excelCell: { sheet: w.excelCell.sheet, address: w.excelCell.address } } : {}), ...(w.excelRange && typeof w.excelRange.sheet === "string" && typeof w.excelRange.range === "string" ? { excelRange: { sheet: w.excelRange.sheet, range: w.excelRange.range } } : {}), tableColumns: Array.isArray(w.tableColumns) ? w.tableColumns.map((c) => String(c).trim()).filter(Boolean) : [], tableSearchable: w.tableSearchable === true, tableSortable: w.tableSortable !== false, tablePagination: w.tablePagination === true, tableShowEditButton: w.tableShowEditButton === true, tableShowDeleteButton: w.tableShowDeleteButton === true, tableEditLabel: String(w.tableEditLabel || "Modifier"), tableDeleteLabel: String(w.tableDeleteLabel || "Supprimer"), tableEditCommand: String(w.tableEditCommand || "").trim().slice(0, 120), tableDeleteCommand: String(w.tableDeleteCommand || "").trim().slice(0, 120), tableEditIcon: String(w.tableEditIcon || "✎"), tableDeleteIcon: String(w.tableDeleteIcon || "⌫"), tableEditColor: /^#[0-9a-fA-F]{6}$/.test(w.tableEditColor || "") ? w.tableEditColor : "#2563eb", tableDeleteColor: /^#[0-9a-fA-F]{6}$/.test(w.tableDeleteColor || "") ? w.tableDeleteColor : "#dc2626", tableActionPosition: w.tableActionPosition === "left" ? "left" : "right", tableDisplayMode: w.tableDisplayMode === "excel" ? "excel" : "standard",
        imageSrc: typeof w.imageSrc === "string" && w.imageSrc.length <= 8000000 && /^data:image\/(png|jpeg|gif|webp|bmp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(w.imageSrc) ? w.imageSrc : "", imageAlt: String(w.imageAlt || "").slice(0, 200), imageFit: ["contain", "cover", "fill"].includes(w.imageFit) ? w.imageFit : "contain",
        captureTargetId: String(w.captureTargetId || ""), captureModelId: String(w.captureModelId || ""), captureFacing: w.captureFacing === "front" ? "front" : "back", captureContinuous: w.captureContinuous === true,
        activeTab: Number.isInteger(w.activeTab) && w.activeTab >= 0 ? w.activeTab : 0, tableRowsText: String(w.tableRowsText || "").slice(0, 50000), tableEditable: w.tableEditable === true, progressValue: Number.isFinite(Number(w.progressValue)) ? Math.min(100, Math.max(0, Number(w.progressValue))) : 0, progressIndeterminate: w.progressIndeterminate === true, progressShowLabel: w.progressShowLabel !== false, progressStyle: normalizeProgressStyleName(w.progressStyle, w.componentId), progressColor: /^#[0-9a-f]{6}$/i.test(String(w.progressColor || "")) ? String(w.progressColor) : "", progressCount: Number.isFinite(Number(w.progressCount)) ? Math.min(50, Math.max(2, Math.round(Number(w.progressCount)))) : 0, tooltipTargetId: String(w.tooltipTargetId || ""), pageCount: Number.isFinite(Number(w.pageCount)) ? Math.min(9999, Math.max(1, Math.round(Number(w.pageCount)))) : 10, pageCurrent: Number.isFinite(Number(w.pageCurrent)) ? Math.min(9999, Math.max(1, Math.round(Number(w.pageCurrent)))) : 1, pageTargetId: String(w.pageTargetId || ""), tooltipPlacement: w.tooltipPlacement === "bottom" ? "bottom" : "top",
        dialogOpen: w.dialogOpen === true, panelScroll: w.type === "panel" && ["vertical", "horizontal", "both"].includes(w.panelScroll) ? w.panelScroll : "", hostId: String(w.hostId || ""), hostTab: Number.isInteger(w.hostTab) && w.hostTab >= 0 ? w.hostTab : 0,
      })),
    })),
  };
  const embeddedMedia = excelMedia.media();
  if (Object.keys(embeddedMedia).length) config.excelMedia = embeddedMedia;
  const iconCases = new Map();
  for (const iface of config.interfaces) for (const w of iface.widgets) {
    const expr = flutterIconExpression(w.icon);
    if (expr) {
      const family = w.icon.slice(3).split(":")[0] || "material";
      const rawName = w.icon.slice(3).split(":").slice(1).join(":") || w.icon.slice(3);
      const name = rawName.toLowerCase();
      const data = expr.match(/Icon\((?:const )?(?:Icons|CupertinoIcons)\.([a-z0-9_]+)/);
      if (data) iconCases.set(w.icon, `${family === "cupertino" ? "CupertinoIcons" : "Icons"}.${data[1]}`);
    }
  }
  const customWidgetCases = bundledIconCases.filter(([, expr]) => expr.startsWith("SvgPicture.asset(") || expr.startsWith("Image.asset("));
  for (const [key, expr] of bundledIconCases.filter(([, expr]) => !expr.startsWith("SvgPicture.asset(") && !expr.startsWith("Image.asset("))) iconCases.set(key, expr);
  const cases = [...iconCases.entries()].map(([key, expr]) => `      case ${dart(key)}: return ${expr};`).join("\n");
  const customCases = customWidgetCases.map(([key, expr]) => `      case ${dart(key)}: return ${expr};`).join("\n");
  const configJson = dart(JSON.stringify(config)).replace(/\$/g, "\\$");
  // Modules de code et CetteApplication : analysés ici (JS), exécutés par lib/berkios_app_host.dart. Chaîne vide = aucun module.
  const appModules = Array.isArray(project?.appModules) ? project.appModules : [];
  // `application` n'est CetteApplication que s'il porte du code (`source`) : d'autres projets y rangent d'autres métadonnées (ex. `kind`).
  const appFile = typeof project?.application?.source === "string" ? project.application : null;
  const appBundle = appModules.length || appFile ? buildAppBundle({ appModules, application: appFile }) : null;
  const appBundleJson = appBundle ? dart(JSON.stringify(appBundle)).replace(/\$/g, "\\$") : "''";
  return `import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'dart:io';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'berkios_script.dart';
import 'berkios_adaptator.dart';
import 'berkios_builder.dart' show maxBuiltWidgets;
import 'berkios_app_host.dart';
import 'data_command_runtime.dart';
import 'passo_local_runtime.dart';
import 'berkios_excel_host.dart';
import 'berkios_sheet_pdf.dart';
import 'berkios_pdf.dart';
import 'berkios_datatable.dart';
import 'berkios_progress.dart';
import 'berkios_runapp.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:printing/printing.dart';
import 'package:flutter/cupertino.dart';
import 'package:file_picker/file_picker.dart';
import 'package:image_picker/image_picker.dart';
import 'package:audioplayers/audioplayers.dart';
import 'package:record/record.dart';
import 'package:image/image.dart' as img;
import 'package:path_provider/path_provider.dart';
import 'package:sqflite/sqflite.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:path/path.dart' as p;
import 'package:window_manager/window_manager.dart';

/// Pont entre un composant natif d'extension et l'application générée.
class BerkiosHost {
  /// Écrit la valeur dans le champ cible du composant et déclenche son événement « change ».
  final void Function(String value, String summary) emit;
  /// Affiche un message court (succès ou erreur) à l'utilisateur.
  final void Function(String message, {bool error}) notify;
  /// Ligne sélectionnée du tableau lié au modèle de captureModelId ('' si aucune).
  final String selectedRecordId;
  final String selectedRecordLabel;
  const BerkiosHost({required this.emit, required this.notify, this.selectedRecordId = '', this.selectedRecordLabel = ''});
}

/// Adaptateur SQLite natif utilisé par les commandes SQL BERKIOS.
class _BerkiosGeneratedSqlAdapter implements BerkiosSqlAdapter {
  _BerkiosGeneratedSqlAdapter(this._database);
  final Future<Database> Function() _database;
  static final RegExp _identifier = RegExp(r'^[A-Za-z_][A-Za-z0-9_]*$');

  String _ident(dynamic value) {
    final name = value?.toString() ?? '';
    if (!_identifier.hasMatch(name)) throw ArgumentError('Identifiant SQL invalide : $name');
    return '"$name"';
  }
  Map<String, dynamic> _map(dynamic value, String label) {
    if (value is! Map) throw ArgumentError('$label doit être un objet.');
    return value.map((k, v) => MapEntry(k.toString(), v));
  }
  List<dynamic> _values(Map<String, dynamic> map) => map.values.toList();
  String _where(Map<String, dynamic> filters) => filters.keys.map((k) => '\${_ident(k)} = ?').join(' AND ');

  @override
  Future<dynamic> execute(String command, List<dynamic> args) async {
    final db = await _database();
    switch (command) {
      case 'sql-requete-parametree': {
        if (args.isEmpty || args[0] is! String || (args.length > 1 && args[1] is! List)) throw ArgumentError('SQL et liste de paramètres requis.');
        return {'rows': await db.rawQuery(args[0] as String, args.length > 1 ? List<Object?>.from(args[1] as List) : const [])};
      }
      case 'sql-executer': {
        if (args.isEmpty || args[0] is! String || (args.length > 1 && args[1] is! List)) throw ArgumentError('SQL et paramètres requis.');
        final sql = (args[0] as String).trimLeft().toUpperCase();
        final params = args.length > 1 ? List<Object?>.from(args[1] as List) : <Object?>[];
        if (sql.startsWith('SELECT') || sql.startsWith('PRAGMA') || sql.startsWith('WITH')) return {'rows': await db.rawQuery(args[0] as String, params)};
        return {'changes': await db.rawUpdate(args[0] as String, params)};
      }
      case 'sql-lire': {
        final table = _ident(args.isNotEmpty ? args[0] : null);
        final filters = _map(args.length > 1 ? args[1] : <String, dynamic>{}, 'Filtres');
        return {'rows': await db.query(table.substring(1, table.length - 1), where: filters.isEmpty ? null : _where(filters), whereArgs: _values(filters))};
      }
      case 'sql-inserer': {
        final table = _ident(args.isNotEmpty ? args[0] : null);
        final row = _map(args.length > 1 ? args[1] : null, 'Données');
        if (row.isEmpty) throw ArgumentError('Au moins une colonne est requise.');
        final id = await db.insert(table.substring(1, table.length - 1), row);
        return {'changes': 1, 'lastInsertRowid': id};
      }
      case 'sql-mettre-a-jour': {
        final table = _ident(args.isNotEmpty ? args[0] : null);
        final row = _map(args.length > 1 ? args[1] : null, 'Données');
        final filters = _map(args.length > 2 ? args[2] : null, 'Conditions');
        if (row.isEmpty || filters.isEmpty) throw ArgumentError('Données et conditions non vides requises.');
        return {'changes': await db.update(table.substring(1, table.length - 1), row, where: _where(filters), whereArgs: _values(filters))};
      }
      case 'sql-supprimer': {
        final table = _ident(args.isNotEmpty ? args[0] : null);
        final filters = _map(args.length > 1 ? args[1] : null, 'Conditions');
        if (filters.isEmpty) throw ArgumentError('Suppression sans condition interdite.');
        return {'changes': await db.delete(table.substring(1, table.length - 1), where: _where(filters), whereArgs: _values(filters))};
      }
      case 'sql-transaction': {
        if (args.isNotEmpty && args[0] is! List) throw ArgumentError('La transaction attend une liste d’actions.');
        final actions = args.isEmpty ? const [] : args[0] as List;
        final results = await db.transaction((txn) async {
          final out = <dynamic>[];
          for (final raw in actions) {
            final action = _map(raw, 'Action SQL');
            final sql = action['sql']; final params = action['params'] ?? const [];
            if (sql is! String || params is! List) throw ArgumentError('Action de transaction invalide.');
            final normalized = sql.trimLeft().toUpperCase();
            if (normalized.startsWith('SELECT') || normalized.startsWith('PRAGMA') || normalized.startsWith('WITH')) out.add({'rows': await txn.rawQuery(sql, List<Object?>.from(params))});
            else out.add({'changes': await txn.rawUpdate(sql, List<Object?>.from(params))});
          }
          return out;
        });
        return {'results': results};
      }
      default: throw UnsupportedError('Commande SQL inconnue : $command');
    }
  }
}

/// Adaptateur média natif. Les permissions OS restent gérées par les plugins/manifestes.
class _BerkiosGeneratedMediaAdapter implements BerkiosMediaAdapter {
  final ImagePicker _picker = ImagePicker();
  final AudioRecorder _recorder = AudioRecorder();
  final Map<String, AudioPlayer> _players = {};
  Future<Directory> _directory() async {
    final base = await getApplicationSupportDirectory();
    final dir = Directory(p.join(base.path, 'berkios-media'));
    await dir.create(recursive: true);
    return dir;
  }
  String _path(dynamic value) {
    final path = value is Map ? (value['path'] ?? value['source'] ?? value['uri'])?.toString() : value?.toString();
    if (path == null || path.trim().isEmpty) throw ArgumentError('Chemin de média requis.');
    if (path.startsWith('file://')) return Uri.parse(path).toFilePath();
    return path;
  }
  Map<String, dynamic> _options(dynamic value) => value is Map ? value.map((k, v) => MapEntry(k.toString(), v)) : <String, dynamic>{};
  @override
  Future<dynamic> execute(String command, List<dynamic> args) async {
    switch (command) {
      case 'fichier-choisir': {
        final options = _options(args.isEmpty ? null : args[0]);
        final extensions = options['extensions'] is List ? (options['extensions'] as List).map((e) => e.toString()).toList() : <String>[];
        final result = await FilePicker.platform.pickFiles(
          type: extensions.isEmpty ? FileType.any : FileType.custom,
          allowedExtensions: extensions.isEmpty ? null : extensions,
          allowMultiple: options['multiple'] == true,
          withData: false,
        );
        if (result == null) return {'cancelled': true, 'files': <dynamic>[]};
        return {'cancelled': false, 'files': result.files.map((f) => {'name': f.name, 'path': f.path, 'size': f.size, 'extension': f.extension}).toList()};
      }
      case 'photo-prendre': {
        final options = _options(args.isEmpty ? null : args[0]);
        final photo = await _picker.pickImage(source: ImageSource.camera, imageQuality: (options['quality'] as num?)?.toInt());
        if (photo == null) return {'cancelled': true};
        return {'cancelled': false, 'path': photo.path, 'name': p.basename(photo.path)};
      }
      case 'image-charger': {
        final path = _path(args.isEmpty ? null : args[0]);
        final bytes = await File(path).readAsBytes();
        return {'path': path, 'name': p.basename(path), 'size': bytes.length, 'base64': base64Encode(bytes)};
      }
      case 'image-redimensionner':
      case 'image-compresser': {
        if (args.isEmpty) throw ArgumentError('Image source requise.');
        final source = _path(args[0]);
        final bytes = await File(source).readAsBytes();
        final decoded = img.decodeImage(bytes);
        if (decoded == null) throw const FormatException('Format d’image non reconnu.');
        final dir = await _directory();
        final output = File(p.join(dir.path, '\${DateTime.now().microsecondsSinceEpoch}_\${p.basenameWithoutExtension(source)}.jpg'));
        img.Image transformed;
        if (command == 'image-redimensionner') {
          if (args.length < 3 || args[1] is! num || args[2] is! num) throw ArgumentError('Largeur et hauteur numériques requises.');
          final width = (args[1] as num).toInt(); final height = (args[2] as num).toInt();
          if (width < 1 || height < 1 || width > 12000 || height > 12000) throw ArgumentError('Dimensions hors limites.');
          transformed = img.copyResize(decoded, width: width, height: height);
        } else {
          transformed = decoded;
        }
        final quality = command == 'image-compresser' && args.length > 1 && args[1] is num ? (args[1] as num).toInt().clamp(1, 100).toInt() : 82;
        final encoded = img.encodeJpg(transformed, quality: quality);
        await output.writeAsBytes(encoded, flush: true);
        return {'path': output.path, 'name': p.basename(output.path), 'size': encoded.length, 'width': transformed.width, 'height': transformed.height, 'format': 'jpeg'};
      }
      case 'audio-jouer': {
        if (args.isEmpty) throw ArgumentError('Source audio requise.');
        final source = _path(args[0]);
        final player = AudioPlayer();
        final id = DateTime.now().microsecondsSinceEpoch.toString();
        _players[id] = player;
        await player.play(source.startsWith('http://') || source.startsWith('https://') ? UrlSource(source) : DeviceFileSource(source));
        return {'playing': true, 'playerId': id, 'source': source};
      }
      case 'audio-enregistrer': {
        final options = _options(args.isEmpty ? null : args[0]);
        if (options['action'] == 'stop') {
          final recorded = await _recorder.stop();
          return {'recording': false, 'path': recorded};
        }
        if (!await _recorder.hasPermission()) throw StateError('Permission microphone refusée.');
        final dir = await _directory();
        final output = p.join(dir.path, 'audio_\${DateTime.now().microsecondsSinceEpoch}.m4a');
        await _recorder.start(const RecordConfig(encoder: AudioEncoder.aacLc), path: output);
        if (options['durationSeconds'] is num) {
          final seconds = (options['durationSeconds'] as num).toInt().clamp(1, 3600).toInt();
          await Future<void>.delayed(Duration(seconds: seconds));
          final recorded = await _recorder.stop();
          return {'recording': false, 'path': recorded ?? output};
        }
        return {'recording': true, 'path': output, 'message': 'Enregistrement démarré; arrêter avec audio-enregistrer {"action":"stop"}.'};
      }
      default: throw UnsupportedError('Commande média inconnue : $command');
    }
  }
}

const String _berkiosProjectJson = ${configJson};
const String _berkiosAppBundleJson = ${appBundleJson};
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final root = jsonDecode(_berkiosProjectJson) as Map<String, dynamic>;
  setActiveLibraries(root['libraries'] as List? ?? const []);
  final interfaces = (root['interfaces'] as List? ?? const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  final mainId = root['mainInterfaceId']?.toString();
  final iface = interfaces.cast<Map<String, dynamic>?>().firstWhere((e) => e?['id'] == mainId, orElse: () => interfaces.isEmpty ? null : interfaces.first);
  final canvas = Map<String, dynamic>.from((iface?['canvas'] as Map?) ?? const {});
  final ws = Map<String, dynamic>.from((iface?['windowSettings'] as Map?) ?? const {});
  if (Platform.isWindows || Platform.isLinux || Platform.isMacOS) {
    sqfliteFfiInit(); databaseFactory = databaseFactoryFfi;
    await windowManager.ensureInitialized();
    final width = (canvas['width'] as num?)?.toDouble() ?? 1280.0;
    final height = (canvas['height'] as num?)?.toDouble() ?? 800.0;
    final fixed = ws['fixedSize'] == true;
    final options = WindowOptions(
      size: Size(fixed ? ((ws['fixedWidth'] as num?)?.toDouble() ?? width) : width, fixed ? ((ws['fixedHeight'] as num?)?.toDouble() ?? height) : height),
      minimumSize: Size(((ws['minWidth'] as num?)?.toDouble() ?? 0) > 0 ? (ws['minWidth'] as num).toDouble() : 320, ((ws['minHeight'] as num?)?.toDouble() ?? 0) > 0 ? (ws['minHeight'] as num).toDouble() : 280),
      maximumSize: Size(((ws['maxWidth'] as num?)?.toDouble() ?? 0) > 0 ? (ws['maxWidth'] as num).toDouble() : 7680, ((ws['maxHeight'] as num?)?.toDouble() ?? 0) > 0 ? (ws['maxHeight'] as num).toDouble() : 4320),
      center: ws['positionX'] == null || ws['positionY'] == null,
      title: root['name']?.toString() ?? 'Application BERKIOS',
      titleBarStyle: ws['frameless'] == true || ws['showTitleBar'] == false ? TitleBarStyle.hidden : TitleBarStyle.normal,
    );
    windowManager.waitUntilReadyToShow(options, () async {
      await windowManager.setResizable(!fixed && ws['resizable'] != false);
      if (ws['positionX'] is num && ws['positionY'] is num) await windowManager.setPosition(Offset((ws['positionX'] as num).toDouble(), (ws['positionY'] as num).toDouble()));
      if (ws['fullscreen'] == true) await windowManager.setFullScreen(true);
      else if (ws['state'] == 'maximized') await windowManager.maximize();
      else if (ws['state'] == 'minimized') await windowManager.minimize();
      await windowManager.show(); await windowManager.focus();
    });
  }
  runApp(const BerkiosRuntimeApp());
}

Color _berkiosThemeColor(bool dark, String key) {
  final root = jsonDecode(_berkiosProjectJson) as Map<String, dynamic>;
  final theme = Map<String, dynamic>.from((root['designTheme'] as Map?) ?? const {});
  final palette = Map<String, dynamic>.from((theme[dark ? 'colorDark' : 'color'] as Map?) ?? const {});
  final raw = (palette[key] ?? '').toString().replaceFirst('#', '');
  final normalized = raw.length == 3 ? raw.split('').map((c) => '$c$c').join() : raw;
  final parsed = int.tryParse(normalized, radix: 16);
  return Color((normalized.length == 6 ? 0xFF000000 : 0x00000000) | (parsed ?? 0xFF2563EB));
}

ThemeData _berkiosTheme(bool dark) {
  final brightness = dark ? Brightness.dark : Brightness.light;
  final root = jsonDecode(_berkiosProjectJson) as Map<String, dynamic>;
  final theme = Map<String, dynamic>.from((root['designTheme'] as Map?) ?? const {});
  final seed = _berkiosThemeColor(dark, 'primary');
  final border = _berkiosThemeColor(dark, 'border');
  final surfaceAlt = _berkiosThemeColor(dark, 'surfaceAlt');
  final focusRing = _berkiosThemeColor(dark, 'focusRing');
  final scheme = ColorScheme.fromSeed(seedColor: seed, brightness: brightness).copyWith(
    primary: seed,
    onPrimary: _berkiosThemeColor(dark, 'onPrimary'),
    secondary: seed,
    surface: _berkiosThemeColor(dark, 'surface'),
    onSurface: _berkiosThemeColor(dark, 'text'),
    outline: border,
    error: _berkiosThemeColor(dark, 'danger'),
  );
  final themeConfig = Map<String, dynamic>.from((theme['typography'] as Map?) ?? const {});
  final spacing = Map<String, dynamic>.from((theme['spacing'] as Map?) ?? const {});
  final states = Map<String, dynamic>.from((theme['states'] as Map?) ?? const {});
  final radius = BorderRadius.circular(((spacing['radius'] as num?)?.toDouble() ?? 10).clamp(0, 32).toDouble());
  final baseSize = ((themeConfig['baseSize'] as num?)?.toDouble() ?? 14).clamp(10, 32).toDouble();
  final lineHeight = ((themeConfig['lineHeight'] as num?)?.toDouble() ?? 1.4).clamp(1, 2.5).toDouble();
  final fontFamily = (themeConfig['fontFamily'] as String?) ?? 'Roboto';
  final controlHeight = ((spacing['controlHeight'] as num?)?.toDouble() ?? 44).clamp(28, 80).toDouble();
  final focusWidth = ((states['focusWidth'] as num?)?.toDouble() ?? 2).clamp(1, 5).toDouble();
  final disabledOpacity = ((states['disabledOpacity'] as num?)?.toDouble() ?? 0.55).clamp(0.2, 0.9).toDouble();
  final hoverRaw = (states['hover'] as String? ?? '').replaceFirst('#', '');
  final hoverNormalized = hoverRaw.length == 3 ? hoverRaw.split('').map((c) => '$c$c').join() : hoverRaw;
  final hoverValue = int.tryParse(hoverNormalized, radix: 16);
  final hoverColor = hoverValue == null ? seed.withOpacity(0.08) : Color(0xFF000000 | hoverValue);
  final fieldBorder = OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: border));
  final focusedFieldBorder = OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: focusRing, width: focusWidth));
  final typography = Typography.material2021();
  final baseTextTheme = dark ? typography.white : typography.black;
  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: scheme.surface,
    canvasColor: scheme.surface,
    hoverColor: hoverColor,
    disabledColor: scheme.onSurface.withOpacity(disabledOpacity),
    dividerTheme: DividerThemeData(color: border, thickness: 1, space: 1),
    appBarTheme: AppBarTheme(backgroundColor: scheme.surface, foregroundColor: scheme.onSurface, elevation: 0, scrolledUnderElevation: 1),
    textTheme: baseTextTheme.apply(fontFamily: fontFamily, bodyColor: scheme.onSurface, displayColor: scheme.onSurface).apply(fontSizeFactor: baseSize / 14, bodyColor: scheme.onSurface, displayColor: scheme.onSurface).copyWith(bodyMedium: TextStyle(fontSize: baseSize, height: lineHeight, color: scheme.onSurface, fontFamily: fontFamily), headlineSmall: TextStyle(fontSize: baseSize * (((themeConfig['headingScale'] as num?)?.toDouble() ?? 1.25).clamp(1, 2).toDouble()), height: lineHeight, color: scheme.onSurface, fontFamily: fontFamily)),
    elevatedButtonTheme: ElevatedButtonThemeData(style: ElevatedButton.styleFrom(
      backgroundColor: scheme.primary, foregroundColor: scheme.onPrimary,
      minimumSize: Size(0, controlHeight),
      padding: EdgeInsets.symmetric(horizontal: spacing['unit'] is num ? (spacing['unit'] as num).toDouble() * 2 : 16, vertical: spacing['unit'] is num ? (spacing['unit'] as num).toDouble() * 1.5 : 12),
      shape: RoundedRectangleBorder(borderRadius: radius),
    )),
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(
      foregroundColor: scheme.primary, side: BorderSide(color: border),
      minimumSize: Size(0, controlHeight),
      padding: EdgeInsets.symmetric(horizontal: spacing['unit'] is num ? (spacing['unit'] as num).toDouble() * 2 : 16, vertical: spacing['unit'] is num ? (spacing['unit'] as num).toDouble() * 1.5 : 12),
      shape: RoundedRectangleBorder(borderRadius: radius),
    )),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(
      foregroundColor: scheme.primary, shape: RoundedRectangleBorder(borderRadius: radius),
    )),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: surfaceAlt, contentPadding: EdgeInsets.symmetric(horizontal: spacing['unit'] is num ? (spacing['unit'] as num).toDouble() * 1.5 : 12, vertical: (controlHeight - baseSize) / 2),
      border: fieldBorder, enabledBorder: fieldBorder, focusedBorder: focusedFieldBorder,
      errorBorder: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: scheme.error)),
      focusedErrorBorder: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: scheme.error, width: 2)),
    ),
    snackBarTheme: SnackBarThemeData(backgroundColor: scheme.inverseSurface, contentTextStyle: TextStyle(color: scheme.onInverseSurface)),
    tooltipTheme: TooltipThemeData(decoration: BoxDecoration(color: scheme.inverseSurface, borderRadius: BorderRadius.circular(6))),
  );
}

ThemeMode _berkiosThemeMode() {
  final root = jsonDecode(_berkiosProjectJson) as Map<String, dynamic>;
  final theme = Map<String, dynamic>.from((root['designTheme'] as Map?) ?? const {});
  switch (theme['mode']) {
    case 'light': return ThemeMode.light;
    case 'dark': return ThemeMode.dark;
    default: return ThemeMode.system;
  }
}

/// Thème actif de l'application : commandes « theme » et bouton de bascule Clair / Sombre (valeur initiale = Design > Thème du projet).
final ValueNotifier<ThemeMode> _berkiosThemeModeNotifier = ValueNotifier<ThemeMode>(_berkiosThemeMode());

class BerkiosRuntimeApp extends StatelessWidget {
  const BerkiosRuntimeApp({super.key});
  @override
  Widget build(BuildContext context) => ValueListenableBuilder<ThemeMode>(
    valueListenable: _berkiosThemeModeNotifier,
    builder: (context, themeMode, _) => MaterialApp(
      title: (jsonDecode(_berkiosProjectJson) as Map<String, dynamic>)['name']?.toString() ?? 'Application BERKIOS',
      debugShowCheckedModeBanner: false,
      theme: _berkiosTheme(false),
      darkTheme: _berkiosTheme(true),
      themeMode: themeMode,
      home: const BerkiosRuntimeHome(),
    ),
  );
}

/// Dessin d'un composant « Canevas de jeu » (commandes canevas-* / bibliothèque MyGame). Les coordonnées sont celles du composant.
class _BerkiosGameCanvasPainter extends CustomPainter {
  _BerkiosGameCanvasPainter(this.ops, this.designWidth, this.designHeight, Listenable repaint) : super(repaint: repaint);
  final List<Map<String, dynamic>> Function() ops;
  final double designWidth;
  final double designHeight;

  static Color _color(String raw) {
    final t = raw.trim().toLowerCase();
    if (t.isEmpty || t == 'transparent') return const Color(0x00000000);
    if (t.startsWith('#')) {
      var h = t.substring(1);
      if (h.length == 3 || h.length == 4) h = h.split('').map((ch) => ch + ch).join();
      if (h.length == 6) {
        h = 'ff' + h;
      } else if (h.length == 8) {
        h = h.substring(6) + h.substring(0, 6);
      }
      final v = int.tryParse(h, radix: 16);
      return v == null ? const Color(0xFF000000) : Color(v);
    }
    final m = RegExp(r'^rgba?\\(([^)]*)\\)$').firstMatch(t);
    if (m != null) {
      final parts = m.group(1)!.split(',').map((x) => double.tryParse(x.trim().replaceAll('%', '')) ?? 0.0).toList();
      if (parts.length >= 3) {
        final a = parts.length > 3 ? parts[3] : 1.0;
        return Color.fromRGBO(parts[0].round().clamp(0, 255), parts[1].round().clamp(0, 255), parts[2].round().clamp(0, 255), a.clamp(0.0, 1.0));
      }
    }
    const named = <String, int>{'black': 0xFF000000, 'white': 0xFFFFFFFF, 'red': 0xFFFF0000, 'green': 0xFF008000, 'blue': 0xFF0000FF, 'gray': 0xFF808080, 'grey': 0xFF808080, 'yellow': 0xFFFFFF00, 'orange': 0xFFFFA500, 'purple': 0xFF800080, 'pink': 0xFFFFC0CB, 'brown': 0xFFA52A2A, 'cyan': 0xFF00FFFF, 'magenta': 0xFFFF00FF};
    return Color(named[t] ?? 0xFF000000);
  }

  static double _num(Object? v, [double fallback = 0]) => v is num ? v.toDouble() : fallback;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.width <= 0 || size.height <= 0 || designWidth <= 0 || designHeight <= 0) return;
    canvas.clipRect(Offset.zero & size);
    canvas.scale(size.width / designWidth, size.height / designHeight);
    for (final op in ops()) {
      final kind = op['op'];
      final color = _color((op['color'] ?? '').toString());
      final fill = Paint()..color = color..style = PaintingStyle.fill..isAntiAlias = false;
      final stroke = _num(op['stroke']);
      switch (kind) {
        case 'clear':
          if ((op['color'] ?? '').toString().isNotEmpty) canvas.drawRect(Rect.fromLTWH(0, 0, designWidth, designHeight), fill);
          break;
        case 'rect':
          final r = Rect.fromLTWH(_num(op['x']), _num(op['y']), _num(op['w']), _num(op['h']));
          if (stroke > 0) {
            canvas.drawRect(r, Paint()..color = color..style = PaintingStyle.stroke..strokeWidth = stroke);
          } else {
            canvas.drawRect(r, fill);
          }
          break;
        case 'line':
          canvas.drawLine(Offset(_num(op['x1']), _num(op['y1'])), Offset(_num(op['x2']), _num(op['y2'])), Paint()..color = color..style = PaintingStyle.stroke..strokeWidth = _num(op['width'], 1));
          break;
        case 'circle':
          final center = Offset(_num(op['x']), _num(op['y']));
          if (stroke > 0) {
            canvas.drawCircle(center, _num(op['r']), Paint()..color = color..style = PaintingStyle.stroke..strokeWidth = stroke);
          } else {
            canvas.drawCircle(center, _num(op['r']), Paint()..color = color..style = PaintingStyle.fill);
          }
          break;
        case 'text':
          final tp = TextPainter(
            text: TextSpan(text: (op['text'] ?? '').toString(), style: TextStyle(color: color, fontSize: _num(op['size'], 14), fontWeight: FontWeight.bold, fontFamily: 'monospace')),
            textDirection: TextDirection.ltr,
          )..layout();
          final align = (op['align'] ?? 'left').toString();
          final x = _num(op['x']);
          final dx = align == 'center' ? x - tp.width / 2 : (align == 'right' ? x - tp.width : x);
          tp.paint(canvas, Offset(dx, _num(op['y'])));
          break;
        case 'sprite':
          final rows = (op['rows'] as List? ?? const []).map((e) => e.toString()).toList();
          final scale = _num(op['scale'], 1);
          final ox = _num(op['x']);
          final oy = _num(op['y']);
          for (var r = 0; r < rows.length; r++) {
            final row = rows[r];
            var c = 0;
            while (c < row.length) {
              if (row[c] == '.' || row[c] == ' ') {
                c++;
                continue;
              }
              final start = c;
              while (c < row.length && row[c] != '.' && row[c] != ' ') {
                c++;
              }
              canvas.drawRect(Rect.fromLTWH(ox + start * scale, oy + r * scale, (c - start) * scale, scale), fill);
            }
          }
          break;
        default:
          break;
      }
    }
  }

  @override
  bool shouldRepaint(covariant _BerkiosGameCanvasPainter oldDelegate) => true;
}

/// Bordures d'un composant importé d'Excel : côtés choisis (t/r/b/l), traits pleins, pointillés, points ou doubles.
class _BerkiosBorderPainter extends CustomPainter {
  const _BerkiosBorderPainter({required this.color, required this.width, required this.style, required this.sides});
  final Color color;
  final double width;
  final String style;
  final String sides;

  void _dashLine(Canvas canvas, Offset a, Offset b, Paint paint, double dash, double gap) {
    final total = (b - a).distance;
    if (total <= 0) return;
    final dir = (b - a) / total;
    var pos = 0.0;
    while (pos < total) {
      final end = math.min(pos + dash, total);
      canvas.drawLine(a + dir * pos, a + dir * end, paint);
      pos += dash + gap;
    }
  }

  @override
  void paint(Canvas canvas, Size size) {
    final lineWidth = style == 'double' ? math.min(width, math.max(1.0, width / 3)) : width;
    final paint = Paint()
      ..color = color
      ..strokeWidth = lineWidth
      ..style = PaintingStyle.stroke
      ..strokeCap = style == 'dotted' ? StrokeCap.round : StrokeCap.butt;
    final offsets = style == 'double' ? <double>[lineWidth / 2, width - lineWidth / 2] : <double>[width / 2];
    void line(Offset a, Offset b) {
      if (style == 'dashed') {
        _dashLine(canvas, a, b, paint, math.max(3.0, lineWidth * 3), math.max(2.0, lineWidth * 2));
      } else if (style == 'dotted') {
        _dashLine(canvas, a, b, paint, 0.1, math.max(2.0, lineWidth * 2));
      } else {
        canvas.drawLine(a, b, paint);
      }
    }
    final all = sides.isEmpty;
    for (final o in offsets) {
      if (all || sides.contains('t')) line(Offset(0, o), Offset(size.width, o));
      if (all || sides.contains('b')) line(Offset(0, size.height - o), Offset(size.width, size.height - o));
      if (all || sides.contains('l')) line(Offset(o, 0), Offset(o, size.height));
      if (all || sides.contains('r')) line(Offset(size.width - o, 0), Offset(size.width - o, size.height));
    }
  }

  @override
  bool shouldRepaint(covariant _BerkiosBorderPainter old) => old.color != color || old.width != width || old.style != style || old.sides != sides;
}

class _BerkiosChartPainter extends CustomPainter {
  const _BerkiosChartPainter({required this.kind, required this.values, required this.color});
  final String kind;
  final List<double> values;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    if (values.isEmpty || size.width <= 0 || size.height <= 0) return;
    final safe = values.map((v) => v.isFinite ? v : 0.0).toList();
    final minValue = safe.reduce((a, b) => a < b ? a : b);
    final maxRawValue = safe.reduce((a, b) => a > b ? a : b);
    final range = (maxRawValue - minValue).abs();
    if (kind == 'pie') {
      final positive = safe.map((v) => v < 0 ? 0.0 : v).toList();
      final total = positive.fold<double>(0.0, (a, b) => a + b);
      if (total <= 0) { canvas.drawCircle(Offset(size.width / 2, size.height / 2), size.shortestSide * .35, Paint()..color = color.withValues(alpha: .18)); return; }
      final rect = Rect.fromCenter(center: Offset(size.width / 2, size.height / 2), width: size.shortestSide * .78, height: size.shortestSide * .78);
      var start = -1.57079632679;
      const palette = [Color(0xFF2563EB), Color(0xFF0D9488), Color(0xFFF59E0B), Color(0xFF7C3AED), Color(0xFFDB2777), Color(0xFF0891B2)];
      for (var i = 0; i < positive.length; i++) { final sweep = positive[i] / total * 6.28318530718; if (sweep > 0) canvas.drawArc(rect, start, sweep, true, Paint()..color = palette[i % palette.length]); start += sweep; }
      return;
    }
    final left = 8.0, right = size.width - 8.0, top = 8.0, bottom = size.height - 8.0;
    final plotH = bottom - top;
    if (plotH <= 0 || right <= left) return;
    final zeroY = minValue < 0 && maxRawValue > 0
        ? top + (maxRawValue / (maxRawValue - minValue)) * plotH
        : (minValue >= 0 ? bottom : top);
    final axisPaint = Paint()..color = color.withValues(alpha: .25)..strokeWidth = 1;
    canvas.drawLine(Offset(left, zeroY), Offset(right, zeroY), axisPaint);
    if (kind == 'line') {
      final path = Path();
      for (var i = 0; i < safe.length; i++) { final x = safe.length == 1 ? (left + right) / 2 : left + (right - left) * i / (safe.length - 1); final y = range == 0 ? top + plotH / 2 : bottom - ((safe[i] - minValue) / range) * plotH; if (i == 0) { path.moveTo(x, y); } else { path.lineTo(x, y); } }
      canvas.drawPath(path, Paint()..color = color..strokeWidth = 2.5..style = PaintingStyle.stroke..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round);
      for (var i = 0; i < safe.length; i++) { final x = safe.length == 1 ? (left + right) / 2 : left + (right - left) * i / (safe.length - 1); final y = range == 0 ? top + plotH / 2 : bottom - ((safe[i] - minValue) / range) * plotH; canvas.drawCircle(Offset(x, y), 3.5, Paint()..color = color); }
    } else {
      final slot = (right - left) / safe.length; final barW = (slot * .68).clamp(2.0, 40.0);
      for (var i = 0; i < safe.length; i++) { final valueY = range == 0 ? top + plotH / 2 : bottom - ((safe[i] - minValue) / range) * plotH; final y = safe[i] >= 0 ? valueY : zeroY; final h = (valueY - zeroY).abs().clamp(1.0, plotH); final x = left + slot * i + (slot - barW) / 2; canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, barW, h), const Radius.circular(3)), Paint()..color = color); }
    }
  }
  @override bool shouldRepaint(covariant _BerkiosChartPainter old) => old.kind != kind || old.color != color || old.values != values;
}

class _ScriptGeo {
  _ScriptGeo(this.widget, this.prop);
  final Map<String, dynamic> widget;
  final String prop;
}

class BerkiosRuntimeHome extends StatefulWidget {
  const BerkiosRuntimeHome({super.key});
  @override State<BerkiosRuntimeHome> createState() => _BerkiosRuntimeHomeState();
}

class _BerkiosRuntimeHomeState extends State<BerkiosRuntimeHome> implements BerkiosScriptHost {
  Process? _berkiosPythonProcess;
  bool _berkiosPythonClosed = true;
  StreamIterator<String>? _berkiosPythonOutput;
  Future<void> _berkiosPythonQueue = Future<void>.value();
  String _berkiosPythonStderr = '';
  Future<Process> _ensureBerkiosPythonProcess(String executable, String cwd) async {
    final current = _berkiosPythonProcess;
    if (current != null && !_berkiosPythonClosed) return current;
    final process = await Process.start(executable, const <String>['--session'], workingDirectory: cwd, runInShell: false);
    _berkiosPythonProcess = process;
    _berkiosPythonClosed = false;
    _berkiosPythonOutput = StreamIterator<String>(process.stdout.transform(utf8.decoder).transform(const LineSplitter()));
    _berkiosPythonStderr = '';
    process.stderr.transform(utf8.decoder).listen((chunk) { _berkiosPythonStderr = (_berkiosPythonStderr + chunk).substring((_berkiosPythonStderr + chunk).length > 20000 ? (_berkiosPythonStderr + chunk).length - 20000 : 0); });
    process.exitCode.then((_) { if (identical(_berkiosPythonProcess, process)) { _berkiosPythonClosed = true; _berkiosPythonProcess = null; _berkiosPythonOutput = null; } });
    return process;
  }
  Future<Map<String, dynamic>> _runBerkiosPythonPersistent(String executable, String cwd, String code) async {
    final completer = Completer<Map<String, dynamic>>();
    final previous = _berkiosPythonQueue;
    _berkiosPythonQueue = completer.future.then<void>((_) {}, onError: (_) {});
    await previous;
    try {
      final process = await _ensureBerkiosPythonProcess(executable, cwd);
      final output = _berkiosPythonOutput;
      if (output == null) throw BerkiosHostError('Le canal de sortie Python est indisponible.');
      process.stdin.writeln(jsonEncode(<String, dynamic>{'code': code}));
      await process.stdin.flush();
      if (!await output.moveNext().timeout(const Duration(minutes: 5))) throw BerkiosHostError('Le runtime Python a fermé sa sortie.');
      final line = output.current;
      final decoded = jsonDecode(line);
      if (decoded is! Map) throw BerkiosHostError('Réponse invalide du runtime Python.');
      return Map<String, dynamic>.from(decoded);
    } on TimeoutException {
      await _berkiosPythonProcess?.kill();
      _berkiosPythonProcess = null; _berkiosPythonClosed = true; _berkiosPythonOutput = null;
      throw BerkiosHostError('Le bloc Python a dépassé la limite de 5 minutes ; la session a été arrêtée.');
    } finally { completer.complete(<String, dynamic>{}); }
  }
  // v0.7.273 : helper numerique utilise par les tableaux (v0.7.267+) ; il n'existait que dans _BerkiosGameCanvasPainter.
  double _num(Object? v, [double fallback = 0]) => v is num ? v.toDouble() : fallback;
  late final Map<String, dynamic> project = jsonDecode(_berkiosProjectJson) as Map<String, dynamic>;
  late final List<Map<String, dynamic>> interfaces = (project['interfaces'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
  late String mainInterfaceId = interfaces.any((e) => e['id'] == project['mainInterfaceId']) ? project['mainInterfaceId'].toString() : interfaces.first['id'].toString();
  late String currentInterfaceId = mainInterfaceId;
  /// Interface de lancement (UserForm de démarrage importé d'Excel : connexion…) = interface principale qui n'est pas une page.
  /// Elle s'ouvre seule au démarrage (jamais en fenêtre modale d'une page) ; une fois fermée (Unload Me), l'application continue sur la
  /// première page (accueil). Pour un projet classique (interface principale de type page), accueil == interface principale.
  /// Classeur Excel embarqué (projet importé d'Excel) : cellules, tableaux, formules ; null pour un projet non importé.
  late final BerkiosExcelHost? excelHost = _buildExcelHost();
  BerkiosExcelHost? _buildExcelHost() {
    final host = createBerkiosExcelHost(project, activeSheet: _interface(currentInterfaceId)['name']?.toString(), onChange: () { if (mounted) setState(() {}); });
    if (host == null) return null;
    host.closeInterface = () { if (Navigator.of(context).canPop()) { Navigator.of(context).pop(); } else { _goHome(); } };
    // Fermeture : le classeur est écrit avant de quitter (les modifications ne sont pas perdues).
    host.quitApp = () { host.flushSave().whenComplete(() { if (Platform.isWindows || Platform.isLinux || Platform.isMacOS) { windowManager.close(); } else { SystemNavigator.pop(); } }); };
    host.speak = (text) { _speak(text); };
    host.saveError = (error) { notify('Classeur non enregistré : ' + error.toString(), 'error'); };
    // RunApp : les cellules modifiées par le VBA (service ExcelPro) sont écrites dans le classeur affiché.
    BerkiosRunApp.instance.onChanges = (changes) { for (final c in changes) { try { host.execute('cell.write', [c['sheet'].toString() + '!' + c['cell'].toString(), c['after'].toString()]); } catch (_) {} } };
    return host;
  }
  FlutterTts? _tts;
  /// Synthèse vocale (commande dire) : voix du système ; une plateforme sans moteur vocal affiche un avertissement au lieu d'ignorer la commande.
  Future<void> _speak(String text) async {
    try { final tts = _tts ??= FlutterTts(); await tts.speak(text); }
    catch (e) { notify('Synthèse vocale indisponible : ' + e.toString(), 'warning'); }
  }
  Future<File> _workbookStateFile() async {
    final dir = await getApplicationSupportDirectory();
    return File(p.join(dir.path, 'berkios-workbook-state.json'));
  }
  /// Persistance du classeur embarqué : état rechargé au lancement (avant les événements de chargement), puis réécrit après chaque
  /// modification et à « classeur-enregistrer ». Un état venu d'un autre classeur (application régénérée) est ignoré.
  Future<void> _restoreWorkbookState() async {
    final host = excelHost;
    if (host == null) return;
    try {
      final file = await _workbookStateFile();
      if (await file.exists() && host.restoreState(await file.readAsString())) { if (mounted) setState(() {}); }
      host.saveSink = (json) async {
        final target = await _workbookStateFile();
        final temp = File(target.path + '.tmp');
        await temp.writeAsString(json, flush: true);
        await temp.rename(target.path);
      };
    } catch (e) { notify('Classeur : état enregistré illisible (' + e.toString() + ').', 'warning'); }
  }
  /// Impression (boîte système) ou export PDF de la zone d'impression de la feuille active.
  Future<void> _printSheet(BerkiosExcelHost host, bool exportOnly, String fileArg) async {
    try {
      final job = host.printJob(file: exportOnly ? fileArg : null);
      final bytes = await buildSheetPdf(job);
      if (!exportOnly) { await Printing.layoutPdf(onLayout: (format) async => bytes, name: job.fileName); return; }
      if (Platform.isAndroid || Platform.isIOS) {
        await Printing.sharePdf(bytes: bytes, filename: job.fileName);
        return;
      }
      // L'utilisateur choisit explicitement le dossier et le nom du PDF.
      // Une annulation dans le sélecteur ne crée aucun fichier et n'affiche aucun faux succès.
      final selectedPath = await FilePicker.platform.saveFile(
        dialogTitle: 'Enregistrer le PDF de la feuille',
        fileName: job.fileName,
        type: FileType.custom,
        allowedExtensions: const ['pdf'],
      );
      if (selectedPath == null || selectedPath.trim().isEmpty) {
        notify('Enregistrement PDF annulé.', 'info');
        return;
      }
      final normalizedPath = selectedPath.toLowerCase().endsWith('.pdf') ? selectedPath : '$selectedPath.pdf';
      final file = File(normalizedPath);
      await file.writeAsBytes(bytes, flush: true);
      notify('PDF enregistré : ' + file.path, 'success');
    } on ExcelHostError catch (e) {
      throw BerkiosHostError(e.message);
    } catch (e) {
      throw BerkiosHostError('Impression impossible : ' + e.toString());
    }
  }
  late final String homeInterfaceId = _computeHomeInterfaceId();
  String _computeHomeInterfaceId() {
    final main = interfaces.firstWhere((e) => e['id']?.toString() == mainInterfaceId, orElse: () => interfaces.first);
    if ((main['kind']?.toString() ?? 'page') == 'page') return mainInterfaceId;
    for (final item in interfaces) { if ((item['kind']?.toString() ?? 'page') == 'page') return item['id'].toString(); }
    return mainInterfaceId;
  }
  /// Quitte l'interface de lancement (ou revient) vers l'accueil ; la fenêtre de bureau reprend la taille de l'accueil.
  void _goHome() {
    final leaving = currentInterfaceId;
    _visitInterface(homeInterfaceId);
    if (leaving != homeInterfaceId && (Platform.isWindows || Platform.isLinux || Platform.isMacOS)) {
      final canvas = Map<String, dynamic>.from((_interface(homeInterfaceId)['canvas'] as Map?) ?? const {});
      final w = (canvas['width'] as num?)?.toDouble();
      final h = (canvas['height'] as num?)?.toDouble();
      if (w != null && h != null && w > 0 && h > 0) {
        windowManager.setSize(Size(w, h)).then((_) => windowManager.center()).catchError((Object _) {});
      }
    }
  }
  String? runtimeContentInterfaceId;
  bool sidebarCollapsed = false;
  final Map<String, bool> visibility = {};
  final Map<String, TextEditingController> controllers = {};
  final Map<String, bool> checkboxValues = {};
  final Map<String, bool> switchValues = {};
  final Map<String, String> dropdownValues = {};
  final Map<String, BerkiosDataTable> dataTables = {};
  final Map<String, TextEditingController> dtEditors = {};
  final Set<String> dtEditorsReady = {};
  final Set<String> textAreaSeeded = {};
  final Map<String, ScrollController> textAreaScrolls = {};
  final Map<String, String> radioValues = {};
  final Map<String, double> sliderValues = {};
  final Map<String, List<String>> multiValues = {};
  final Map<String, String> textOverrides = {};
  // Défilement de l'interface : surcharges posées par le code (defilement), contrôleurs (clé « id#v » / « id#h ») et échelle du contenu (defiler vers).
  final Map<String, bool> scrollOverrides = {};
  final Map<String, String> scrollDirOverrides = {};
  final Map<String, ScrollController> ifaceScrolls = {};
  final Map<String, double> scrollScales = {};
  ScrollController _ifaceScroll(String id, bool horizontal) => ifaceScrolls.putIfAbsent(id + (horizontal ? '#h' : '#v'), () => ScrollController());
  bool _isScrollable(Map<String, dynamic> iface) {
    final ws = Map<String, dynamic>.from((iface['windowSettings'] as Map?) ?? const {});
    return scrollOverrides[iface['id']?.toString() ?? ''] ?? (ws['scrollable'] == true);
  }
  String _scrollDirection(Map<String, dynamic> iface) {
    final ws = Map<String, dynamic>.from((iface['windowSettings'] as Map?) ?? const {});
    final d = scrollDirOverrides[iface['id']?.toString() ?? ''] ?? ws['scrollDirection']?.toString() ?? 'vertical';
    return (d == 'horizontal' || d == 'both') ? d : 'vertical';
  }
  final Map<String, String> tableSearchTerms = {};
  final Map<String, String> tableSortFields = {};
  final Map<String, bool> tableSortAscending = {};
  final Map<String, int> tablePageIndexes = {};
  final Map<String, String> bindingRecordIds = {};
  final Map<String, dynamic> boundValues = {};
  late final BerkiosScriptEngine scriptEngine = BerkiosScriptEngine(this);
  late final Future<BerkiosDataCommandRuntime> _dataCommandRuntime = _createDataCommandRuntime();
  Future<BerkiosDataCommandRuntime> _createDataCommandRuntime() async {
    final dir = await getApplicationSupportDirectory();
    return BerkiosDataCommandRuntime(
      storageFile: File(p.join(dir.path, 'berkios-storage.json')),
      sql: _BerkiosGeneratedSqlAdapter(() => _db),
      media: _BerkiosGeneratedMediaAdapter(),
      passo: PassoLocalRuntime(sql: _BerkiosGeneratedSqlAdapter(() => _db), config: PassoLocalConfig.fromJson(project['localAccounts'])),
    );
  }
  BerkiosAppHost? appHost;
  Future<void> _startAppHost() async {
    if (_berkiosAppBundleJson.isEmpty) return;
    try {
      final host = BerkiosAppHost.fromJson(_berkiosAppBundleJson, commands: (String command, List<dynamic> args) async {
        final runtime = await _dataCommandRuntime;
        return runtime.execute(command, args);
      });
      await host.start();
      appHost = host;
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Les modules ne demarrent pas : $e')));
    }
  }
  Future<void> _runModuleCall(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> action) async {
    try {
      final host = appHost;
      if (host == null) throw StateError('Aucun module ne tourne dans cette application.');
      final target = (action['target'] ?? '').toString();
      final dot = target.indexOf('.');
      if (dot <= 0 || dot == target.length - 1) throw ArgumentError('Appel de module invalide : $target (attendu : module.fonction).');
      final rawArgs = action['args'] ?? const <dynamic>[];
      if (rawArgs is! List) throw ArgumentError('Les arguments doivent etre une liste.');
      final args = rawArgs.map((raw) => _moduleArgument(iface, raw)).toList();
      final result = await host.call(target.substring(0, dot), target.substring(dot + 1), args);
      final out = action['resultWidgetId']?.toString() ?? '';
      if (out.isNotEmpty && mounted) setState(() => textOverrides[_key(iface['id'].toString(), out)] = result is String ? result : jsonEncode(result));
    } catch (e) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Erreur de module : $e')));
    }
  }
  dynamic _moduleArgument(Map<String, dynamic> iface, dynamic raw) {
    if (raw is! String) return raw;
    final text = raw.trim();
    if (!text.startsWith('{{') || !text.endsWith('}}')) return raw;
    final name = text.substring(2, text.length - 2).trim();
    Map<String, dynamic>? source;
    for (final item in (iface['widgets'] as List? ?? const [])) {
      if (item is Map && (item['name']?.toString() == name || item['id']?.toString() == name)) { source = Map<String, dynamic>.from(item); break; }
    }
    if (source == null) return '';
    final key = _key(iface['id'].toString(), source['id'].toString());
    if (source['type'] == 'checkbox') return checkboxValues[key] ?? false;
    if (source['type'] == 'switch') return switchValues[key] ?? false;
    if (source['type'] == 'dropdown' || source['type'] == 'select' || source['type'] == 'radio') return dropdownValues[key] ?? '';
    return _controller(key).text;
  }
  final Map<String, List<Map<String, dynamic>>> gameCanvasPending = <String, List<Map<String, dynamic>>>{};
  final Map<String, List<Map<String, dynamic>>> gameCanvasFront = <String, List<Map<String, dynamic>>>{};
  final Map<String, ValueNotifier<int>> gameCanvasTicks = <String, ValueNotifier<int>>{};
  final Map<String, FocusNode> focusNodes = {};
  final Set<String> focusListening = {};
  final Set<String> disabledKeys = {};
  final Map<String, String> colorOverrides = {};
  final Map<String, String> backgroundOverrides = {};
  final Map<String, int> animationCounters = {};
  final Map<String, int> tabSelection = {};
  final Map<String, String> tableSelectedRecords = {};
  final Map<String, List<Map<String, dynamic>>> staticTableRows = {};
  final Map<String, String> cellDrafts = {};
  String pendingTableFocus = '';
  bool _isTooltipWidget(Map<String, dynamic> w) { final c = w['componentId']?.toString() ?? ''; return c == 'layout.tooltip' || c == 'display.tooltip'; }
  bool _isProgressWidget(Map<String, dynamic> w) { final c = w['componentId']?.toString() ?? ''; return w['type'] == 'label' && (c == 'layout.linearprogress' || c == 'display.progress.bar' || c == 'layout.circularprogress' || c == 'layout.gaugechart'); }
  String _tooltipText(Map<String, dynamic> w) { final lines = (w['options'] as List? ?? const []).map((e) => e.toString().trim()).where((e) => e.isNotEmpty).toList(); return lines.isEmpty ? 'Texte d’aide à afficher au survol.' : lines.join('\\n'); }
  Map<String, dynamic>? _tooltipFor(Map<String, dynamic> iface, String targetId) {
    for (final raw in (iface['widgets'] as List? ?? const [])) {
      if (raw is Map && raw['tooltipTargetId']?.toString() == targetId && _isTooltipWidget(Map<String, dynamic>.from(raw)) && _widgetIsVisible(iface, Map<String, dynamic>.from(raw))) return Map<String, dynamic>.from(raw);
    }
    return null;
  }
  List<Map<String, dynamic>> _staticRecords(Map<String, dynamic> table) {
    final lines = (table['tableRowsText']?.toString() ?? '').split(RegExp(r'\\r?\\n')).where((l) => l.trim().isNotEmpty).toList();
    final rows = lines.map((l) => l.split(RegExp(r';|\\t')).map((c) => c.trim()).toList()).toList();
    var columns = (table['tableColumns'] as List? ?? const []).map((e) => e.toString().trim()).where((e) => e.isNotEmpty).toList();
    if (columns.isEmpty) { final width = rows.fold<int>(0, (m, r) => r.length > m ? r.length : m); columns = [for (var i = 0; i < width; i++) 'Colonne \${i + 1}']; }
    return [for (var r = 0; r < rows.length; r++) <String, dynamic>{'id': 'row-' + r.toString(), for (var c = 0; c < columns.length; c++) columns[c]: c < rows[r].length ? rows[r][c] : ''}];
  }
  String _tableCase(String value, dynamic mode) {
    switch (mode?.toString() ?? 'none') {
      case 'uppercase': return value.toUpperCase();
      case 'lowercase': return value.toLowerCase();
      case 'sentence': return value.isEmpty ? value : value[0].toUpperCase() + value.substring(1);
      default: return value;
    }
  }
  Future<void> _appendTableRow(BuildContext context, Map<String, dynamic> table, String key, String modelId) async {
    try {
      if (modelId.isNotEmpty) {
        final values = <String, dynamic>{};
        for (final raw in (project['dataModels'] as List? ?? const [])) {
          if (raw is! Map || raw['id']?.toString() != modelId) continue;
          for (final f in (raw['fields'] as List? ?? const [])) {
            if (f is Map && f['name'] != null && f['defaultValue'] != null) values[f['name'].toString()] = f['defaultValue'];
          }
        }
        final existing = await _readRecords(modelId);
        for (final raw in (project['dataModels'] as List? ?? const [])) {
          if (raw is! Map || raw['id']?.toString() != modelId) continue;
          for (final f in (raw['fields'] as List? ?? const [])) {
            if (f is! Map || f['required'] != true || f['name'] == null) continue;
            final fname = f['name'].toString(); final ftype = f['type']?.toString() ?? '';
            if (ftype == 'AUTONUMBER' || (values[fname] != null && values[fname].toString().isNotEmpty)) continue;
            if (['INTEGER', 'DECIMAL', 'CURRENCY', 'PERCENTAGE', 'number'].contains(ftype)) {
              num highest = 0;
              for (final rec in existing) { final n = num.tryParse(rec[fname]?.toString() ?? ''); if (n != null && n > highest) highest = n; }
              values[fname] = highest + 1;
            } else if (ftype == 'DATE') { values[fname] = DateTime.now().toIso8601String().substring(0, 10); }
            else if (ftype == 'BOOLEAN') { values[fname] = false; }
          }
        }
        final newId = await _createRecord(modelId, values);
        final firstField = (table['tableColumns'] as List? ?? const []).map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
        if (firstField.isNotEmpty) pendingTableFocus = key + '|' + newId + '|' + firstField.first;
        if (table['tablePagination'] == true) tablePageIndexes[key] = 1 << 20;
        await _refreshModelTables(modelId);
        if (mounted) setState(() {});
      } else {
        final rows = staticTableRows.putIfAbsent(key, () => _staticRecords(table));
        final configured = (table['tableColumns'] as List? ?? const []).map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
        final columns = configured.isNotEmpty ? configured : (rows.isNotEmpty ? rows.first.keys.where((k) => k != 'id').toList() : <String>[]);
        if (columns.isEmpty) throw StateError('Configurez les colonnes du tableau avant d’ajouter une ligne.');
        final newRowId = 'row-' + DateTime.now().microsecondsSinceEpoch.toString();
        rows.add(<String, dynamic>{'id': newRowId, for (final field in columns) field: ''});
        pendingTableFocus = key + '|' + newRowId + '|' + columns.first;
        if (table['tablePagination'] == true) tablePageIndexes[key] = 1 << 20;
        if (mounted) setState(() {});
      }
    } catch (e) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Ajout de ligne impossible : ' + e.toString())));
    }
  }
  DataCell _tableCell(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> table, String key, String modelId, Map<String, dynamic> record, String field, {bool isLastCell = false}) {
    final shown = _tableCase(record[field]?.toString() ?? '', table['tableTextTransform']);
    final maxWidth = _num(table['tableMaxColumnWidth'], 420).clamp(120.0, 900.0).toDouble();
    final minWidth = _num(table['tableMinColumnWidth'], 76).clamp(48.0, maxWidth).toDouble();
    if (table['tableEditable'] != true && table['tableCellEditing'] != true) return DataCell(ConstrainedBox(constraints: BoxConstraints(minWidth: minWidth, maxWidth: maxWidth), child: Text(shown, softWrap: table['tableTextWrap'] != false, overflow: TextOverflow.visible)));
    final recordId = record['id']?.toString() ?? '';
    final cellKey = key + '|' + recordId + '|' + field;
    final focusThisCell = pendingTableFocus == cellKey;
    if (focusThisCell) WidgetsBinding.instance.addPostFrameCallback((_) { if (pendingTableFocus == cellKey) pendingTableFocus = ''; });
    Future<void> commit(String text) async {
      cellDrafts.remove(cellKey);
      if (text == shown) return;
      try {
        text = _tableCase(text, table['tableTextTransform']);
        dynamic value = text;
        final type = modelId.isEmpty ? 'string' : _fieldType(modelId, field);
        final original = record[field];
        if (['INTEGER', 'DECIMAL', 'CURRENCY', 'PERCENTAGE', 'number'].contains(type) || original is num) {
          final n = num.tryParse(text.trim().replaceAll(',', '.').replaceAll(' ', ''));
          if (n == null && text.trim().isNotEmpty) throw FormatException('Valeur numérique attendue pour « ' + field + ' ».');
          value = n ?? '';
        } else if (type == 'BOOLEAN' || type == 'boolean' || original is bool) {
          value = RegExp(r'^(true|vrai|oui|1)\$', caseSensitive: false).hasMatch(text.trim());
        }
        if (modelId.isNotEmpty) { await _updateRecord(modelId, recordId, {field: value}); await _refreshModelTables(modelId); }
        else { final rows = staticTableRows[key] ?? const <Map<String, dynamic>>[]; for (final row in rows) { if (row['id'] == recordId) row[field] = text; } if (mounted) setState(() {}); }
        _runEvents(context, iface, table, 'change');
      } catch (e) {
        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Modification impossible : ' + e.toString())));
        if (mounted) setState(() {});
      }
    }
    return DataCell(ConstrainedBox(constraints: BoxConstraints(minWidth: minWidth, maxWidth: maxWidth), child: Focus(onKeyEvent: (node, event) {
      if (event is KeyDownEvent && event.logicalKey == LogicalKeyboardKey.tab && !HardwareKeyboard.instance.isShiftPressed && table['tableAddRowOnTab'] == true && isLastCell) {
        unawaited(() async { await commit(cellDrafts[cellKey] ?? shown); await _appendTableRow(context, table, key, modelId); }());
        return KeyEventResult.handled;
      }
      return KeyEventResult.ignored;
    }, onFocusChange: (focused) { if (!focused) commit(cellDrafts[cellKey] ?? shown); }, child: Builder(builder: (cellContext) => TextFormField(key: ValueKey(cellKey + '|' + shown), autofocus: focusThisCell, initialValue: shown, minLines: 1, maxLines: null, keyboardType: TextInputType.multiline, textAlignVertical: TextAlignVertical.top, style: DefaultTextStyle.of(cellContext).style, decoration: const InputDecoration(isDense: true, border: InputBorder.none, contentPadding: EdgeInsets.symmetric(vertical: 6, horizontal: 4)), onChanged: (v) => cellDrafts[cellKey] = v, onFieldSubmitted: commit)))));
  }
  final Map<String, String> tableSelectedLabels = {};
  BerkiosHost _berkiosHost(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> w) {
    final modelId = w['captureModelId']?.toString() ?? '';
    return BerkiosHost(
      selectedRecordId: modelId.isEmpty ? '' : (tableSelectedRecords[modelId] ?? ''),
      selectedRecordLabel: modelId.isEmpty ? '' : (tableSelectedLabels[modelId] ?? ''),
      notify: (message, {bool error = false}) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message), backgroundColor: error ? Colors.red.shade700 : null)); },
      emit: (value, summary) {
        final targetId = w['captureTargetId']?.toString() ?? '';
        if (targetId.isNotEmpty) {
          final previous = scriptIface;
          scriptIface = iface;
          try { setValue(targetId, value); } catch (_) {} finally { scriptIface = previous; }
        }
        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(summary)));
        _runEvents(context, iface, w, 'change');
      },
    );
  }
  final Map<String, String> animationKinds = {};
  final Map<String, Offset> positionOverrides = {};
  final Map<String, String> scriptStore = {};
  final Set<String> _berkiosExternalRoots = <String>{};
  final Set<String> loadedScripts = {};
  final Set<String> stoppedTimers = {};
  final List<Timer> scriptTimers = [];
  File? scriptStoreFile;
  String? runningTimerKey;
  String scriptShownInterface = '';
  int scriptDepth = 0;
  Map<String, dynamic>? scriptIface;
  Database? _database;
  bool _freshDatabase = false;
  final List<String> schemaWarnings = <String>[];
  Future<Database> get _db async {
    if (_database != null) return _database!;
    final base = await getDatabasesPath();
    _database = await openDatabase(p.join(base, 'berkios_${safeName(project.name)}.db'), version: 1,
      onConfigure: (db) async { await db.execute('PRAGMA foreign_keys = ON'); },
      onCreate: (db, version) async {
        _freshDatabase = true;
        // Ancienne table générique : conservée pour la reprise des données d’une version précédente.
        await db.execute('CREATE TABLE berkios_records (model_id TEXT NOT NULL, record_id TEXT NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(model_id, record_id))');
      },
      onOpen: (db) async {
        // Vraies tables typées : créées au premier démarrage, complétées (colonnes, index) à chaque démarrage. Jamais de suppression.
        await _ensureSchema(db);
        if (_freshDatabase) { _freshDatabase = false; await _seedModels(db); }
      });
    return _database!;
  }
  Map? _schemaModel(String modelId) {
    final schema = project['dataSchema'];
    if (schema is! Map) return null;
    for (final m in (schema['models'] as List? ?? const [])) { if (m is Map && m['id']?.toString() == modelId) return m; }
    return null;
  }
  /// Crée les tables manquantes, ajoute les colonnes manquantes (migration additive) et reprend une seule fois les données de berkios_records.
  Future<void> _ensureSchema(Database db) async {
    final schema = project['dataSchema'];
    if (schema is! Map) return;
    final models = (schema['models'] as List? ?? const []).whereType<Map>().toList();
    for (final w in (schema['warnings'] as List? ?? const [])) { schemaWarnings.add(w.toString()); }
    if (models.isEmpty) return;
    final created = <Map>[];
    // La reconstruction d’une table exige les clés étrangères désactivées (impossible dans une transaction).
    await db.execute('PRAGMA foreign_keys = OFF');
    try {
    await db.transaction((txn) async {
      for (final m in models) {
        final table = m['table'].toString();
        final found = await txn.rawQuery("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?", [table]);
        if (found.isEmpty) {
          await txn.execute(m['create'].toString());
          created.add(m);
        } else {
          final ddl = found.first['sql']?.toString() ?? '';
          final info = await txn.rawQuery('PRAGMA table_info("' + table + '")');
          final have = info.map((c) => c['name'].toString()).toSet();
          final cols = (m['columns'] as List? ?? const []).whereType<Map>().toList();
          final source = <String, String>{};
          final claimed = <String>{};
          for (final c in cols) { final col = c['column'].toString(); if (have.contains(col)) { source[col] = col; claimed.add(col); } }
          for (final c in cols) {
            final col = c['column'].toString();
            if (source.containsKey(col)) continue;
            for (final old in (c['renamedFrom'] as List? ?? const [])) {
              if (have.contains(old.toString()) && !claimed.contains(old.toString())) { source[col] = old.toString(); claimed.add(old.toString()); break; }
            }
          }
          final renamed = cols.where((c) => source.containsKey(c['column'].toString()) && source[c['column'].toString()] != c['column'].toString()).toList();
          final missingChecks = cols.where((c) => c['check'] != null && source.containsKey(c['column'].toString()) && !ddl.contains('"' + c['check'].toString() + '"')).toList();
          final wanted = cols.where((c) => c['check'] != null).map((c) => c['check'].toString()).toSet();
          final stale = RegExp(r'CONSTRAINT "(ck_[^"]+)"').allMatches(ddl).map((x) => x.group(1)!).where((n) => !wanted.contains(n)).toList();
          final missingFks = (m['foreignKeys'] as List? ?? const []).whereType<Map>().where((f) => !ddl.contains('REFERENCES "' + f['parent'].toString() + '"("' + f['parentColumn'].toString() + '")')).toList();
          var rebuilt = false;
          if (renamed.isNotEmpty || missingChecks.isNotEmpty || stale.isNotEmpty || missingFks.isNotEmpty) {
            rebuilt = await _rebuildTable(txn, m, info, source, claimed);
          }
          if (!rebuilt) {
            for (final c in cols) {
              if (!have.contains(c['column'].toString())) { await txn.execute(c['add'].toString()); }
            }
            for (final c in missingChecks) {
              schemaWarnings.add('Table « ' + table + ' » : la contrainte CHECK du champ « ' + c['field'].toString() + ' » n’a pas pu être ajoutée à la colonne existante. La validation applicative reste active.');
            }
            if (missingFks.isNotEmpty) {
              schemaWarnings.add('Table « ' + table + ' » : la clé étrangère n’a pas pu être ajoutée ; l’intégrité reste contrôlée par l’application.');
            }
          }
        }
        for (final ix in (m['indexes'] as List? ?? const [])) {
          try { await txn.execute(ix.toString()); } catch (_) { schemaWarnings.add('Index non créé sur « ' + table + ' » (doublons existants ?).'); }
        }
      }
    });
    } finally { await db.execute('PRAGMA foreign_keys = ON'); }
    if (created.isEmpty) return;
    // Reprise unique : les lignes de l’ancienne table générique passent dans la table typée (la source n’est jamais modifiée).
    final legacyTable = await db.rawQuery("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'berkios_records'");
    if (legacyTable.isEmpty) return;
    await db.execute('PRAGMA foreign_keys = OFF');
    try {
      for (final m in created) {
        final rows = await db.query('berkios_records', where: 'model_id = ?', whereArgs: [m['id'].toString()]);
        for (final row in rows) {
          try {
            final values = Map<String, dynamic>.from(jsonDecode(row['payload'] as String) as Map);
            await _insertTyped(db, m, values, id: row['record_id'].toString(), stamp: row['updated_at'].toString());
          } catch (_) { continue; }
        }
      }
    } finally { await db.execute('PRAGMA foreign_keys = ON'); }
  }
  /// Reconstruit une table existante (créer, copier, supprimer, renommer) pour y ajouter CHECK / clés étrangères ou reprendre un champ renommé.
  /// Les colonnes orphelines sont conservées ; en cas d’échec (ligne hors contrainte…) tout est annulé et les données restent intactes.
  Future<bool> _rebuildTable(DatabaseExecutor txn, Map m, List<Map> info, Map<String, String> source, Set<String> claimed) async {
    String q(String n) => '"' + n + '"';
    final table = m['table'].toString();
    final tmp = table + '__rebuild';
    final parts = Map<String, dynamic>.from(m['parts'] as Map);
    final tech = Map<String, dynamic>.from(parts['tech'] as Map);
    final cols = (parts['columns'] as List).whereType<Map>().toList();
    final orphans = info.where((c) { final n = c['name'].toString(); return !n.startsWith('_') && !claimed.contains(n); }).toList();
    final defs = <String>[parts['head'].toString()];
    final into = <String>[q(tech['id'].toString())];
    final from = <String>[q(tech['id'].toString())];
    for (final c in cols) {
      final col = c['column'].toString();
      defs.add((source.containsKey(col) ? c['full'] : c['relaxed']).toString());
      if (source.containsKey(col)) { into.add(q(col)); from.add(q(source[col]!)); }
    }
    for (final o in orphans) {
      defs.add((q(o['name'].toString()) + ' ' + o['type'].toString()).trim());
      into.add(q(o['name'].toString())); from.add(q(o['name'].toString()));
    }
    for (final t in (parts['tail'] as List)) { defs.add(t.toString()); }
    into.add(q(tech['createdAt'].toString())); from.add(q(tech['createdAt'].toString()));
    into.add(q(tech['updatedAt'].toString())); from.add(q(tech['updatedAt'].toString()));
    await txn.execute('SAVEPOINT berkios_rebuild');
    try {
      await txn.execute('DROP TABLE IF EXISTS ' + q(tmp));
      await txn.execute('CREATE TABLE ' + q(tmp) + ' (' + defs.join(', ') + ')');
      await txn.execute('INSERT INTO ' + q(tmp) + ' (' + into.join(', ') + ') SELECT ' + from.join(', ') + ' FROM ' + q(table));
      await txn.execute('DROP TABLE ' + q(table));
      await txn.execute('ALTER TABLE ' + q(tmp) + ' RENAME TO ' + q(table));
      final bad = await txn.rawQuery('PRAGMA foreign_key_check(' + q(table) + ')');
      if (bad.isNotEmpty) throw StateError(bad.length.toString() + ' ligne(s) violeraient une clé étrangère');
      await txn.execute('RELEASE berkios_rebuild');
      return true;
    } catch (e) {
      try { await txn.execute('ROLLBACK TO berkios_rebuild'); await txn.execute('RELEASE berkios_rebuild'); } catch (_) {}
      schemaWarnings.add('Table « ' + table + ' » : reconstruction annulée, données intactes (' + e.toString() + '). La validation applicative reste active.');
      return false;
    }
  }
  Object? _toDbValue(Map c, dynamic v) {
    if (v == null || (v is String && v.isEmpty)) return null;
    final label = '« ' + c['field'].toString() + ' »';
    switch (c['family']) {
      case 'integer':
        if (v is num) return v.toInt();
        final n = num.tryParse(v.toString());
        if (n == null) throw FormatException(label + ' doit être un nombre entier.');
        return n.toInt();
      case 'real':
        if (v is num) return v;
        final n = num.tryParse(v.toString().replaceAll(',', '.'));
        if (n == null) throw FormatException(label + ' doit être un nombre.');
        return n;
      case 'boolean':
        if (v is bool) return v ? 1 : 0;
        final t = v.toString().toLowerCase();
        if (t == 'true' || t == '1' || t == 'oui' || t == 'yes' || t == 'vrai') return 1;
        if (t == 'false' || t == '0' || t == 'non' || t == 'no' || t == 'faux') return 0;
        throw FormatException(label + ' doit être vrai ou faux.');
      case 'json':
        return v is String ? v : jsonEncode(v);
      default:
        return (v is Map || v is List) ? jsonEncode(v) : v.toString();
    }
  }
  dynamic _fromDbValue(Map c, dynamic v) {
    if (v == null) return null;
    if (c['family'] == 'boolean') return v == 1 || v == true || v == '1';
    return v;
  }
  Future<String> _insertTyped(DatabaseExecutor db, Map m, Map<String, dynamic> values, {String? id, String? stamp}) async {
    final table = m['table'].toString();
    final recordId = id ?? DateTime.now().microsecondsSinceEpoch.toString();
    final now = stamp ?? DateTime.now().toIso8601String();
    final cols = <String>['_id', '_created_at', '_updated_at'];
    final args = <Object?>[recordId, now, now];
    for (final c in (m['columns'] as List? ?? const []).whereType<Map>()) {
      if (c['formula'] == true) continue;
      final field = c['field'].toString();
      final column = c['column'].toString();
      dynamic raw = values[field];
      if (c['auto'] == true && (raw == null || raw.toString().isEmpty)) {
        final next = await db.rawQuery('SELECT COALESCE(MAX("' + column + '"), 0) + 1 AS n FROM "' + table + '"');
        raw = next.first['n'];
      } else if (!values.containsKey(field)) { continue; }
      cols.add(column);
      args.add(_toDbValue(c, raw));
    }
    await db.rawInsert('INSERT INTO "' + table + '" (' + cols.map((e) => '"' + e + '"').join(', ') + ') VALUES (' + cols.map((_) => '?').join(', ') + ')', args);
    return recordId;
  }
  Map<String, dynamic> _typedValues(Map m, Map<String, Object?> row) {
    final out = <String, dynamic>{};
    for (final c in (m['columns'] as List? ?? const []).whereType<Map>()) {
      final v = _fromDbValue(c, row[c['column'].toString()]);
      if (v != null) out[c['field'].toString()] = v;
    }
    return out;
  }
  /// Messages en français pour les contraintes SQL (CHECK, UNIQUE, clé étrangère, NOT NULL).
  Object _friendlySqlError(Object error, Map m) {
    if (error is FormatException || error is StateError) return error;
    final msg = error.toString();
    final columns = (m['columns'] as List? ?? const []).whereType<Map>().toList();
    String fieldOf(bool Function(Map c) test) { for (final c in columns) { if (test(c)) return c['field'].toString(); } return ''; }
    final check = RegExp(r'CHECK constraint failed: ([A-Za-z0-9_]+)').firstMatch(msg);
    if (check != null) {
      final f = fieldOf((c) => c['check']?.toString() == check.group(1));
      return FormatException(f.isEmpty ? 'Une valeur n’est pas autorisée (contrainte CHECK).' : 'La valeur du champ « ' + f + ' » n’est pas autorisée (contrainte CHECK).');
    }
    final unique = RegExp(r'UNIQUE constraint failed: [A-Za-z0-9_]+\\.([A-Za-z0-9_]+)').firstMatch(msg);
    if (unique != null) return FormatException('Doublon : la valeur du champ « ' + fieldOf((c) => c['column']?.toString() == unique.group(1)) + ' » existe déjà.');
    if (msg.contains('FOREIGN KEY constraint failed')) return FormatException('Intégrité référentielle : l’enregistrement est lié à d’autres données (ou référence un enregistrement parent inexistant).');
    final notNull = RegExp(r'NOT NULL constraint failed: [A-Za-z0-9_]+\\.([A-Za-z0-9_]+)').firstMatch(msg);
    if (notNull != null) return FormatException('Le champ « ' + fieldOf((c) => c['column']?.toString() == notNull.group(1)) + ' » est obligatoire.');
    return error;
  }
  String _recordWhere(Map m) {
    // Un modèle peut avoir son propre champ « id » (NuméroAuto) : les tableaux le renvoient comme identifiant de ligne.
    final hasIdColumn = (m['columns'] as List? ?? const []).whereType<Map>().any((c) => c['column']?.toString() == 'id');
    return hasIdColumn ? '"_id" = ? OR "id" = ?' : '"_id" = ?';
  }
  List<Object?> _recordArgs(Map m, String recordId) => _recordWhere(m).contains(' OR ') ? <Object?>[recordId, recordId] : <Object?>[recordId];
  // Données initiales (dataModels[].seed) : insérées une seule fois, à la création de la base, pour les modèles « sqlite ».
  Future<void> _seedModels(Database db) async {
    for (final raw in (project['dataModels'] as List? ?? const [])) {
      if (raw is! Map || raw['persistence']?.toString() != 'sqlite') continue;
      final modelId = raw['id']?.toString() ?? '';
      final seed = raw['seed'];
      if (modelId.isEmpty || seed is! List) continue;
      var index = 0;
      for (final item in seed) {
        if (item is! Map) continue;
        index++;
        try {
          final values = _validateModelValues(modelId, Map<String, dynamic>.from(item));
          final stamp = DateTime.now().subtract(Duration(microseconds: index)).toIso8601String();
          final typed = _schemaModel(modelId);
          if (typed != null) { await _insertTyped(db, typed, values, id: 'seed_' + modelId + '_' + index.toString(), stamp: stamp); }
          else { await db.insert('berkios_records', {'model_id': modelId, 'record_id': 'seed_' + modelId + '_' + index.toString(), 'payload': jsonEncode(values), 'updated_at': stamp}); }
        } catch (_) { continue; }
      }
    }
  }
  Map<String, dynamic> _validateModelValues(String modelId, Map<String, dynamic> input) {
    final values = Map<String, dynamic>.from(input);
    for (final raw in (project['dataModels'] as List? ?? const [])) {
      if (raw is! Map || raw['id']?.toString() != modelId) continue;
      for (final fieldRaw in (raw['fields'] as List? ?? const [])) {
        if (fieldRaw is! Map) continue;
        final field = Map<String, dynamic>.from(fieldRaw);
        final name = field['name']?.toString() ?? '';
        if (name.isEmpty) continue;
        final value = values[name];
        if (field['required'] == true && (value == null || value.toString().trim().isEmpty)) throw FormatException('Le champ « $name » est obligatoire.');
        if (value != null) values[name] = _coerceBoundValue(modelId, name, value);
        else if (field.containsKey('defaultValue') && !values.containsKey(name)) values[name] = field['defaultValue'];
        // Liste de valeurs et bornes : mêmes règles que le CHECK de la base (message clair avant d’atteindre SQLite).
        final current = values[name];
        if (current != null && current.toString().isNotEmpty) {
          final type = field['type']?.toString() ?? '';
          final numeric = type == 'INTEGER' || type == 'DECIMAL' || type == 'CURRENCY' || type == 'PERCENTAGE' || type == 'number';
          final number = current is num ? current : (numeric ? num.tryParse(current.toString().replaceAll(',', '.')) : null);
          final options = field['options'];
          if (options is List && options.isNotEmpty) {
            final allowed = options.any((o) => o.toString() == current.toString() || (number != null && num.tryParse(o.toString().replaceAll(',', '.')) == number));
            if (!allowed) throw FormatException('Le champ « ' + name + ' » doit être l’une des valeurs proposées.');
          }
          if (number != null) {
            final lo = field['minValue']; final hi = field['maxValue'];
            if (lo is num && number < lo) throw FormatException('Le champ « ' + name + ' » doit être supérieur ou égal à ' + lo.toString() + '.');
            if (hi is num && number > hi) throw FormatException('Le champ « ' + name + ' » doit être inférieur ou égal à ' + hi.toString() + '.');
          }
        }
      }
    }
    return values;
  }
  Future<String> _createRecord(String modelId, Map<String, dynamic> values) async {
    final m = _schemaModel(modelId);
    if (m == null) return _createRecordGeneric(modelId, values);
    final db = await _db;
    final checked = _validateModelValues(modelId, values);
    try { return await _insertTyped(db, m, checked); } catch (e) { throw _friendlySqlError(e, m); }
  }
  Future<List<Map<String, dynamic>>> _readRecords(String modelId) async {
    final m = _schemaModel(modelId);
    if (m == null) return _readRecordsGeneric(modelId);
    final rows = await (await _db).rawQuery('SELECT * FROM "' + m['table'].toString() + '" ORDER BY "_updated_at" DESC');
    return rows.map((r) => <String, dynamic>{'id': r['_id'], ..._typedValues(m, r)}).toList();
  }
  Future<void> _updateRecord(String modelId, String recordId, Map<String, dynamic> values) async {
    final m = _schemaModel(modelId);
    if (m == null) return _updateRecordGeneric(modelId, recordId, values);
    final db = await _db;
    final table = m['table'].toString();
    final rows = await db.rawQuery('SELECT * FROM "' + table + '" WHERE ' + _recordWhere(m) + ' LIMIT 1', _recordArgs(m, recordId));
    if (rows.isEmpty) throw StateError('Enregistrement introuvable : ' + recordId);
    final merged = _typedValues(m, rows.first)..addAll(values);
    final checked = _validateModelValues(modelId, merged);
    final sets = <String>['"_updated_at" = ?'];
    final args = <Object?>[DateTime.now().toIso8601String()];
    for (final c in (m['columns'] as List? ?? const []).whereType<Map>()) {
      if (c['formula'] == true || !checked.containsKey(c['field'].toString())) continue;
      sets.add('"' + c['column'].toString() + '" = ?');
      args.add(_toDbValue(c, checked[c['field'].toString()]));
    }
    args.add(rows.first['_id']);
    try { await db.rawUpdate('UPDATE "' + table + '" SET ' + sets.join(', ') + ' WHERE "_id" = ?', args); } catch (e) { throw _friendlySqlError(e, m); }
  }
  Future<void> _deleteRecord(String modelId, String recordId) async {
    final m = _schemaModel(modelId);
    if (m == null) return _deleteRecordGeneric(modelId, recordId);
    int count;
    try { count = await (await _db).rawDelete('DELETE FROM "' + m['table'].toString() + '" WHERE ' + _recordWhere(m), _recordArgs(m, recordId)); } catch (e) { throw _friendlySqlError(e, m); }
    if (count == 0) throw StateError('Enregistrement introuvable : ' + recordId);
  }
  Future<String> _createRecordGeneric(String modelId, Map<String, dynamic> values) async { final db = await _db; final checked = _validateModelValues(modelId, values); final id = DateTime.now().microsecondsSinceEpoch.toString(); await db.insert('berkios_records', {'model_id': modelId, 'record_id': id, 'payload': jsonEncode(checked), 'updated_at': DateTime.now().toIso8601String()}); return id; }
  Future<List<Map<String, dynamic>>> _readRecordsGeneric(String modelId) async { final rows = await (await _db).query('berkios_records', where: 'model_id = ?', whereArgs: [modelId], orderBy: 'updated_at DESC'); return rows.map((r) => <String, dynamic>{'id': r['record_id'], ...Map<String, dynamic>.from(jsonDecode(r['payload'] as String) as Map)}).toList(); }
  Future<void> _updateRecordGeneric(String modelId, String recordId, Map<String, dynamic> values) async { final db = await _db; final rows = await db.query('berkios_records', columns: ['payload'], where: 'model_id = ? AND record_id = ?', whereArgs: [modelId, recordId], limit: 1); if (rows.isEmpty) throw StateError('Enregistrement introuvable : $recordId'); final merged = Map<String, dynamic>.from(jsonDecode(rows.first['payload'] as String) as Map)..addAll(values); final checked = _validateModelValues(modelId, merged); await db.update('berkios_records', {'payload': jsonEncode(checked), 'updated_at': DateTime.now().toIso8601String()}, where: 'model_id = ? AND record_id = ?', whereArgs: [modelId, recordId]); }
  Future<void> _deleteRecordGeneric(String modelId, String recordId) async { final count = await (await _db).delete('berkios_records', where: 'model_id = ? AND record_id = ?', whereArgs: [modelId, recordId]); if (count == 0) throw StateError('Enregistrement introuvable : $recordId'); }
  Map<String, dynamic> _actionValues(dynamic raw, Map<String, dynamic> iface) { final values = <String, dynamic>{}; if (raw is Map) { for (final entry in raw.entries) { final value = entry.value; if (value is String && value.contains('{{')) { values[entry.key.toString()] = _resolveTemplate(value, iface); } else { values[entry.key.toString()] = value; } } } return values; }

  String _key(String interfaceId, String widgetId) => '$interfaceId::$widgetId';
  String _bindingKey(String modelId, String field) => '$modelId::$field';
  bool _usesSqlite(String modelId) { final models = (project['dataModels'] as List? ?? const []); for (final raw in models) { if (raw is Map && raw['id']?.toString() == modelId) return raw['persistence']?.toString() == 'sqlite'; } return true; }
  dynamic _defaultForField(String modelId, String fieldName) { for (final raw in (project['dataModels'] as List? ?? const [])) { if (raw is! Map || raw['id']?.toString() != modelId) continue; for (final f in (raw['fields'] as List? ?? const [])) { if (f is Map && f['name']?.toString() == fieldName) return f['defaultValue']; } } return null; }
  String _fieldType(String modelId, String fieldName) { for (final raw in (project['dataModels'] as List? ?? const [])) { if (raw is! Map || raw['id']?.toString() != modelId) continue; for (final f in (raw['fields'] as List? ?? const [])) { if (f is Map && f['name']?.toString() == fieldName) return f['type']?.toString() ?? 'string'; } } return 'string'; }
  dynamic _coerceBoundValue(String modelId, String field, dynamic value) {
    switch (_fieldType(modelId, field)) {
      case 'number':
        if (value is num) return value;
        final parsed = num.tryParse(value?.toString() ?? '');
        if (parsed == null && value != null && value.toString().isNotEmpty) throw FormatException('« $field » doit être numérique.');
        return parsed;
      case 'boolean':
        if (value is bool) return value;
        if (value == 'true' || value == '1' || value == 1) return true;
        if (value == 'false' || value == '0' || value == 0 || value == null || value == '') return false;
        throw FormatException('« $field » doit être vrai ou faux.');
      case 'date':
        if (value == null || value.toString().isEmpty) return value;
        final parsed = DateTime.tryParse(value.toString());
        if (parsed == null) throw FormatException('« $field » doit être une date valide (AAAA-MM-JJ).');
        return value.toString().substring(0, 10);
      default: if (value is List || value is Map) return value; return value?.toString() ?? '';
    }
  }
  void _applyBoundValue(String modelId, String field, dynamic value, {String? sourceKey}) {
    final bk = _bindingKey(modelId, field);
    boundValues[bk] = value;
    for (final iface in interfaces) {
      for (final raw in (iface['widgets'] as List? ?? const [])) {
        if (raw is! Map) continue;
        final w = Map<String, dynamic>.from(raw);
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {});
        if (binding['modelId']?.toString() != modelId || binding['field']?.toString() != field || binding['direction'] == 'write') continue;
        final wk = _key(iface['id'].toString(), w['id'].toString());
        if (w['type'] == 'input' && wk != sourceKey) { final controller = _controller(wk); final next = value?.toString() ?? ''; if (controller.text != next) controller.value = TextEditingValue(text: next, selection: TextSelection.collapsed(offset: next.length)); }
        else if (w['type'] == 'checkbox') checkboxValues[wk] = value == true || value?.toString() == 'true';
        else if (w['type'] == 'switch') switchValues[wk] = value == true || value?.toString() == 'true';
        else if (w['type'] == 'dropdown' || w['type'] == 'select') dropdownValues[wk] = value?.toString() ?? '';
        else if (w['type'] == 'slider') sliderValues[wk] = double.tryParse(value?.toString() ?? '') ?? 0;
        else if (w['type'] == 'label' || w['type'] == 'panel') textOverrides[wk] = value?.toString() ?? '';
      }
    }
  }
  @override void initState() { super.initState(); HardwareKeyboard.instance.addHandler(_onScriptKey); _loadScriptStore(); WidgetsBinding.instance.addPostFrameCallback((_) async { await _restoreWorkbookState(); await _hydrateBindings(); await _refreshAllTables(); await _startAppHost(); }); }
  Future<void> _hydrateBindings() async {
    final hydrated = <String>{};
    for (final iface in interfaces) { for (final raw in (iface['widgets'] as List? ?? const [])) { if (raw is! Map) continue; final w = Map<String, dynamic>.from(raw); final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; if (modelId.isEmpty || field.isEmpty || binding['direction'] == 'write') continue; final bk = _bindingKey(modelId, field); if (!hydrated.contains(bk)) { try { final records = _usesSqlite(modelId) ? await _readRecords(modelId) : <Map<String, dynamic>>[]; final record = records.isNotEmpty ? records.first : <String, dynamic>{field: _defaultForField(modelId, field)}; if (records.isNotEmpty) bindingRecordIds[modelId] = record['id'].toString(); if (record[field] != null) _applyBoundValue(modelId, field, _coerceBoundValue(modelId, field, record[field])); else if (_defaultForField(modelId, field) != null) _applyBoundValue(modelId, field, _coerceBoundValue(modelId, field, _defaultForField(modelId, field))); hydrated.add(bk); } catch (_) {} } final value = boundValues[bk]; if (value != null) { final wk = _key(iface['id'].toString(), w['id'].toString()); if (w['type'] == 'input') _controller(wk).text = value.toString(); if (w['type'] == 'checkbox') checkboxValues[wk] = value == true || value.toString() == 'true'; if (w['type'] == 'switch') switchValues[wk] = value == true || value.toString() == 'true'; if (w['type'] == 'dropdown' || w['type'] == 'select') dropdownValues[wk] = value.toString(); if (w['type'] == 'radio') radioValues[wk] = value.toString(); if (w['type'] == 'slider') sliderValues[wk] = double.tryParse(value.toString()) ?? 0; if (w['type'] == 'label' || w['type'] == 'panel') textOverrides[wk] = value.toString(); } } } if (mounted) { setState(() {}); for (final iface in interfaces) { for (final raw in (iface['widgets'] as List? ?? const [])) { if (raw is Map) await _runEvents(context, iface, Map<String, dynamic>.from(raw), 'load'); } } }
  }
  Future<void> _writeBoundValue(Map<String, dynamic> iface, Map<String, dynamic> widget, dynamic value) async {
    final binding = Map<String, dynamic>.from((widget['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; if (modelId.isEmpty || field.isEmpty || binding['direction'] == 'read') return;
    final typedValue = _coerceBoundValue(modelId, field, value);
    _applyBoundValue(modelId, field, typedValue, sourceKey: _key(iface['id'].toString(), widget['id'].toString()));
    if (mounted) setState(() {});
    if (!_usesSqlite(modelId)) return;
    final recordId = bindingRecordIds[modelId];
    if (recordId == null) { bindingRecordIds[modelId] = await _createRecord(modelId, {field: typedValue}); }
    else { await _updateRecord(modelId, recordId, {field: typedValue}); }
  }
  Map<String, dynamic> _interface(String id) => interfaces.firstWhere((e) => e['id'].toString() == id, orElse: () => interfaces.first);
  String _tfTransform(String value, String mode) {
    if (mode == 'uppercase') return value.toUpperCase();
    if (mode == 'lowercase') return value.toLowerCase();
    if (mode != 'capitalize' && mode != 'sentence') return value;
    final out = StringBuffer();
    var boundary = true;
    for (final rune in value.runes) {
      final ch = String.fromCharCode(rune);
      final isLetter = ch.toLowerCase() != ch.toUpperCase();
      if (isLetter && boundary) { out.write(ch.toUpperCase()); boundary = false; continue; }
      out.write(ch);
      final space = ch.trim().isEmpty;
      if (mode == 'capitalize') {
        boundary = space || ch == '-' || ch == "'" || ch == '\u2019';
      } else if (ch == '.' || ch == '!' || ch == '?' || ch == '\u2026') {
        boundary = true;
      } else if (!space) {
        boundary = false;
      }
    }
    return out.toString();
  }
  String _tfFold(String value) {
    const from = 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿ';
    const to = 'aaaaaaceeeeiiiinooooouuuuyy';
    final out = StringBuffer();
    for (final rune in value.toLowerCase().runes) {
      final ch = String.fromCharCode(rune);
      final at = from.indexOf(ch);
      out.write(at >= 0 ? to[at] : ch);
    }
    return out.toString();
  }
  String _taPlain(String html) {
    final out = StringBuffer();
    var i = 0;
    while (i < html.length) {
      final ch = html[i];
      if (ch == '<') {
        final end = html.indexOf('>', i);
        if (end < 0) { out.write(ch); i++; continue; }
        final raw = html.substring(i + 1, end).trim().toLowerCase();
        final closing = raw.startsWith('/');
        final name = (closing ? raw.substring(1) : raw).split(' ').first;
        if (name == 'br' || name == 'br/') {
          out.write(String.fromCharCode(10));
        } else if (closing && (name == 'div' || name == 'p' || name == 'li')) {
          out.write(String.fromCharCode(10));
        }
        i = end + 1;
        continue;
      }
      out.write(ch);
      i++;
    }
    var s = out.toString().replaceAll('&nbsp;', ' ').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
    if (s.endsWith(String.fromCharCode(10))) s = s.substring(0, s.length - 1);
    return s;
  }

  Color _color(dynamic value, {Color fallback = Colors.transparent}) {
    if (value == null || value.toString().isEmpty || value.toString() == 'transparent') return fallback;
    var s = value.toString().replaceAll('#', '').trim();
    if (s.length == 6) s = 'FF$s';
    if (s.length != 8) return fallback;
    final n = int.tryParse(s, radix: 16);
    return n == null ? fallback : Color(n);
  }
  IconData? _iconData(String raw) {
    switch (raw) {
${cases}
      default: return null;
    }
  }
  Widget _icon(String raw, Color color) {
    switch (raw) {
${customCases}
      default: break;
    }
    final data = _iconData(raw);
    if (data != null) return Icon(data, size: 18, color: color);
    if (raw.startsWith('emoji:')) return Text(raw.substring(6), style: const TextStyle(fontSize: 18));
    return const SizedBox.shrink();
  }
  TextEditingController _controller(String key) => controllers.putIfAbsent(key, () => TextEditingController());

  @override void dispose() { _berkiosPythonOutput?.cancel(); _berkiosPythonProcess?.kill(); HardwareKeyboard.instance.removeHandler(_onScriptKey); for (final t in scriptTimers) { t.cancel(); } for (final c in controllers.values) { c.dispose(); } for (final c in ifaceScrolls.values) { c.dispose(); } for (final f in focusNodes.values) { f.dispose(); } excelHost?.dispose(); appHost?.stop(); _tts?.stop(); _database?.close(); super.dispose(); }

  // ───────────── BERKIOS CODE : exécution des scripts de composants (v0.7.77) ─────────────
  Map<String, dynamic> get _scriptInterface => scriptIface ?? _interface(currentInterfaceId);

  Map<String, dynamic>? _scriptWidget(String ref) {
    final key = ref.trim();
    if (key.isEmpty) return null;
    final lower = key.toLowerCase();
    final list = <Map<String, dynamic>>[];
    for (final raw in (_scriptInterface['widgets'] as List? ?? const [])) {
      if (raw is Map) list.add(Map<String, dynamic>.from(raw));
    }
    for (final w in list) { if (w['id']?.toString() == key) return w; }
    for (final w in list) { if ((w['name']?.toString() ?? '') == key) return w; }
    for (final w in list) { if ((w['name']?.toString() ?? '').toLowerCase() == lower) return w; }
    for (final w in list) { if ((w['text']?.toString() ?? '').trim().toLowerCase() == lower) return w; }
    return null;
  }

  _ScriptGeo? _geometry(String ref) {
    final dot = ref.lastIndexOf('.');
    if (dot <= 0) return null;
    const props = <String, String>{'x': 'x', 'y': 'y', 'largeur': 'width', 'width': 'width', 'hauteur': 'height', 'height': 'height'};
    final prop = props[ref.substring(dot + 1).trim().toLowerCase()];
    if (prop == null) return null;
    final w = _scriptWidget(ref.substring(0, dot));
    return w == null ? null : _ScriptGeo(w, prop);
  }

  Offset _widgetOrigin(Map<String, dynamic> w) {
    final k = _key(_scriptInterface['id'].toString(), w['id'].toString());
    return positionOverrides[k] ?? Offset((w['x'] as num?)?.toDouble() ?? 0.0, (w['y'] as num?)?.toDouble() ?? 0.0);
  }

  String _scriptSource(Map<String, dynamic> w) {
    final script = w['script'];
    if (script is Map) return script['source']?.toString() ?? '';
    return '';
  }

  /// Code BERKIOS CODE de l'interface : variables globales et fonctions partagées par ses composants.
  String _interfaceSource(Map<String, dynamic> iface) {
    final script = iface['script'];
    if (script is Map) return script['source']?.toString() ?? '';
    return '';
  }

  bool _isDialogWidget(Map<String, dynamic> w) { final c = w['componentId']?.toString() ?? ''; return c == 'layout.modaldialog' || c == 'layout.boite.dialogue.confirmation'; }
  bool _isTabsWidget(Map<String, dynamic> w) { final c = w['componentId']?.toString() ?? ''; return c == 'layout.tabscontainer' || c == 'layout.panneau.onglets.verticaux'; }
  bool _defaultVisible(Map<String, dynamic> w) => _isDialogWidget(w) ? (w['dialogOpen'] == true && w['visible'] != false) : (w['visible'] != false);
  bool _widgetIsVisible(Map<String, dynamic> iface, Map<String, dynamic> w) => visibility[_key(iface['id'].toString(), w['id'].toString())] ?? _defaultVisible(w);
  List<Map<String, String>> _parseTabs(dynamic raw) {
    final lines = (raw is List ? raw : const []).map((e) => e.toString().trim()).where((e) => e.isNotEmpty).toList();
    final source = lines.isEmpty ? ['Général | Contenu de l’onglet Général.', 'Détails | Contenu de l’onglet Détails.', 'Historique | Contenu de l’onglet Historique.'] : lines.take(12).toList();
    return [for (var i = 0; i < source.length; i++) () { final cut = source[i].indexOf('|'); final title = (cut >= 0 ? source[i].substring(0, cut) : source[i]).trim(); return <String, String>{'title': title.isEmpty ? 'Onglet \${i + 1}' : title, 'content': cut >= 0 ? source[i].substring(cut + 1).trim() : ''}; }()];
  }
  // ── Navigation & menus (v0.7.308) : onglets, barre latérale, fil d’Ariane, menu contextuel, pagination, précédent / suivant ──
  static const Set<String> _navComponentIds = {'navigation.tabbar', 'layout.sidebar.navigation', 'navigation.breadcrumb.trail', 'navigation.contextmenu', 'navigation.pagination'};
  bool _isNavWidget(Map<String, dynamic> w) => w['type']?.toString() == 'panel' && _navComponentIds.contains(w['componentId']?.toString());
  final Map<String, int> pageSelection = {};
  final List<String> navHistory = [];
  int navIndex = -1;
  /// Affiche une interface en l’ajoutant à l’historique (précédent / suivant, fil d’Ariane).
  void _visitInterface(String id) {
    if (id == currentInterfaceId) return;
    if (navHistory.isEmpty) { navHistory.add(currentInterfaceId); navIndex = 0; }
    navHistory.removeRange(navIndex + 1, navHistory.length);
    navHistory.add(id);
    navIndex = navHistory.length - 1;
    setState(() => currentInterfaceId = id);
  }
  void _historyGo(int delta) {
    final next = navIndex + delta;
    if (navHistory.isEmpty || next < 0 || next >= navHistory.length) { notify(delta < 0 ? 'Aucune interface précédente.' : 'Aucune interface suivante.', 'info'); return; }
    navIndex = next;
    setState(() => currentInterfaceId = navHistory[next]);
  }
  /// Entrées « Libellé|@interface » ; à défaut, toutes les interfaces du projet.
  List<Map<String, String>> _navItems(Map<String, dynamic> w) {
    final out = <Map<String, String>>[];
    for (final raw in (w['options'] as List? ?? const [])) {
      final parts = raw.toString().split('|');
      final ref = (parts.length > 1 ? parts[1] : '').trim().replaceFirst(RegExp('^@'), '');
      final found = ref.isEmpty ? null : _findInterfaceByRef(ref);
      if (found != null) out.add({'id': found['id'].toString(), 'label': parts[0].trim().isEmpty ? found['name'].toString() : parts[0].trim()});
    }
    if (out.isEmpty) { for (final e in interfaces) { out.add({'id': e['id'].toString(), 'label': e['name'].toString()}); } }
    return out;
  }
  List<int> _pageWindow(int page, int count) {
    if (count <= 7) return [for (var i = 1; i <= count; i++) i];
    final keep = <int>{1, count, page - 1, page, page + 1};
    if (page <= 3) keep.addAll([2, 3, 4]);
    if (page >= count - 2) keep.addAll([count - 1, count - 2, count - 3]);
    final sorted = keep.where((n) => n >= 1 && n <= count).toList()..sort();
    final out = <int>[];
    for (var i = 0; i < sorted.length; i++) { if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.add(0); out.add(sorted[i]); }
    return out;
  }
  Future<void> _showContextMenu(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> w, Offset position) async {
    final options = (w['options'] as List? ?? const []).map((e) => e.toString()).where((e) => e.trim().isNotEmpty).toList();
    if (options.isEmpty) { notify('Ce menu contextuel ne contient aucune option.', 'info'); return; }
    final overlay = Overlay.of(context).context.findRenderObject() as RenderBox;
    final choice = await showMenu<int>(
      context: context,
      position: RelativeRect.fromRect(position & const Size(1, 1), Offset.zero & overlay.size),
      items: [for (var i = 0; i < options.length; i++) PopupMenuItem<int>(value: i, child: Text(options[i].split('|').first.trim()))],
    );
    if (choice == null || !context.mounted) return;
    final parts = options[choice].split('|');
    final label = parts.first.trim();
    final target = (parts.length > 1 ? parts[1] : '').trim();
    if (target.startsWith('#')) {
      final hiddenKey = _key(iface['id'].toString(), target.substring(1));
      setState(() => visibility[hiddenKey] = !(visibility[hiddenKey] ?? true));
    } else if (target.startsWith('@')) {
      final found = _findInterfaceByRef(target.substring(1));
      if (found == null) { notify('Interface introuvable : ' + target.substring(1), 'error'); } else { _visitInterface(found['id'].toString()); }
    } else if (target.isNotEmpty) {
      await _openExternal(target);
    } else {
      notify('Action sélectionnée : ' + label, 'info');
    }
  }
  Widget _buildNavigation(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> w, String text, Color fg, double fontSize) {
    final componentId = w['componentId']?.toString() ?? '';
    final key = _key(iface['id'].toString(), w['id'].toString());
    final accent = Theme.of(context).colorScheme.primary;
    if (componentId == 'navigation.pagination') {
      final count = ((w['pageCount'] as num?)?.toInt() ?? 10).clamp(1, 9999).toInt();
      final page = (pageSelection[key] ?? (w['pageCurrent'] as num?)?.toInt() ?? 1).clamp(1, count).toInt();
      void go(int next) {
        final target = next.clamp(1, count).toInt();
        if (target == page) return;
        final tableId = w['pageTargetId']?.toString() ?? '';
        setState(() {
          pageSelection[key] = target;
          if (tableId.isNotEmpty) tablePageIndexes[_key(iface['id'].toString(), tableId)] = target - 1;
        });
        _runEvents(context, iface, w, 'change');
      }
      Widget pageButton(int n) {
        final active = n == page;
        return Semantics(button: true, selected: active, label: 'Page ' + n.toString(), child: SizedBox(width: 40, height: 40, child: active
          ? FilledButton(style: FilledButton.styleFrom(padding: EdgeInsets.zero), onPressed: () {}, child: Text(n.toString(), style: const TextStyle(fontWeight: FontWeight.bold)))
          : OutlinedButton(style: OutlinedButton.styleFrom(padding: EdgeInsets.zero, foregroundColor: fg), onPressed: () => go(n), child: Text(n.toString()))));
      }
      return Center(child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: Column(mainAxisSize: MainAxisSize.min, children: [
        Row(mainAxisSize: MainAxisSize.min, children: [
          IconButton(tooltip: 'Page précédente', onPressed: page > 1 ? () => go(page - 1) : null, icon: const Icon(Icons.chevron_left)),
          for (final n in _pageWindow(page, count)) n == 0 ? Padding(padding: const EdgeInsets.symmetric(horizontal: 6), child: Text('…', style: TextStyle(color: fg))) : Padding(padding: const EdgeInsets.symmetric(horizontal: 3), child: pageButton(n)),
          IconButton(tooltip: 'Page suivante', onPressed: page < count ? () => go(page + 1) : null, icon: const Icon(Icons.chevron_right)),
        ]),
        Semantics(liveRegion: true, child: Text('Page ' + page.toString() + ' / ' + count.toString(), style: TextStyle(color: fg.withValues(alpha: .7), fontSize: fontSize * .85))),
      ])));
    }
    if (componentId == 'navigation.contextmenu') {
      return Builder(builder: (menuContext) => GestureDetector(
        behavior: HitTestBehavior.opaque,
        onSecondaryTapDown: (details) => _showContextMenu(menuContext, iface, w, details.globalPosition),
        onLongPressStart: (details) => _showContextMenu(menuContext, iface, w, details.globalPosition),
        child: Semantics(label: text.isNotEmpty ? text : 'Menu contextuel', hint: 'Clic droit ou appui long pour ouvrir le menu', container: true, onLongPress: () {
          final box = menuContext.findRenderObject() as RenderBox?;
          if (box != null) _showContextMenu(menuContext, iface, w, box.localToGlobal(box.size.center(Offset.zero)));
        }, child: Container(
          alignment: Alignment.center,
          decoration: BoxDecoration(border: Border.all(color: fg.withValues(alpha: .35)), borderRadius: BorderRadius.circular(8)),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            if (text.isNotEmpty) Text(text, textAlign: TextAlign.center, style: TextStyle(color: fg, fontSize: fontSize)),
            Text('Clic droit ou appui long', style: TextStyle(color: fg.withValues(alpha: .65), fontSize: fontSize * .8)),
          ]),
        )),
      ));
    }
    final current = currentInterfaceId;
    if (componentId == 'navigation.breadcrumb.trail') {
      final visited = navHistory.isEmpty ? <String>[current] : navHistory.sublist(0, navIndex + 1);
      final path = visited.where((id) => interfaces.any((e) => e['id'].toString() == id)).toList();
      if (!path.contains(current)) path.add(current);
      return Align(alignment: Alignment.centerLeft, child: Semantics(container: true, label: 'Fil d’Ariane', child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(mainAxisSize: MainAxisSize.min, children: [
        for (var i = 0; i < path.length; i++) ...[
          if (i > 0) Padding(padding: const EdgeInsets.symmetric(horizontal: 6), child: Text('›', style: TextStyle(color: fg.withValues(alpha: .65)))),
          if (path[i] == current)
            Text(_interface(path[i])['name'].toString(), style: TextStyle(color: fg, fontSize: fontSize, fontWeight: FontWeight.bold))
          else
            InkWell(onTap: () => _visitInterface(path[i]), child: Padding(padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 2), child: Text(_interface(path[i])['name'].toString(), style: TextStyle(color: accent, fontSize: fontSize, decoration: TextDecoration.underline)))),
        ],
      ]))));
    }
    final items = _navItems(w);
    final sidebar = componentId == 'layout.sidebar.navigation';
    Widget entry(Map<String, String> item) {
      final active = item['id'] == current;
      return Semantics(button: true, selected: active, label: item['label'], child: InkWell(
        onTap: () { _visitInterface(item['id']!); _runEvents(context, iface, w, 'click'); },
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: sidebar && active ? accent.withValues(alpha: .14) : null,
            border: sidebar ? Border(left: BorderSide(color: active ? accent : Colors.transparent, width: 3)) : Border(bottom: BorderSide(color: active ? accent : Colors.transparent, width: 3)),
          ),
          child: Text(item['label']!, style: TextStyle(color: fg, fontSize: fontSize, fontWeight: active ? FontWeight.bold : FontWeight.normal)),
        ),
      ));
    }
    if (sidebar) {
      return SingleChildScrollView(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (text.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(14, 8, 14, 6), child: Text(text, style: TextStyle(color: fg, fontSize: fontSize, fontWeight: FontWeight.bold))),
        for (final item in items) entry(item),
      ]));
    }
    return Align(alignment: Alignment.topLeft, child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(mainAxisSize: MainAxisSize.min, children: [for (final item in items) entry(item)])));
  }

  int _currentTab(Map<String, dynamic> iface, Map<String, dynamic> w) { final tabs = _parseTabs(w['options']); return (tabSelection[_key(iface['id'].toString(), w['id'].toString())] ?? (w['activeTab'] as num?)?.toInt() ?? 0).clamp(0, tabs.length - 1).toInt(); }
  bool _hostedHidden(Map<String, dynamic> iface, List<dynamic> all, Map<String, dynamic> w, [int depth = 0]) {
    final hostId = w['hostId']?.toString() ?? '';
    if (hostId.isEmpty || depth > 4 || hostId == w['id']?.toString()) return false;
    Map<String, dynamic>? host;
    for (final raw in all) { if (raw is Map && raw['id']?.toString() == hostId) { host = Map<String, dynamic>.from(raw); break; } }
    if (host == null) return false;
    if (!_widgetIsVisible(iface, host)) return true;
    if (_isTabsWidget(host) && (((w['hostTab'] as num?)?.toInt() ?? 0).clamp(0, _parseTabs(host['options']).length - 1)) != _currentTab(iface, host)) return true;
    return _hostedHidden(iface, all, host, depth + 1);
  }
  int _layerOf(List<dynamic> all, Map<String, dynamic> w) {
    if (_isDialogWidget(w)) return 1;
    var hostId = w['hostId']?.toString() ?? '';
    for (var depth = 0; hostId.isNotEmpty && depth < 4; depth++) {
      Map<String, dynamic>? host;
      for (final raw in all) { if (raw is Map && raw['id']?.toString() == hostId) { host = Map<String, dynamic>.from(raw); break; } }
      if (host == null) return 0;
      if (_isDialogWidget(host)) return 2;
      hostId = host['hostId']?.toString() ?? '';
    }
    return 0;
  }

  Future<void> _runStatements(Map<String, dynamic> iface, List<ScriptStatement> statements) async {
    if (scriptDepth >= 6) return;
    final previous = scriptIface;
    scriptIface = iface;
    scriptDepth++;
    try {
      await scriptEngine.runStatements(statements);
    } finally {
      scriptDepth--;
      scriptIface = previous;
    }
  }

  Future<void> _runScript(Map<String, dynamic> iface, Map<String, dynamic> widget, String eventName) async {
    final source = _scriptSource(widget);
    if (source.trim().isEmpty || scriptDepth >= 6) return;
    final ifaceSource = _interfaceSource(iface);
    final wanted = scriptEngine.hasHandler(source, eventName, ifaceSource) || (eventName == 'click' && scriptEngine.parse(source, ifaceSource).diagnostics.isNotEmpty);
    if (!wanted) return;
    final previous = scriptIface;
    scriptIface = iface;
    scriptDepth++;
    try {
      await scriptEngine.runEvent(source, eventName, ifaceSource);
    } finally {
      scriptDepth--;
      scriptIface = previous;
    }
  }

  void _onInterfaceShown() {
    if (!mounted) return;
    final iface = _interface(currentInterfaceId);
    final prefix = iface['id'].toString() + '::';
    loadedScripts.removeWhere((k) => k.startsWith(prefix));
    stoppedTimers.clear();
    _purgeBuiltWidgets(iface);
    _startScriptTimers();
    _loadInterface(iface);
  }

  /// Variables globales de l'interface d'abord, puis les « quand chargement » de ses composants.
  Future<void> _loadInterface(Map<String, dynamic> iface) async {
    final ifaceSource = _interfaceSource(iface);
    if (ifaceSource.trim().isNotEmpty && scriptDepth < 6) {
      final previous = scriptIface;
      scriptIface = iface;
      scriptDepth++;
      try {
        await scriptEngine.runInterface(ifaceSource);
      } finally {
        scriptDepth--;
        scriptIface = previous;
      }
    }
    if (!mounted || currentInterfaceId != iface['id'].toString()) return;
    for (final raw in (iface['widgets'] as List? ?? const [])) {
      if (raw is! Map) continue;
      final w = Map<String, dynamic>.from(raw);
      final key = _key(iface['id'].toString(), w['id'].toString());
      if (_scriptSource(w).isEmpty || !loadedScripts.add(key)) continue;
      _runEvents(context, iface, w, 'load');
    }
  }

  void _startScriptTimers() {
    for (final t in scriptTimers) { t.cancel(); }
    scriptTimers.clear();
    final iface = _interface(currentInterfaceId);
    for (final raw in (iface['widgets'] as List? ?? const [])) {
      if (raw is! Map) continue;
      final w = Map<String, dynamic>.from(raw);
      final source = _scriptSource(w);
      if (source.isEmpty) continue;
      var index = 0;
      for (final block in scriptEngine.timers(source, _interfaceSource(iface))) {
        final timerKey = _key(iface['id'].toString(), w['id'].toString()) + '#' + index.toString();
        index++;
        scriptTimers.add(Timer.periodic(Duration(milliseconds: block.ms), (_) async {
          if (!mounted || stoppedTimers.contains(timerKey) || currentInterfaceId != iface['id'].toString() || !_widgetIsVisible(iface, w)) return;
          runningTimerKey = timerKey;
          await _runStatements(iface, block.statements);
          runningTimerKey = null;
        }));
      }
    }
  }

  String _scriptKeyName(LogicalKeyboardKey k) {
    if (k == LogicalKeyboardKey.arrowUp) return 'arrowup';
    if (k == LogicalKeyboardKey.arrowDown) return 'arrowdown';
    if (k == LogicalKeyboardKey.arrowLeft) return 'arrowleft';
    if (k == LogicalKeyboardKey.arrowRight) return 'arrowright';
    if (k == LogicalKeyboardKey.space) return ' ';
    if (k == LogicalKeyboardKey.enter || k == LogicalKeyboardKey.numpadEnter) return 'enter';
    if (k == LogicalKeyboardKey.escape) return 'escape';
    if (k == LogicalKeyboardKey.tab) return 'tab';
    if (k == LogicalKeyboardKey.delete) return 'delete';
    if (k == LogicalKeyboardKey.backspace) return 'backspace';
    return k.keyLabel.toLowerCase();
  }

  void _dispatchScriptKeyUp(KeyEvent event) {
    if (!mounted || scriptDepth >= 6) return;
    final name = _scriptKeyName(event.logicalKey);
    if (name.isEmpty) return;
    final iface = _interface(currentInterfaceId);
    final targets = <Map<String, dynamic>>[];
    for (final raw in (iface['widgets'] as List? ?? const [])) {
      if (raw is! Map) continue;
      final w = Map<String, dynamic>.from(raw);
      final source = _scriptSource(w);
      if (source.isEmpty || !_widgetIsVisible(iface, w)) continue;
      if (scriptEngine.keysUp(source).contains(name)) targets.add(w);
    }
    if (targets.isEmpty) return;
    () async {
      final previous = scriptIface;
      scriptIface = iface;
      scriptDepth++;
      try {
        for (final w in targets) { await scriptEngine.runKeyUp(_scriptSource(w), name, _interfaceSource(iface)); }
      } finally {
        scriptDepth--;
        scriptIface = previous;
      }
    }();
  }

  bool _onScriptKey(KeyEvent event) {
    if (event is KeyUpEvent) { _dispatchScriptKeyUp(event); return false; }
    if (event is! KeyDownEvent && event is! KeyRepeatEvent) return false;
    if (!mounted) return false;
    final route = ModalRoute.of(context);
    if (route != null && !route.isCurrent) return false;
    final hk = HardwareKeyboard.instance;
    if (hk.isControlPressed || hk.isAltPressed || hk.isMetaPressed) return false;
    final name = _scriptKeyName(event.logicalKey);
    if (name.isEmpty) return false;
    final typing = FocusManager.instance.primaryFocus?.context?.widget is EditableText;
    if (typing && name != 'enter') return false;
    final iface = _interface(currentInterfaceId);
    final targets = <Map<String, dynamic>>[];
    for (final raw in (iface['widgets'] as List? ?? const [])) {
      if (raw is! Map) continue;
      final w = Map<String, dynamic>.from(raw);
      final source = _scriptSource(w);
      if (source.isEmpty || !_widgetIsVisible(iface, w)) continue;
      if (scriptEngine.keys(source, _interfaceSource(iface)).contains(name)) targets.add(w);
    }
    if (targets.isEmpty) return false;
    _dispatchScriptKey(iface, targets, name);
    return true;
  }

  Future<void> _dispatchScriptKey(Map<String, dynamic> iface, List<Map<String, dynamic>> targets, String name) async {
    if (scriptDepth >= 6) return;
    final previous = scriptIface;
    scriptIface = iface;
    scriptDepth++;
    try {
      for (final w in targets) { await scriptEngine.runKey(_scriptSource(w), name, _interfaceSource(iface)); }
    } finally {
      scriptDepth--;
      scriptIface = previous;
    }
  }

  FocusNode _focusNodeFor(Map<String, dynamic> iface, Map<String, dynamic> w, String key) {
    final node = focusNodes.putIfAbsent(key, () => FocusNode());
    if (focusListening.add(key)) {
      var hadFocus = false;
      node.addListener(() {
        if (node.hasFocus == hadFocus) return;
        hadFocus = node.hasFocus;
        _runEvents(context, iface, w, hadFocus ? 'focus' : 'blur');
      });
    }
    return node;
  }

  Widget _scriptWrap(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> w, String key, Widget child) {
    var result = child;
    final animations = animationCounters[key] ?? 0;
    if (animations > 0) {
      final kind = animationKinds[key] ?? 'pulse';
      result = TweenAnimationBuilder<double>(
        key: ValueKey<int>(animations),
        tween: Tween<double>(begin: 0, end: 1),
        duration: Duration(milliseconds: (kind == 'fade' || kind == 'fade-in') ? 600 : ((kind == 'bounce' || kind == 'spin') ? 800 : 500)),
        builder: (animContext, t, inner) {
          if (kind == 'shake') return Transform.translate(offset: Offset(math.sin(t * math.pi * 6) * 8 * (1 - t), 0), child: inner);
          if (kind == 'shake-y') return Transform.translate(offset: Offset(0, math.sin(t * math.pi * 6) * 8 * (1 - t)), child: inner);
          if (kind == 'fade') return Opacity(opacity: 1 - 0.8 * math.sin(t * math.pi), child: inner);
          if (kind == 'fade-in') return Opacity(opacity: t, child: inner);
          if (kind == 'bounce') return Transform.translate(offset: Offset(0, -14 * math.sin(t * math.pi * 2).abs() * (1 - t)), child: inner);
          if (kind == 'spin') return Transform.rotate(angle: 2 * math.pi * t, child: inner);
          if (kind == 'zoom') return Transform.scale(scale: 0.55 + 0.65 * t, child: inner);
          if (kind == 'slide-left') return Transform.translate(offset: Offset(80 * (1 - t), 0), child: inner);
          if (kind == 'slide-right') return Transform.translate(offset: Offset(-80 * (1 - t), 0), child: inner);
          if (kind == 'slide-up') return Transform.translate(offset: Offset(0, 60 * (1 - t)), child: inner);
          if (kind == 'slide-down') return Transform.translate(offset: Offset(0, -60 * (1 - t)), child: inner);
          return Transform.scale(scale: 1 + 0.12 * math.sin(t * math.pi), child: inner);
        },
        child: result,
      );
    }
    if (disabledKeys.contains(key)) result = IgnorePointer(child: Opacity(opacity: 0.5, child: result));
    const interactive = <String>{'button', 'input', 'checkbox', 'switch', 'radio', 'dropdown', 'select', 'slider'};
    final source = _scriptSource(w);
    if (source.isNotEmpty && !interactive.contains(w['type']?.toString() ?? '') && scriptEngine.hasHandler(source, 'click', _interfaceSource(iface))) {
      result = MouseRegion(cursor: SystemMouseCursors.click, child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: () => _runEvents(context, iface, w, 'click'), child: result));
    }
    return result;
  }

  Map<String, dynamic>? _findInterfaceByRef(String ref) {
    final key = ref.trim();
    for (final e in interfaces) { if (e['id'].toString() == key) return e; }
    for (final e in interfaces) { if (e['name'].toString() == key) return e; }
    final lower = key.toLowerCase();
    for (final e in interfaces) { if (e['name'].toString().toLowerCase() == lower) return e; }
    return null;
  }

  Future<void> _openExternal(String url) async {
    try {
      if (Platform.isWindows) {
        await Process.start('rundll32', ['url.dll,FileProtocolHandler', url]);
      } else if (Platform.isMacOS) {
        await Process.start('open', [url]);
      } else if (Platform.isLinux) {
        await Process.start('xdg-open', [url]);
      } else if (Platform.isAndroid || Platform.isIOS) {
        // Mobile : url_launcher ; seuls http, https, mailto et tel sont autorisés.
        final uri = Uri.tryParse(url);
        if (uri == null || !const {'http', 'https', 'mailto', 'tel'}.contains(uri.scheme.toLowerCase())) {
          notify('Lien refusé : protocole non autorisé.', 'error');
          return;
        }
        final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
        if (!opened) notify('Aucune application ne peut ouvrir ce lien.', 'error');
      } else {
        notify('Ouverture de liens non prise en charge sur cette plateforme.', 'error');
      }
    } catch (e) {
      notify('Ouverture impossible : ' + e.toString(), 'error');
    }
  }

  Future<void> _loadScriptStore() async {
    try {
      final base = await getDatabasesPath();
      final file = File(p.join(base, 'berkios_store_${safeName(project.name)}.json'));
      scriptStoreFile = file;
      if (await file.exists()) {
        final decoded = jsonDecode(await file.readAsString());
        if (decoded is Map) { decoded.forEach((k, v) { scriptStore.putIfAbsent(k.toString(), () => v.toString()); }); }
      }
    } catch (_) {}
  }

  Future<void> _saveScriptStore() async {
    final file = scriptStoreFile;
    if (file == null) return;
    try {
      await file.parent.create(recursive: true);
      await file.writeAsString(jsonEncode(scriptStore));
    } catch (_) {}
  }

  void _notifyScriptChange(Map<String, dynamic> iface, Map<String, dynamic> w) {
    if (scriptDepth >= 6) return;
    _runEvents(context, iface, w, 'change');
  }

  // ── Implémentation de BerkiosScriptHost ──
  @override bool hasTarget(String ref) => BerkiosVideoHub.instance.isRef(ref) || _geometry(ref) != null || _scriptWidget(ref) != null;

  @override String getValue(String ref) {
    if (BerkiosVideoHub.instance.isRef(ref)) return BerkiosVideoHub.instance.read(ref);
    final iface = _scriptInterface;
    final geo = _geometry(ref);
    if (geo != null) {
      final o = _widgetOrigin(geo.widget);
      if (geo.prop == 'x') return formatNumber(o.dx);
      if (geo.prop == 'y') return formatNumber(o.dy);
      return formatNumber((geo.widget[geo.prop] as num?)?.toDouble() ?? 0.0);
    }
    final w = _scriptWidget(ref);
    if (w == null) return '';
    final key = _key(iface['id'].toString(), w['id'].toString());
    final componentId = w['componentId']?.toString() ?? '';
    final options = (w['options'] as List? ?? const []).map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
    switch (w['type']?.toString()) {
      case 'input':
        if (componentId == 'input.searchable.select') return dropdownValues[key] ?? '';
        if (componentId == 'input.tags.chips') return (multiValues[key] ?? const <String>[]).join(', ');
        return _controller(key).text;
      case 'checkbox':
        return (checkboxValues[key] ?? false) ? 'true' : 'false';
      case 'switch':
        return (switchValues[key] ?? false) ? 'true' : 'false';
      case 'slider':
        return formatNumber(sliderValues[key] ?? (w['min'] as num?)?.toDouble() ?? 0.0);
      case 'dropdown':
      case 'select':
        if (options.isEmpty) return _controller(key).text;
        return dropdownValues[key] ?? options.first;
      case 'radio':
        return radioValues[key] ?? (options.isNotEmpty ? options.first : '');
      default:
        return textOverrides[key] ?? _excelCellText(w) ?? w['text']?.toString() ?? '';
    }
  }

  @override void setValue(String ref, String value) {
    final iface = _scriptInterface;
    final geo = _geometry(ref);
    if (geo != null) {
      final n = double.tryParse(value.trim().replaceFirst(',', '.'));
      if (n == null) throw BerkiosHostError('La position doit être numérique.');
      final o = _widgetOrigin(geo.widget);
      final id = geo.widget['id'].toString();
      if (geo.prop == 'x') {
        placeAt(id, n, o.dy);
      } else if (geo.prop == 'y') {
        placeAt(id, o.dx, n);
      } else {
        throw BerkiosHostError("La taille d’un composant ne peut pas être modifiée par un script.");
      }
      return;
    }
    final w = _scriptWidget(ref);
    if (w == null) throw BerkiosHostError('Composant introuvable : « ' + ref + ' »');
    final key = _key(iface['id'].toString(), w['id'].toString());
    final componentId = w['componentId']?.toString() ?? '';
    final options = (w['options'] as List? ?? const []).map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
    final truthy = value == 'true' || value == '1';
    final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {});
    final modelId = binding['modelId']?.toString() ?? '';
    final field = binding['field']?.toString() ?? '';
    switch (w['type']?.toString()) {
      case 'input':
        if (componentId == 'input.searchable.select') {
          setState(() => dropdownValues[key] = value);
        } else {
          final controller = _controller(key);
          controller.value = TextEditingValue(text: value, selection: TextSelection.collapsed(offset: value.length));
          if (_isExcelBound(w)) _writeExcelInput(key, w, value);
          if (modelId.isNotEmpty && field.isNotEmpty) {
            boundValues[_bindingKey(modelId, field)] = value;
            _writeBoundValue(iface, w, value);
          }
        }
        _notifyScriptChange(iface, w);
        break;
      case 'checkbox':
        setState(() => checkboxValues[key] = truthy);
        if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, truthy);
        _notifyScriptChange(iface, w);
        break;
      case 'switch':
        setState(() => switchValues[key] = truthy);
        if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, truthy);
        _notifyScriptChange(iface, w);
        break;
      case 'slider':
        final minValue = (w['min'] as num?)?.toDouble() ?? 0.0;
        final maxValue = (w['max'] as num?)?.toDouble() ?? 100.0;
        final n = double.tryParse(value.trim().replaceFirst(',', '.')) ?? minValue;
        setState(() => sliderValues[key] = n.clamp(minValue, maxValue > minValue ? maxValue : minValue + 1).toDouble());
        _notifyScriptChange(iface, w);
        break;
      case 'dropdown':
      case 'select':
        if (options.isEmpty) {
          _controller(key).text = value;
        } else {
          setState(() => dropdownValues[key] = value);
        }
        _notifyScriptChange(iface, w);
        break;
      case 'radio':
        setState(() => radioValues[key] = value);
        _notifyScriptChange(iface, w);
        break;
      default:
        setState(() => textOverrides[key] = value);
    }
  }

  @override void setVisibility(String ref, String mode) {
    final w = _scriptWidget(ref);
    if (w == null) return;
    final iface = _scriptInterface;
    final key = _key(iface['id'].toString(), w['id'].toString());
    final now = visibility[key] ?? _defaultVisible(w);
    setState(() => visibility[key] = mode == 'show' ? true : (mode == 'hide' ? false : !now));
  }

  @override void notify(String message, String kind) {
    if (!mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    messenger.hideCurrentSnackBar();
    final background = kind == 'error' ? const Color(0xFFB91C1C) : (kind == 'warning' ? const Color(0xFFB54708) : (kind == 'success' ? const Color(0xFF067647) : null));
    messenger.showSnackBar(SnackBar(content: Text(message), backgroundColor: background));
  }

  @override void openTarget(String target) {
    final t = target.trim();
    if (RegExp(r'^(https?://|mailto:|tel:)', caseSensitive: false).hasMatch(t)) {
      _openExternal(t);
      return;
    }
    final found = _findInterfaceByRef(t);
    if (found == null) {
      notify('Interface introuvable : « ' + t + ' »', 'error');
      return;
    }
    _runAction(context, _scriptInterface, {'buttonAction': {'type': 'open-interface', 'targetInterfaceId': found['id'].toString()}});
  }

  // ── Composants créés par code (commandes « Composants par code » : cartes, panneau, bouton…, v0.7.307) ──
  // Ils sont rangés dans la liste des composants de l'interface affichée, marqués « dynamicGroup », et retirés à chaque nouvelle arrivée sur l'interface.
  bool _builtDirty = false;

  List<dynamic> _mutableWidgets(Map<String, dynamic> iface) {
    final raw = iface['widgets'];
    if (raw is List<dynamic>) {
      try {
        raw.add(null);
        raw.removeLast();
        return raw;
      } catch (_) {
        final copy = List<dynamic>.of(raw);
        iface['widgets'] = copy;
        return copy;
      }
    }
    final created = <dynamic>[];
    iface['widgets'] = created;
    return created;
  }

  void _forgetBuiltState(Map<String, dynamic> iface, String id) {
    final k = _key(iface['id'].toString(), id);
    textOverrides.remove(k);
    visibility.remove(k);
    positionOverrides.remove(k);
    checkboxValues.remove(k);
    switchValues.remove(k);
    dropdownValues.remove(k);
    sliderValues.remove(k);
    multiValues.remove(k);
    controllers[k]?.clear();
  }

  void _purgeBuiltWidgets(Map<String, dynamic> iface) {
    final list = iface['widgets'];
    if (list is! List || !list.any((raw) => raw is Map && raw.containsKey('dynamicGroup'))) return;
    final ids = <String>[for (final raw in list) if (raw is Map && raw.containsKey('dynamicGroup')) raw['id'].toString()];
    for (final id in ids) { _forgetBuiltState(iface, id); }
    iface['widgets'] = [for (final raw in list) if (!(raw is Map && raw.containsKey('dynamicGroup'))) raw];
  }

  @override void spawnWidget(Map<String, dynamic> widget) {
    final iface = _scriptInterface;
    final list = _mutableWidgets(iface);
    final name = widget['name'].toString();
    var replaced = -1;
    for (var i = 0; i < list.length; i++) {
      final raw = list[i];
      if (raw is! Map) continue;
      final built = raw.containsKey('dynamicGroup');
      if (!built && (raw['id']?.toString() == name || raw['name']?.toString() == name)) {
        throw BerkiosHostError("Un composant « " + name + " » existe déjà dans le projet : choisissez un autre nom.");
      }
      if (built && raw['id']?.toString() == widget['id'].toString()) replaced = i;
    }
    if (replaced >= 0) {
      _forgetBuiltState(iface, widget['id'].toString());
      list[replaced] = widget;
      _builtDirty = true;
      return;
    }
    var total = 0;
    for (final other in interfaces) {
      for (final raw in (other['widgets'] as List? ?? const [])) {
        if (raw is Map && raw.containsKey('dynamicGroup')) total++;
      }
    }
    if (total >= maxBuiltWidgets) throw BerkiosHostError("Trop de composants créés par code (" + maxBuiltWidgets.toString() + " au maximum).");
    list.add(widget);
    _builtDirty = true;
  }

  @override int despawnWidgets(String? group, String? name) {
    final iface = _scriptInterface;
    final raw = iface['widgets'];
    if (raw is! List) return 0;
    final removed = <String>[];
    final kept = <dynamic>[];
    for (final item in raw) {
      final built = item is Map && item.containsKey('dynamicGroup');
      if (built && ((group != null && item['dynamicGroup']?.toString() == group) || (name != null && item['id']?.toString() == name))) {
        removed.add(item['id'].toString());
      } else {
        kept.add(item);
      }
    }
    if (removed.isEmpty) return 0;
    for (final id in removed) { _forgetBuiltState(iface, id); }
    iface['widgets'] = kept;
    _builtDirty = true;
    return removed.length;
  }

  @override void spawnCommit() {
    if (!_builtDirty) return;
    _builtDirty = false;
    if (mounted) setState(() {});
  }

  @override Future<String> dataTableCommand(String target, String op, List<String> args) async {
    final w = _scriptWidget(target);
    if (w == null || w['type']?.toString() != 'datatable') throw BerkiosHostError('« ' + target + " » n'est pas un tableau de données.");
    final t = _dataTableFor(_scriptInterface, w);
    final String out;
    try {
      out = runDataTableOp(t, op, args);
    } on DataTableError catch (e) {
      throw BerkiosHostError(e.message);
    }
    const readOnly = <String>{'selection', 'selection-value', 'row', 'value', 'last-id', 'count', 'calc', 'export', 'page-info', 'has-column', 'has-row', 'last-edit', 'last-edit-value'};
    if (!readOnly.contains(op) && mounted) setState(() {});
    return out;
  }

  @override Future<String> workbookCommand(String action, List<String> args) async {
    final host = excelHost;
    if (host != null) {
      // ActiveSheet = la feuille affichée (VBA : Range("G6") sans feuille lit la feuille de l'interface courante).
      if ((_interface(currentInterfaceId)['kind']?.toString() ?? 'page') == 'page') host.setActiveSheetIfExists(_interface(currentInterfaceId)['name']?.toString() ?? '');
      if (action == 'sheet.print' || action == 'sheet.export-pdf') { await _printSheet(host, action == 'sheet.export-pdf', args.isNotEmpty ? args[0] : ''); return ''; }
      try {
        final out = host.execute(action, args);
        if (action.startsWith('table.') || action.startsWith('cell.') || action == 'row.delete') { if (mounted) setState(() {}); }
        return out;
      } on ExcelHostError catch (e) {
        throw BerkiosHostError(e.message);
      }
    }
    // Sans classeur embarqué : seules les commandes de navigation sont possibles.
    switch (action) {
      case 'sheet.activate': return ''; // l'interface de la feuille est affichée par gotoInterface (runtime du script)
      case 'form.close': // VBA : Unload Me
        if (Navigator.of(context).canPop()) { Navigator.of(context).pop(); } else { _goHome(); }
        return '';
      default: break;
    }
    // Projet sans classeur embarqué : ces commandes ne s'exécutent que dans le Studio.
    throw BerkiosHostError('La commande « Classeur Excel » (' + action + ') n\\'est pas disponible dans cette application : le classeur n\\'y est pas embarqué.');
  }

  @override Future<String> uiCommand(String action, List<String> args) async {
    switch (action) {
      case 'naviguer-vers':
        gotoInterface(args.isEmpty ? '' : args[0]);
        return '';
      case 'naviguer-retour':
        if (Navigator.of(context).canPop()) { Navigator.of(context).pop(); } else { _goHome(); }
        return '';
      case 'fermer':
        // Fermer l interface courante : retour arriere, sinon accueil.
        if (args.isEmpty || args[0].trim().isEmpty || _findInterfaceByRef(args[0])?['id']?.toString() == currentInterfaceId) {
          if (Navigator.of(context).canPop()) { Navigator.of(context).pop(); } else { _goHome(); }
        }
        return '';
      case 'redimensionner':
      case 'geometrie':
        if (Platform.isWindows || Platform.isLinux || Platform.isMacOS) {
          final w = double.tryParse(args.length > 1 ? args[1] : '') ?? 0;
          final h = double.tryParse(args.length > 2 ? args[2] : '') ?? 0;
          if (w > 0 && h > 0) await windowManager.setSize(Size(w, h));
          if (action == 'geometrie' && args.length >= 5) {
            final x = double.tryParse(args[3]);
            final y = double.tryParse(args[4]);
            if (x != null && y != null) await windowManager.setPosition(Offset(x, y));
          }
        }
        return '';
      case 'plein-ecran':
        if (Platform.isWindows || Platform.isLinux || Platform.isMacOS) {
          final how = args.length > 1 ? args[1] : 'vrai';
          final on = how == 'basculer' ? !(await windowManager.isFullScreen()) : how != 'faux';
          await windowManager.setFullScreen(on);
        }
        return '';
      case 'defilement': {
        // defilement ["Interface"] [vrai|faux|basculer] [vertical|horizontal|les-deux]
        const flags = <String, String>{'vrai': 'vrai', 'true': 'vrai', 'oui': 'vrai', 'on': 'vrai', '1': 'vrai', 'faux': 'faux', 'false': 'faux', 'non': 'faux', 'off': 'faux', '0': 'faux', 'basculer': 'basculer', 'toggle': 'basculer'};
        const dirs = <String, String>{'vertical': 'vertical', 'verticale': 'vertical', 'horizontal': 'horizontal', 'horizontale': 'horizontal', 'both': 'both', 'les-deux': 'both', 'deux': 'both', 'tous': 'both'};
        final words = <String>[for (final a in args) a.trim()];
        var how = '';
        var dir = '';
        for (var k = 0; k < 2 && words.isNotEmpty; k++) {
          final last = words.last.toLowerCase();
          if (how.isEmpty && flags.containsKey(last)) { how = flags[last]!; words.removeLast(); }
          else if (dir.isEmpty && dirs.containsKey(last)) { dir = dirs[last]!; words.removeLast(); }
          else { break; }
        }
        if (words.length > 1) throw BerkiosHostError('Syntaxe : defilement ["Interface"] [vrai|faux|basculer] [vertical|horizontal|les-deux]');
        final Map<String, dynamic>? target = (words.isEmpty || words[0].isEmpty) ? _scriptInterface : _findInterfaceByRef(words[0]);
        if (target == null) throw BerkiosHostError('Interface introuvable : « ' + words[0] + ' »');
        final id = target['id'].toString();
        final current = _isScrollable(target);
        setState(() {
          scrollOverrides[id] = how == 'basculer' ? !current : how != 'faux';
          if (dir.isNotEmpty) scrollDirOverrides[id] = dir;
        });
        return '';
      }
      case 'defiler': {
        // defiler ["Interface"] haut|bas|gauche|droite|debut|fin | position y [x] | relatif dy [dx] | vers "Composant"
        const usage = 'Syntaxe : defiler ["Interface"] haut|bas|gauche|droite|debut|fin | position y [x] | relatif dy [dx] | vers "Composant"';
        const keys = <String, String>{'haut': 'haut', 'top': 'haut', 'bas': 'bas', 'bottom': 'bas', 'gauche': 'gauche', 'left': 'gauche', 'droite': 'droite', 'right': 'droite', 'debut': 'debut', 'début': 'debut', 'start': 'debut', 'fin': 'fin', 'end': 'fin', 'position': 'position', 'pos': 'position', 'relatif': 'relatif', 'relative': 'relatif', 'vers': 'vers', 'to': 'vers'};
        final words = <String>[for (final a in args) a.trim()];
        if (words.isEmpty) throw BerkiosHostError(usage);
        final at = keys.containsKey(words[0].toLowerCase()) ? 0 : ((words.length > 1 && keys.containsKey(words[1].toLowerCase())) ? 1 : -1);
        if (at < 0) throw BerkiosHostError(usage);
        final Map<String, dynamic>? target = at == 1 ? _findInterfaceByRef(words[0]) : _scriptInterface;
        if (target == null) throw BerkiosHostError('Interface introuvable : « ' + words[0] + ' »');
        final key = keys[words[at].toLowerCase()]!;
        final rest = words.sublist(at + 1);
        final simple = key == 'haut' || key == 'bas' || key == 'gauche' || key == 'droite' || key == 'debut' || key == 'fin';
        if (simple && rest.isNotEmpty) throw BerkiosHostError(usage);
        if (key == 'vers' && rest.length != 1) throw BerkiosHostError(usage);
        if ((key == 'position' || key == 'relatif') && (rest.isEmpty || rest.length > 2)) throw BerkiosHostError(usage);
        double number(int i) {
          final n = double.tryParse(rest[i].replaceAll(',', '.'));
          if (n == null) throw BerkiosHostError('Valeur numérique attendue (reçu « ' + rest[i] + ' »).');
          return n;
        }
        if (!_isScrollable(target)) throw BerkiosHostError('Le défilement de cette interface est désactivé : activez-le dans ses propriétés ou avec « defilement vrai ».');
        final id = target['id'].toString();
        final dir = _scrollDirection(target);
        final canV = dir != 'horizontal';
        final canH = dir != 'vertical';
        final vc = ifaceScrolls[id + '#v'];
        final hc = ifaceScrolls[id + '#h'];
        double maxOf(ScrollController? c) => (c != null && c.hasClients) ? c.position.maxScrollExtent : 0.0;
        double offsetOf(ScrollController? c) => (c != null && c.hasClients) ? c.offset : 0.0;
        final scale = scrollScales[id] ?? 1.0;
        double? top;
        double? left;
        switch (key) {
          case 'haut': top = 0; break;
          case 'bas': top = maxOf(vc); break;
          case 'gauche': left = 0; break;
          case 'droite': left = maxOf(hc); break;
          case 'debut': top = 0; left = 0; break;
          case 'fin': top = maxOf(vc); left = maxOf(hc); break;
          case 'position':
            top = number(0) * scale;
            if (rest.length > 1) left = number(1) * scale;
            break;
          case 'relatif':
            top = offsetOf(vc) + number(0) * scale;
            if (rest.length > 1) left = offsetOf(hc) + number(1) * scale;
            break;
          default:
            if (!scrollScales.containsKey(id)) throw BerkiosHostError('« defiler vers » est pris en charge avec une disposition libre (positions x/y) uniquement.');
            final needle = rest[0].toLowerCase();
            Map<String, dynamic>? found;
            for (final raw in (target['widgets'] as List? ?? const [])) {
              if (raw is! Map) continue;
              if (raw['id']?.toString() == rest[0] || (raw['name']?.toString() ?? '').toLowerCase() == needle || (raw['text']?.toString() ?? '').trim().toLowerCase() == needle) { found = Map<String, dynamic>.from(raw); break; }
            }
            if (found == null) throw BerkiosHostError('Composant introuvable : « ' + rest[0] + ' »');
            if (canV) top = ((found['y'] as num?)?.toDouble() ?? 0.0) * scale;
            if (canH) left = ((found['x'] as num?)?.toDouble() ?? 0.0) * scale;
        }
        const duration = Duration(milliseconds: 250);
        if (top != null && canV && vc != null && vc.hasClients) await vc.animateTo(top.clamp(0.0, vc.position.maxScrollExtent).toDouble(), duration: duration, curve: Curves.easeOut);
        if (left != null && canH && hc != null && hc.hasClients) await hc.animateTo(left.clamp(0.0, hc.position.maxScrollExtent).toDouble(), duration: duration, curve: Curves.easeOut);
        return '';
      }
      case 'parametre-route':
        return '';
      case 'dialogue-ouvrir':
        await showDialog<void>(context: context, builder: (dialogContext) => AlertDialog(title: Text(args[0]), content: Text(args[1]), actions: [TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Fermer'))]));
        return '';
      case 'dialogue-fermer':
        if (Navigator.of(context).canPop()) Navigator.of(context).pop();
        return '';
      case 'toast':
        final kind = args.length > 1 ? args[1] : 'info';
        notify(args[0], (kind == 'error' || kind == 'warning' || kind == 'success') ? kind : 'info');
        return '';
      default:
        throw BerkiosHostError('Commande « ' + action + ' » non prise en charge par cette application générée.');
    }
  }

  @override void toggleSidebar() => _toggleSidebar();

  @override String getTheme() {
    final mode = _berkiosThemeModeNotifier.value;
    if (mode == ThemeMode.dark) return 'dark';
    if (mode == ThemeMode.light) return 'light';
    return MediaQuery.platformBrightnessOf(context) == Brightness.dark ? 'dark' : 'light';
  }

  @override String setTheme(String request) {
    switch (request) {
      case 'light': _berkiosThemeModeNotifier.value = ThemeMode.light; break;
      case 'dark': _berkiosThemeModeNotifier.value = ThemeMode.dark; break;
      case 'system': _berkiosThemeModeNotifier.value = ThemeMode.system; break;
      default: _berkiosThemeModeNotifier.value = getTheme() == 'dark' ? ThemeMode.light : ThemeMode.dark;
    }
    return getTheme();
  }

  @override void configureThemeToggle(String ref, String prop, String value) {
    throw BerkiosHostError('La configuration du bouton de thème par code n’est pas encore prise en charge par cette application générée.');
  }

  String _plain(String s) => s.trim().toLowerCase().replaceAll('é', 'e').replaceAll('è', 'e');

  @override void styleLetters(String ref, String positions, String prop, String value) {
    final w = _scriptWidget(ref);
    if (w == null) return;
    final text = (w['text'] ?? '').toString();
    final chars = text.runes.map(String.fromCharCode).toList();
    final all = _plain(positions) == 'tout';
    final parts = positions.split(':');
    final first = all ? 1 : int.tryParse(parts.first.trim()) ?? 0;
    final last = all ? chars.length : int.tryParse(parts.last.trim()) ?? 0;
    if (first < 1 || (!all && last < first)) throw BerkiosHostError('Positions attendues : 1, 2:5 ou tout.');
    final start = chars.take(first - 1).join().length;
    final end = chars.take(last).join().length;
    const names = {'taille': 'size', 'couleur': 'color', 'surlignage': 'bg', 'police': 'font', 'gras': 'bold', 'italique': 'italic', 'souligne': 'underline'};
    final key = _plain(prop);
    final name = names[key];
    if (name == null && key != 'effacer') throw BerkiosHostError('Propriété de style inconnue.');
    dynamic v = value;
    if (key == 'taille') v = double.tryParse(value) ?? (throw BerkiosHostError('La taille doit être un nombre.'));
    if ((key == 'couleur' || key == 'surlignage') && (value.length != 7 || value[0] != '#' || int.tryParse(value.substring(1), radix: 16) == null)) throw BerkiosHostError('Couleur attendue au format #rrggbb.');
    if (key == 'gras' || key == 'italique' || key == 'souligne') v = !['faux', 'non', '0'].contains(_plain(value));
    final rt = w['richText'] is Map ? Map<String, dynamic>.from(w['richText'] as Map) : <String, dynamic>{};
    final old = (rt['base'] ?? text).toString();
    var a = 0;
    while (a < old.length && a < text.length && old[a] == text[a]) { a++; }
    var b = 0;
    while (b < old.length - a && b < text.length - a && old[old.length - 1 - b] == text[text.length - 1 - b]) { b++; }
    final runs = <Map<String, dynamic>>[];
    void keep(Map r, int s, int e) { if (e > s) runs.add({...Map<String, dynamic>.from(r), 'start': s, 'end': e}); }
    for (final r in (rt['runs'] as List? ?? const [])) {
      final s = (r['start'] as num).toInt(), e = (r['end'] as num).toInt();
      final moved = <List<int>>[[s, e < a ? e : a]];
      final tail = old.length - b;
      moved.add([(s > tail ? s : tail) + text.length - old.length, e + text.length - old.length]);
      for (final m in moved) {
        if (key != 'effacer') { keep(r as Map, m[0], m[1]); continue; }
        keep(r as Map, m[0], m[1] < start ? m[1] : start);
        keep(r, m[0] > end ? m[0] : end, m[1]);
      }
    }
    if (name != null && end > start) runs.add({'start': start, 'end': end, name: v});
    setState(() => w['richText'] = {...rt, 'base': text, 'runs': runs});
  }

  @override void textImage(String ref, String prop, String value) {
    final w = _scriptWidget(ref);
    if (w == null) return;
    final rt = w['richText'] is Map ? Map<String, dynamic>.from(w['richText'] as Map) : <String, dynamic>{'base': (w['text'] ?? '').toString(), 'runs': []};
    final img = rt['image'] is Map ? Map<String, dynamic>.from(rt['image'] as Map) : null;
    final key = _plain(prop);
    if (key == 'source') {
      final direct = value.startsWith('data:image/') || value.startsWith('assets/');
      final src = direct ? value : (_scriptWidget(value)?['imageSrc'] ?? '').toString();
      if (!src.startsWith('data:image/') && !src.startsWith('assets/')) throw BerkiosHostError('Source attendue : assets/nom.png ou nom d’un composant Image.');
      rt['image'] = {'position': 'left', 'size': 32, 'gap': 8, ...?img, 'src': src};
    } else if (img == null) {
      throw BerkiosHostError('Aucune image : utilisez d’abord image-texte "Composant" source "Image".');
    } else if (key == 'retirer') {
      rt.remove('image');
    } else if (key == 'position') {
      const positions = {'gauche': 'left', 'droite': 'right', 'haut': 'top', 'bas': 'bottom', 'fond': 'behind'};
      final p = positions[_plain(value)];
      if (p == null) throw BerkiosHostError('Position : gauche, droite, haut, bas ou fond.');
      rt['image'] = {...img, 'position': p};
    } else if (key == 'taille' || key == 'espace') {
      final n = double.tryParse(value) ?? (throw BerkiosHostError('Nombre attendu.'));
      rt['image'] = {...img, key == 'taille' ? 'size' : 'gap': n.clamp(key == 'taille' ? 8 : 0, key == 'taille' ? 800 : 80)};
    } else {
      throw BerkiosHostError('Usage : source, position, taille, espace ou retirer.');
    }
    setState(() => w['richText'] = rt);
  }

  @override void gotoInterface(String target) {
    final found = _findInterfaceByRef(target);
    if (found == null) {
      notify('Interface introuvable : « ' + target.trim() + ' »', 'error');
      return;
    }
    if (found['id'].toString() == currentInterfaceId) return;
    _visitInterface(found['id'].toString());
  }

  @override void stopTimer() {
    final k = runningTimerKey;
    if (k != null) stoppedTimers.add(k);
  }

  @override void moveBy(String ref, double dx, double dy) {
    final w = _scriptWidget(ref);
    if (w == null) return;
    final o = _widgetOrigin(w);
    placeAt(w['id'].toString(), o.dx + dx, o.dy + dy);
  }

  @override void placeAt(String ref, double x, double y) {
    final w = _scriptWidget(ref);
    if (w == null) return;
    final iface = _scriptInterface;
    final canvas = Map<String, dynamic>.from((iface['canvas'] as Map?) ?? const {});
    final stageW = (canvas['width'] as num?)?.toDouble() ?? 1280.0;
    final stageH = (canvas['height'] as num?)?.toDouble() ?? 800.0;
    final ww = (w['width'] as num?)?.toDouble() ?? 120.0;
    final hh = (w['height'] as num?)?.toDouble() ?? 40.0;
    final nx = x.clamp(0.0, math.max(0.0, stageW - ww)).toDouble();
    final ny = y.clamp(0.0, math.max(0.0, stageH - hh)).toDouble();
    setState(() => positionOverrides[_key(iface['id'].toString(), w['id'].toString())] = Offset(nx.roundToDouble(), ny.roundToDouble()));
  }

  /// Requête HTTP complète des commandes « API REST » : retourne {status, headers, body} quel que soit le code de réponse (4xx et 5xx compris).
  @override Future<Map<String, dynamic>> httpRequest(String method, String url, String body, Map<String, String> headers) async {
    final uri = Uri.tryParse(url.trim());
    if (uri == null || !(uri.scheme == 'http' || uri.scheme == 'https') || uri.host.isEmpty) throw BerkiosHostError('Adresse invalide : ' + url);
    final client = HttpClient();
    try {
      client.connectionTimeout = const Duration(seconds: 10);
      final request = await client.openUrl(method, uri);
      headers.forEach((name, value) => request.headers.set(name, value));
      if (body.isNotEmpty) request.add(utf8.encode(body));
      final response = await request.close().timeout(const Duration(seconds: 30));
      final text = await response.transform(utf8.decoder).join();
      final received = <String, String>{};
      response.headers.forEach((name, values) => received[name.toLowerCase()] = values.join(', '));
      return <String, dynamic>{'status': response.statusCode, 'headers': received, 'body': text};
    } on BerkiosHostError {
      rethrow;
    } catch (e) {
      throw BerkiosHostError('Requête impossible : ' + e.toString());
    } finally {
      client.close(force: true);
    }
  }

  @override Future<String> httpGet(String url) async {
    final uri = Uri.tryParse(url.trim());
    if (uri == null || !(uri.scheme == 'http' || uri.scheme == 'https') || uri.host.isEmpty) throw BerkiosHostError('Adresse invalide : ' + url);
    final client = HttpClient();
    try {
      client.connectionTimeout = const Duration(seconds: 10);
      final request = await client.getUrl(uri);
      request.headers.set(HttpHeaders.acceptHeader, 'application/json, text/plain, */*');
      final response = await request.close().timeout(const Duration(seconds: 15));
      final text = await response.transform(utf8.decoder).join();
      if (response.statusCode < 200 || response.statusCode >= 300) throw BerkiosHostError('Le serveur a répondu ' + response.statusCode.toString());
      return text;
    } on BerkiosHostError {
      rethrow;
    } catch (e) {
      throw BerkiosHostError('Requête impossible : ' + e.toString());
    } finally {
      client.close();
    }
  }

  @override void audio(String action, String value) {
    throw BerkiosHostError("Le lecteur audio n’est pas encore pris en charge dans l’application générée.");
  }

  /// Commande « video » : la source est résolue ici (composant vidéo, sélecteur de fichier, champ, adresse), le lecteur natif joue.
  // Commande « pdf » : reçu, ticket, rapports ; impression et partage par package:printing.
  late final BerkiosPdfSession _pdfSession = BerkiosPdfSession(
    onPrint: (bytes, name) async { await Printing.layoutPdf(onLayout: (format) async => bytes, name: name); },
    onShare: (bytes, name) async { await Printing.sharePdf(bytes: bytes, filename: name); },
  );
  @override Future<String?> pdf(String action, List<String> args) => _pdfSession.exec(action, args);
  @override void video(String action, String value) {
    final hub = BerkiosVideoHub.instance;
    if (action == 'source') {
      final w = _scriptWidget(value);
      final isPlayer = w != null && w['type']?.toString() == 'video';
      var src = value.trim();
      var title = '';
      if (isPlayer) {
        hub.select(w['id']?.toString() ?? '');
        src = (w['videoSrc']?.toString() ?? '').trim();
        title = w['name']?.toString() ?? '';
        if (src.isEmpty) {
          if (hub.snapshot.source.isNotEmpty) return;
          throw BerkiosHostError("Ce lecteur n’a pas encore de vidéo : choisissez-en une dans ses propriétés.");
        }
      } else if (w != null) {
        src = getValue(value).trim();
        title = w['name']?.toString() ?? '';
      }
      if (src.isEmpty && w != null) throw BerkiosHostError("Choisissez d’abord un fichier vidéo.");
      if (!isPlayableVideoSource(src, fromWidget: w != null && !isPlayer)) {
        throw BerkiosHostError("Source vidéo refusée : utilisez une adresse http(s), un fichier choisi ou une vidéo intégrée au projet.");
      }
      hub.openSource(src, title).catchError((Object e) { notify('Lecture impossible : ' + e.toString(), 'error'); });
      return;
    }
    hub.run(action, value);
  }

  @override void storeValue(String key, String value) {
    scriptStore[key] = value;
    _saveScriptStore();
  }

  @override String? recallValue(String key) => scriptStore[key];

  @override void forgetValue(String key) {
    scriptStore.remove(key);
    _saveScriptStore();
  }

  @override void setEnabled(String ref, bool enabled) {
    final w = _scriptWidget(ref);
    if (w == null) throw BerkiosHostError('Composant introuvable : « ' + ref + ' »');
    final key = _key(_scriptInterface['id'].toString(), w['id'].toString());
    setState(() { if (enabled) { disabledKeys.remove(key); } else { disabledKeys.add(key); } });
  }

  @override void focusTarget(String ref) {
    final w = _scriptWidget(ref);
    if (w == null) throw BerkiosHostError('Composant introuvable : « ' + ref + ' »');
    final node = focusNodes[_key(_scriptInterface['id'].toString(), w['id'].toString())];
    if (node == null) throw BerkiosHostError('« ' + ref + ' » ne peut pas recevoir le focus.');
    node.requestFocus();
  }

  @override void setStyle(String ref, String prop, String value) {
    final w = _scriptWidget(ref);
    if (w == null) throw BerkiosHostError('Composant introuvable : « ' + ref + ' »');
    final key = _key(_scriptInterface['id'].toString(), w['id'].toString());
    setState(() { if (prop == 'color') { colorOverrides[key] = value; } else { backgroundOverrides[key] = value; } });
  }

  @override void animateTarget(String ref, String kind) {
    final w = _scriptWidget(ref);
    if (w == null) throw BerkiosHostError('Composant introuvable : « ' + ref + ' »');
    final key = _key(_scriptInterface['id'].toString(), w['id'].toString());
    setState(() { animationCounters[key] = (animationCounters[key] ?? 0) + 1; animationKinds[key] = kind; });
  }

  @override Future<void> copyToClipboard(String text) => Clipboard.setData(ClipboardData(text: text));

  @override Future<String?> authorizeExternalFolder() async {
    String? selected;
    try {
      selected = await FilePicker.platform.getDirectoryPath(dialogTitle: 'Autoriser un dossier pour BERKIOS');
    } catch (e) {
      throw BerkiosHostError('Sélecteur de dossier non disponible sur cette plateforme : $e');
    }
    if (selected == null || selected.trim().isEmpty) return null;
    final canonical = await Directory(selected).resolveSymbolicLinks();
    if (!await Directory(canonical).exists()) throw BerkiosHostError('Le dossier choisi n’existe plus.');
    _berkiosExternalRoots.add(canonical);
    notify('Dossier autorisé jusqu’à la fermeture de l’application : ' + canonical, 'info');
    return canonical;
  }

  Future<Directory> _berkiosWorkspaceRoot() async {
    final support = await getApplicationSupportDirectory();
    final root = Directory(p.join(support.path, 'berkios_workspace'));
    await root.create(recursive: true);
    return Directory(await root.resolveSymbolicLinks());
  }

  Future<String> _berkiosWorkspacePath(String relative, {bool createParents = false}) async {
    final workspace = await _berkiosWorkspaceRoot();
    final value = relative.trim();
    if (value.isEmpty) throw BerkiosHostError('Chemin vide refusé.');
    final absolute = p.isAbsolute(value);
    final roots = <String>[workspace.path, ..._berkiosExternalRoots];
    if (!absolute) {
      final parts = value.split(RegExp(r'[\\/]'));
      if (parts.any((part) => part.isEmpty || part == '.' || part == '..')) throw BerkiosHostError('Chemin refusé : les chemins relatifs ne peuvent pas contenir . ou ...');
    } else if (!_berkiosExternalRoots.any((root) => value == root || p.isWithin(root, value))) {
      throw BerkiosHostError('Chemin absolu refusé : autorisez d’abord le dossier parent avec autoriser-dossier-externe.');
    }
    final target = absolute ? value : p.join(workspace.path, value);
    final type = await FileSystemEntity.type(target, followLinks: false);
    if (type != FileSystemEntityType.notFound) {
      final resolved = type == FileSystemEntityType.link
          ? await Link(target).resolveSymbolicLinks()
          : type == FileSystemEntityType.directory
              ? await Directory(target).resolveSymbolicLinks()
              : await File(target).resolveSymbolicLinks();
      final authorized = roots.any((root) => resolved == root || p.isWithin(root, resolved));
      if (!authorized) throw BerkiosHostError('Chemin refusé : il sort du répertoire de travail ou d’un dossier autorisé.');
      return resolved;
    }
    if (!createParents) throw BerkiosHostError('Fichier ou dossier introuvable : ' + value);
    // Valider le parent existant le plus proche AVANT de créer quoi que ce soit :
    // évite qu'un lien symbolique intermédiaire fasse créer des dossiers hors racine.
    var ancestor = Directory(p.dirname(target));
    while (!await ancestor.exists()) {
      final next = Directory(p.dirname(ancestor.path));
      if (next.path == ancestor.path) throw BerkiosHostError('Aucun dossier parent existant pour ce chemin.');
      ancestor = next;
    }
    final realAncestor = await ancestor.resolveSymbolicLinks();
    final ancestorAuthorized = roots.any((root) => realAncestor == root || p.isWithin(root, realAncestor));
    if (!ancestorAuthorized) throw BerkiosHostError('Chemin refusé : le parent existant sort des emplacements autorisés.');
    final parent = Directory(p.dirname(target));
    await parent.create(recursive: true);
    final realParent = await parent.resolveSymbolicLinks();
    final authorized = roots.any((root) => realParent == root || p.isWithin(root, realParent));
    if (!authorized) throw BerkiosHostError('Chemin refusé : le dossier parent sort des emplacements autorisés.');
    return p.join(realParent, p.basename(target));
  }

  @override Future<String> workspaceReadFile(String relativePath) async {
    final target = await _berkiosWorkspacePath(relativePath);
    final file = File(target);
    if (!await file.exists()) throw BerkiosHostError('Fichier introuvable.');
    if (await file.length() > 10 * 1024 * 1024) throw BerkiosHostError('Le fichier dépasse la limite de 10 Mio.');
    return await file.readAsString();
  }

  @override Future<void> workspaceWriteFile(String relativePath, String content) async {
    if (utf8.encode(content).length > 10 * 1024 * 1024) throw BerkiosHostError('Le contenu dépasse la limite de 10 Mio.');
    final target = await _berkiosWorkspacePath(relativePath, createParents: true);
    await File(target).writeAsString(content, flush: true);
  }

  @override Future<String> workspaceListFolder(String relativePath) async {
    final root = await _berkiosWorkspaceRoot();
    final target = relativePath.trim().isEmpty || relativePath.trim() == '.'
        ? root.path : await _berkiosWorkspacePath(relativePath);
    final dir = Directory(target);
    if (!await dir.exists()) throw BerkiosHostError('Le chemin demandé n’est pas un dossier.');
    final items = <String>[];
    await for (final entity in dir.list(followLinks: false)) {
      if (entity is Link) continue;
      final name = p.basename(entity.path);
      items.add(entity is Directory ? '[Dossier] ' + name : name);
    }
    items.sort((a, b) => a.toLowerCase().compareTo(b.toLowerCase()));
    return items.join('\\n');
  }

  @override Future<void> workspaceCreateFolder(String relativePath) async {
    final target = await _berkiosWorkspacePath(relativePath, createParents: true);
    await Directory(target).create(recursive: true);
  }

  @override Future<void> workspaceDeleteFolder(String relativePath) async {
    final root = await _berkiosWorkspaceRoot();
    final target = await _berkiosWorkspacePath(relativePath);
    if (target == root.path || _berkiosExternalRoots.contains(target)) throw BerkiosHostError('Refus de supprimer la racine d’un emplacement autorisé.');
    final dir = Directory(target);
    if (!await dir.exists()) throw BerkiosHostError('Le chemin demandé n’est pas un dossier.');
    await dir.delete(recursive: true);
  }

  bool _sqlInTransaction = false;
  /// « transaction … fin-transaction » : BEGIN / COMMIT / ROLLBACK sur l'unique connexion de l'application (les enregistrements des modèles y participent aussi).
  @override Future<void> sqlTransaction(Future<void> Function() body) async {
    if (_sqlInTransaction) throw BerkiosHostError('Une transaction SQL est déjà ouverte.');
    final db = await _db;
    await db.execute('BEGIN IMMEDIATE');
    _sqlInTransaction = true;
    try {
      await body();
    } catch (_) {
      _sqlInTransaction = false;
      try { await db.execute('ROLLBACK'); } catch (_) {}
      rethrow;
    }
    _sqlInTransaction = false;
    try {
      await db.execute('COMMIT');
    } catch (error) {
      try { await db.execute('ROLLBACK'); } catch (_) {}
      throw BerkiosHostError('La validation de la transaction SQL a échoué : tout a été annulé (' + error.toString() + ').');
    }
  }

  @override Future<Map<String, dynamic>> sqlCommand(String command, List<dynamic> args) async {
    final runtime = await _dataCommandRuntime;
    if (command == 'sql-executer') {
      if (args.isEmpty || args[0] is! String) throw BerkiosHostError('Instruction SQL requise.');
      final statement = args[0] as String;
      final params = args.length > 1 && args[1] is List ? List<Object?>.from(args[1] as List) : <Object?>[];
      final db = await _db;
      Future<Map<String, dynamic>> write(DatabaseExecutor executor) async {
        final changes = await executor.rawUpdate(statement, params);
        final meta = await executor.rawQuery('SELECT last_insert_rowid() AS id');
        final id = meta.isEmpty ? null : meta.first['id'];
        return <String, dynamic>{'changes': changes, if (changes > 0 && id != null) 'lastInsertRowid': id};
      }
      // Dans un bloc « transaction », BEGIN est déjà ouvert sur cette connexion : on n'en ouvre pas une seconde.
      if (_sqlInTransaction) return await write(db);
      return await db.transaction((txn) => write(txn));
    }
    final result = await runtime.execute(command, args);
    if (result is Map) return result.map((k, v) => MapEntry(k.toString(), v));
    return <String, dynamic>{'result': result};
  }

  @override Future<Map<String, dynamic>> runPython(String code) async {
    if (!(Platform.isWindows || Platform.isLinux || Platform.isMacOS)) {
      throw BerkiosHostError('Le runtime Python desktop persistant est disponible sur Windows, Linux et macOS. Android et Web utilisent leurs adaptateurs dédiés.');
    }
    if (code.length > 100000) throw BerkiosHostError('Le bloc Python dépasse 100 Ko.');
    final executableDirectory = File(Platform.resolvedExecutable).parent.path;
    final executableName = Platform.isWindows ? 'berkios-python-runtime.exe' : 'berkios-python-runtime';
    final runtime = File(p.join(executableDirectory, 'python-runtime', 'berkios-python-runtime', executableName));
    if (!await runtime.exists()) throw BerkiosHostError('Runtime Python BERKIOS absent. Recompilez le projet avec ses bibliothèques Python.');
    final workspace = await _berkiosWorkspaceRoot();
    return _runBerkiosPythonPersistent(runtime.path, workspace.path, code);
  }

  @override Future<void> saveFile(String filename, String content) async {
    String? dir;
    if (Platform.isWindows) {
      final profile = Platform.environment['USERPROFILE'];
      if (profile != null) dir = p.join(profile, 'Downloads');
    } else {
      final home = Platform.environment['HOME'];
      if (home != null) dir = p.join(home, 'Downloads');
    }
    if (dir == null) throw BerkiosHostError('Dossier de téléchargement introuvable.');
    await Directory(dir).create(recursive: true);
    final dot = filename.lastIndexOf('.');
    final stem = dot > 0 ? filename.substring(0, dot) : filename;
    final ext = dot > 0 ? filename.substring(dot) : '';
    var target = p.join(dir, filename);
    var n = 1;
    while (await File(target).exists()) {
      target = p.join(dir, stem + ' (' + n.toString() + ')' + ext);
      n++;
    }
    await File(target).writeAsString(String.fromCharCode(0xFEFF) + content);
    notify('Fichier enregistré : ' + target, 'info');
  }

  @override void printPage() {
    throw BerkiosHostError("L’impression n’est pas encore prise en charge dans l’application générée.");
  }

  @override void beep(double frequency, int ms) {
    SystemSound.play(SystemSoundType.alert);
  }

  @override Future<bool> confirmDialog(String question) async {
    final answer = await showDialog<bool>(context: context, builder: (dialogContext) => AlertDialog(
      content: Text(question),
      actions: [TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Non')), FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Oui'))],
    ));
    return answer == true;
  }

  @override Future<MessageDialogResult> messageDialog(MessageDialogOptions options) async {
    // Fenêtre des commandes message.modal / confirmer / demander / erreur … : icône et couleur selon le type.
    const icons = <String, IconData>{'info': Icons.info_outline, 'success': Icons.check_circle_outline, 'warning': Icons.warning_amber_rounded, 'error': Icons.error_outline, 'confirm': Icons.help_outline, 'ask': Icons.edit_outlined};
    const colors = <String, Color>{'info': Color(0xFF2563EB), 'success': Color(0xFF067647), 'warning': Color(0xFFDC6803), 'error': Color(0xFFD92D20), 'confirm': Color(0xFF7A5AF8), 'ask': Color(0xFF0E9384)};
    final accent = colors[options.kind] ?? const Color(0xFF2563EB);
    final controller = TextEditingController(text: options.defaultValue);
    final answer = await showDialog<bool>(context: context, barrierDismissible: options.cancelLabel == null, builder: (dialogContext) => AlertDialog(
      title: Row(children: [Icon(icons[options.kind] ?? Icons.info_outline, color: accent), const SizedBox(width: 10), Expanded(child: Text(options.title))]),
      content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(options.message),
        if (options.kind == 'ask') Padding(padding: const EdgeInsets.only(top: 12), child: TextField(controller: controller, autofocus: true, onSubmitted: (_) => Navigator.pop(dialogContext, true))),
      ]),
      actions: [
        if (options.cancelLabel != null) TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: Text(options.cancelLabel!)),
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: options.danger ? const Color(0xFFD92D20) : accent),
          onPressed: () => Navigator.pop(dialogContext, true),
          child: Text(options.okLabel),
        ),
      ],
    ));
    final text = controller.text;
    controller.dispose();
    return MessageDialogResult(answer == true, text);
  }

  @override Future<String?> askDialog(String question, String defaultValue) async {
    final controller = TextEditingController(text: defaultValue);
    final answer = await showDialog<String>(context: context, builder: (dialogContext) => AlertDialog(
      title: Text(question),
      content: TextField(controller: controller, autofocus: true, onSubmitted: (v) => Navigator.pop(dialogContext, v)),
      actions: [TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Annuler')), FilledButton(onPressed: () => Navigator.pop(dialogContext, controller.text), child: const Text('OK'))],
    ));
    controller.dispose();
    return answer;
  }

  @override void log(String message) { debugPrint('[BERKIOS CODE] ' + message); }

  @override void canvasOp(String ref, Map<String, dynamic> op) {
    final w = _scriptWidget(ref);
    if (w == null || w['type']?.toString() != 'gamecanvas') throw BerkiosHostError('« ' + ref + ' » n\\'est pas un canevas de jeu (ajoutez le composant « Canevas de jeu »).');
    final id = w['id']?.toString() ?? ref;
    final kind = op['op'];
    if (kind == 'clear') {
      gameCanvasPending[id] = <Map<String, dynamic>>[op];
      return;
    }
    final pending = gameCanvasPending.putIfAbsent(id, () => <Map<String, dynamic>>[]);
    if (kind == 'present') {
      gameCanvasFront[id] = List<Map<String, dynamic>>.of(pending);
      gameCanvasTicks.putIfAbsent(id, () => ValueNotifier<int>(0)).value++;
      return;
    }
    if (pending.length >= 20000) throw BerkiosHostError('Trop d\\'opérations de dessin : commencez chaque image par canevas-effacer.');
    pending.add(op);
  }

  @override Widget build(BuildContext context) {
    final current = _interface(currentInterfaceId);
    if (scriptShownInterface != currentInterfaceId) {
      scriptShownInterface = currentInterfaceId;
      WidgetsBinding.instance.addPostFrameCallback((_) => _onInterfaceShown());
    }
    return Scaffold(
      body: SafeArea(child: Stack(children: [
        Positioned.fill(child: _canvas(context, current)),
        if (currentInterfaceId != homeInterfaceId && currentInterfaceId != mainInterfaceId) Positioned(left: 4, top: 4, child: IconButton.filledTonal(tooltip: 'Retour', icon: const Icon(Icons.arrow_back), onPressed: _goHome)),
      ])),
    );
  }

  Rect _anchoredRect(Map<String, dynamic> w, double designW, double designH, double viewW, double viewH) {
    final hasAnchors = w['anchors'] is Map;
    final a = hasAnchors ? Map<String, dynamic>.from(w['anchors'] as Map) : const <String, dynamic>{};
    final left = hasAnchors ? a['left'] == true : true;
    final right = hasAnchors ? a['right'] == true : false;
    final top = hasAnchors ? a['top'] == true : true;
    final bottom = hasAnchors ? a['bottom'] == true : false;
    final movedTo = positionOverrides[_key(currentInterfaceId, w['id'].toString())];
    var x = movedTo?.dx ?? ((w['x'] as num?)?.toDouble() ?? 0.0);
    var y = movedTo?.dy ?? ((w['y'] as num?)?.toDouble() ?? 0.0);
    var ww = (w['width'] as num?)?.toDouble() ?? 120.0;
    var hh = (w['height'] as num?)?.toDouble() ?? 40.0;
    final dx = viewW - designW;
    final dy = viewH - designH;
    if (left && right) { ww = ww + dx < 16.0 ? 16.0 : ww + dx; } else if (right) { x = x + dx; } else if (!left) { x = x + dx / 2; }
    if (top && bottom) { hh = hh + dy < 16.0 ? 16.0 : hh + dy; } else if (bottom) { y = y + dy; } else if (!top) { y = y + dy / 2; }
    if (x < 0) x = 0;
    if (y < 0) y = 0;
    return Rect.fromLTWH(x, y, ww, hh);
  }

  Map<String, dynamic>? _runtimeContentInterface(Map<String, dynamic> iface) {
    if (iface['id']?.toString() != homeInterfaceId || iface['contentHostWidgetId'] == null) return null;
    final targetId = runtimeContentInterfaceId ?? iface['contentDefaultInterfaceId']?.toString();
    if (targetId == null || targetId == iface['id']?.toString()) return null;
    for (final item in interfaces) { if (item['id']?.toString() == targetId) return item; }
    return null;
  }

  Widget? _contentOutlet(BuildContext context, Map<String, dynamic> iface, [Rect? adapted]) {
    final hostId = iface['contentHostWidgetId']?.toString();
    if (hostId == null || iface['id']?.toString() != homeInterfaceId) return null;
    Map<String, dynamic>? host;
    for (final raw in (iface['widgets'] as List? ?? const [])) { if (raw is Map && raw['id']?.toString() == hostId) { host = Map<String, dynamic>.from(raw); break; } }
    final child = _runtimeContentInterface(iface);
    if (host == null || child == null || host['visible'] == false) return null;
    var x = (host['x'] as num?)?.toDouble() ?? 0.0;
    var y = (host['y'] as num?)?.toDouble() ?? 0.0;
    var width = (host['width'] as num?)?.toDouble() ?? 100.0;
    var height = (host['height'] as num?)?.toDouble() ?? 100.0;
    if (sidebarCollapsed && iface['sidebarWidgetId'] != null) {
      final canvas = Map<String, dynamic>.from((iface['canvas'] as Map?) ?? const {});
      x = 0; y = 56; width = (canvas['width'] as num?)?.toDouble() ?? width; height = (((canvas['height'] as num?)?.toDouble() ?? height) - 56).clamp(100, 4000).toDouble();
    }
    if (adapted != null) { x = adapted.left; y = adapted.top; width = adapted.width; height = adapted.height; }
    final scroll = host['panelScroll']?.toString() ?? '';
    Widget zone = _canvas(context, child);
    if (scroll.isNotEmpty) {
      final size = Map<String, dynamic>.from((child['canvas'] as Map?) ?? const {});
      var contentW = (size['width'] as num?)?.toDouble() ?? width;
      var contentH = (size['height'] as num?)?.toDouble() ?? height;
      for (final raw in (child['widgets'] as List? ?? const [])) {
        if (raw is! Map) continue;
        contentW = math.max(contentW, ((raw['x'] as num?)?.toDouble() ?? 0.0) + ((raw['width'] as num?)?.toDouble() ?? 0.0));
        contentH = math.max(contentH, ((raw['y'] as num?)?.toDouble() ?? 0.0) + ((raw['height'] as num?)?.toDouble() ?? 0.0));
      }
      zone = _scrollArea('zone:' + hostId, scroll, SizedBox(width: scroll == 'vertical' ? width : math.max(width, contentW), height: scroll == 'horizontal' ? height : math.max(height, contentH), child: zone));
    }
    return Positioned(left: x, top: y, width: width, height: height, child: ClipRect(child: zone));
  }

  Widget _canvas(BuildContext context, Map<String, dynamic> iface) {
    final body = _canvasBody(context, iface);
    final all = iface['widgets'] as List? ?? const [];
    final footerId = iface['footerWidgetId']?.toString() ?? '';
    Map<String, dynamic>? footer;
    for (final raw in all) { if (raw is Map && raw['id']?.toString() == footerId) { footer = Map<String, dynamic>.from(raw); break; } }
    if (footer == null || !_widgetIsVisible(iface, footer)) return body;
    double read(Map<String, dynamic> item, String name) => (item[name] as num?)?.toDouble() ?? 0.0;
    final base = footer;
    final height = read(base, 'height');
    final bar = Stack(children: [
      Positioned.fill(child: _buildWidget(context, iface, base)),
      for (final raw in all)
        if (raw is Map && raw['id']?.toString() != footerId && _inFooter(base, Map<String, dynamic>.from(raw)) && _widgetIsVisible(iface, Map<String, dynamic>.from(raw)))
          Positioned(left: read(Map<String, dynamic>.from(raw), 'x') - read(base, 'x'), top: read(Map<String, dynamic>.from(raw), 'y') - read(base, 'y'), width: read(Map<String, dynamic>.from(raw), 'width'), height: read(Map<String, dynamic>.from(raw), 'height'), child: _buildWidget(context, iface, Map<String, dynamic>.from(raw))),
    ]);
    if ((iface['windowSettings'] as Map?)?['scrollable'] == true) {
      return Column(children: [Expanded(child: body), SizedBox(height: height, width: double.infinity, child: bar)]);
    }
    return Stack(children: [Positioned.fill(child: body), Positioned(left: 0, right: 0, bottom: 0, height: height, child: bar)]);
  }

  bool _inFooter(Map<String, dynamic> footer, Map<String, dynamic> w) {
    if (w['id']?.toString() == footer['id']?.toString() || w['hostId']?.toString() == footer['id']?.toString()) return true;
    if ((w['hostId']?.toString() ?? '').isNotEmpty) return false;
    double read(Map<String, dynamic> item, String name) => (item[name] as num?)?.toDouble() ?? 0.0;
    return read(w, 'x') >= read(footer, 'x') && read(w, 'x') < read(footer, 'x') + read(footer, 'width') && read(w, 'y') >= read(footer, 'y') && read(w, 'y') < read(footer, 'y') + read(footer, 'height');
  }

  Widget _canvasBody(BuildContext context, Map<String, dynamic> iface) {
    final canvas = Map<String, dynamic>.from((iface['canvas'] as Map?) ?? const {});
    final width = (canvas['width'] as num?)?.toDouble() ?? 1280.0;
    final height = (canvas['height'] as num?)?.toDouble() ?? 800.0;
    final widgets = (iface['widgets'] as List? ?? const []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    final layout = Map<String, dynamic>.from((iface['layout'] as Map?) ?? (project['layout'] as Map?) ?? const {'mode': 'absolute'});
    final mode = layout['mode']?.toString() ?? 'absolute';
    final windowSettings = Map<String, dynamic>.from((iface['windowSettings'] as Map?) ?? const {});
    final minW = (windowSettings['minWidth'] as num?)?.toDouble() ?? 0.0;
    final minH = (windowSettings['minHeight'] as num?)?.toDouble() ?? 0.0;
    final ifaceId = iface['id']?.toString() ?? '';
    final scrollable = _isScrollable(iface);
    final scrollDir = _scrollDirection(iface);
    final breakpoints = Map<String, dynamic>.from((layout['breakpoints'] as Map?) ?? const {});
    final mobileBreak = (breakpoints['mobile'] as num?)?.toDouble() ?? 600.0;
    final tabletBreak = (breakpoints['tablet'] as num?)?.toDouble() ?? 900.0;
    Map<String, dynamic>? shellSidebar;
    if (iface['id']?.toString() == homeInterfaceId && sidebarCollapsed) {
      for (final candidate in widgets) { if (candidate['id']?.toString() == iface['sidebarWidgetId']?.toString()) { shellSidebar = candidate; break; } }
    }
    final visibleWidgets = <Map<String, dynamic>>[];
    for (final raw in widgets) {
      final w = Map<String, dynamic>.from(raw);
      if (!_widgetIsVisible(iface, w)) continue;
      if (_hostedHidden(iface, widgets, w)) continue;
      if (_isTooltipWidget(w) && (w['tooltipTargetId']?.toString() ?? '').isNotEmpty) continue;
      final id = w['id']?.toString() ?? '';
      final action = Map<String, dynamic>.from((w['buttonAction'] as Map?) ?? const {});
      if (sidebarCollapsed && iface['id']?.toString() == homeInterfaceId && shellSidebar != null) {
        if (id == iface['sidebarWidgetId']?.toString()) continue;
        final sx = (shellSidebar['x'] as num?)?.toDouble() ?? 0.0; final sy = (shellSidebar['y'] as num?)?.toDouble() ?? 0.0;
        final sw = (shellSidebar['width'] as num?)?.toDouble() ?? 0.0; final sh = (shellSidebar['height'] as num?)?.toDouble() ?? height;
        final wx = (w['x'] as num?)?.toDouble() ?? 0.0; final wy = (w['y'] as num?)?.toDouble() ?? 0.0;
        final scriptSource = ((w['script'] as Map?)?['source']?.toString() ?? '');
        final isToggle = action['type'] == 'toggle-sidebar' || RegExp(r'(basculer-barre-lat[eé]rale|toggle-sidebar)', caseSensitive: false).hasMatch(scriptSource);
        if (!isToggle && wx >= sx && wy >= sy && wx < sx + sw && wy < sy + sh) continue;
        if (isToggle) { w['x'] = 12; w['y'] = 10; w['width'] = 44; w['height'] = 40; }
        if (id == iface['contentHostWidgetId']?.toString()) { w['x'] = 0; w['y'] = 56; w['width'] = width; w['height'] = (height - 56).clamp(100, 4000); }
      }
      visibleWidgets.add(w);
    }
    final layered = [for (final layer in [0, 1, 2]) ...visibleWidgets.where((w) => _layerOf(widgets, w) == layer)];
    final footerItems = widgets.where((w) => w['id']?.toString() == iface['footerWidgetId']?.toString()).toList();
    visibleWidgets..clear()..addAll(layered.where((w) => !_inScrollPanel(widgets, w) && (footerItems.isEmpty || !_inFooter(footerItems.first, w))));
    final gap = (layout['gap'] as num?)?.toDouble() ?? 12.0;
    final background = _color(canvas['background'], fallback: Colors.white);
    final bgImage = _canvasImage(canvas);
    return LayoutBuilder(builder: (context, box) {
      final availW = box.maxWidth.isFinite ? box.maxWidth : width;
      final availH = box.maxHeight.isFinite ? box.maxHeight : height;
      final viewW = availW < minW ? minW : availW;
      final viewH = availH < minH ? minH : availH;
      Widget content;
      if (mode == 'flex') {
        final wantsRow = layout['direction']?.toString() == 'row';
        final row = wantsRow && viewW >= mobileBreak;
        final align = layout['align']?.toString() ?? 'stretch';
        final justify = layout['justify']?.toString() ?? 'start';
        final main = switch (justify) { 'center' => MainAxisAlignment.center, 'end' => MainAxisAlignment.end, 'between' => MainAxisAlignment.spaceBetween, 'around' => MainAxisAlignment.spaceAround, _ => MainAxisAlignment.start };
        final cross = switch (align) { 'center' => CrossAxisAlignment.center, 'end' => CrossAxisAlignment.end, 'start' => CrossAxisAlignment.start, _ => CrossAxisAlignment.stretch };
        final anyGrow = visibleWidgets.any((w) => (((w['layout'] as Map?)?['grow'] as num?) ?? 0) > 0);
        final children = visibleWidgets.map<Widget>((w) {
          final wl = Map<String, dynamic>.from((w['layout'] as Map?) ?? const {});
          final grow = (wl['grow'] as num?)?.toInt() ?? 0;
          final h = (w['height'] as num?)?.toDouble() ?? 40.0;
          final fw = (w['width'] as num?)?.toDouble() ?? 120.0;
          final built = _buildWidget(context, iface, w);
          if (row) {
            if (grow > 0) return Expanded(flex: grow, child: SizedBox(height: h, child: built));
            return SizedBox(width: fw, height: h, child: built);
          }
          if (align == 'stretch') return SizedBox(height: h, child: built);
          return SizedBox(width: fw, height: h, child: built);
        }).toList();
        Widget body;
        if (row && anyGrow) {
          body = Row(crossAxisAlignment: cross == CrossAxisAlignment.stretch ? CrossAxisAlignment.start : cross, mainAxisAlignment: main, children: _withGaps(children, gap, true));
        } else if (row) {
          body = Wrap(spacing: gap, runSpacing: gap, children: children);
        } else {
          body = Column(crossAxisAlignment: cross, children: _withGaps(children, gap, false));
        }
        content = SingleChildScrollView(controller: _ifaceScroll(ifaceId, false), child: body);
      } else if (mode == 'grid') {
        final baseColumns = ((layout['columns'] as num?)?.toInt() ?? 2).clamp(1, 24).toInt();
        final columns = viewW < mobileBreak ? 1 : (viewW < tabletBreak ? (baseColumns < 2 ? baseColumns : 2) : baseColumns);
        var rowHeight = 40.0;
        for (final w in visibleWidgets) {
          final h = (w['height'] as num?)?.toDouble() ?? 40.0;
          if (h > rowHeight) rowHeight = h;
        }
        content = GridView(
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: columns, crossAxisSpacing: gap, mainAxisSpacing: gap, mainAxisExtent: rowHeight),
          controller: _ifaceScroll(ifaceId, false),
          children: visibleWidgets.map<Widget>((w) => _buildWidget(context, iface, w)).toList());
      } else {
        final anchored = widgets.any((w) => w['anchors'] is Map);
        if (berkiosNeedsAdaptation(width, availW)) {
          // Mobile / tablette : les composants sont réorganisés et la page défile.
          final footerHeight = footerItems.isEmpty ? 0.0 : (footerItems.first['height'] as num?)?.toDouble() ?? 0.0;
          final sideways = widgets.where((p) => p is Map && p['panelScroll']?.toString() == 'horizontal').toList();
          final flat = <Map<String, dynamic>>[
            for (final w in layered)
              if ((footerItems.isEmpty || !_inFooter(footerItems.first, w)) && !sideways.any((p) => _isPanelMember(widgets, Map<String, dynamic>.from(p as Map), w)))
                (w['panelScroll']?.toString() == 'horizontal' ? w : (Map<String, dynamic>.from(w)..remove('panelScroll'))),
          ];
          final plan = berkiosAdaptLayout(flat, width, availW, availH);
          final outlet = _contentOutlet(context, iface, plan.rects[iface['contentHostWidgetId']?.toString()]);
          content = SingleChildScrollView(controller: _ifaceScroll(ifaceId, false), child: SizedBox(width: availW, height: plan.height + footerHeight, child: DecoratedBox(decoration: BoxDecoration(image: bgImage), child: Stack(children: [
            for (final w in flat)
              Positioned.fromRect(rect: plan.rects[w['id'].toString()]!, child: _buildWidget(context, iface, w)),
            if (outlet != null) outlet,
          ]))));
        } else if (scrollable) {
          // Défilement actif : taille naturelle (ajustée seulement en largeur ou en hauteur) ; le contenu qui dépasse défile.
          var contentW = width, contentH = height;
          final wantW = (windowSettings['scrollContentWidth'] as num?)?.toDouble() ?? 0.0;
          final wantH = (windowSettings['scrollContentHeight'] as num?)?.toDouble() ?? 0.0;
          if (wantW > contentW) contentW = wantW;
          if (wantH > contentH) contentH = wantH;
          for (final w in visibleWidgets) {
            final right = ((w['x'] as num?)?.toDouble() ?? 0.0) + ((w['width'] as num?)?.toDouble() ?? 0.0);
            final bottom = ((w['y'] as num?)?.toDouble() ?? 0.0) + ((w['height'] as num?)?.toDouble() ?? 0.0);
            if (right > contentW) contentW = right;
            if (bottom > contentH) contentH = bottom;
          }
          if (scrollDir == 'vertical') contentW = width;
          if (scrollDir == 'horizontal') contentH = height;
          var scale = 1.0;
          if (scrollDir == 'vertical') { scale = (availW / width).clamp(0.1, 2.5).toDouble(); }
          else if (scrollDir == 'horizontal') { scale = (availH / height).clamp(0.1, 2.5).toDouble(); }
          scrollScales[ifaceId] = scale;
          final inner = SizedBox(width: contentW, height: contentH, child: DecoratedBox(decoration: BoxDecoration(image: bgImage), child: Stack(clipBehavior: Clip.none, children: [
            for (final w in visibleWidgets)
              Positioned.fromRect(rect: _anchoredRect(w, width, height, width, height), child: _buildWidget(context, iface, w)),
            if (_contentOutlet(context, iface) != null) _contentOutlet(context, iface)!,
          ])));
          final stage = SizedBox(width: contentW * scale, height: contentH * scale, child: FittedBox(fit: BoxFit.fill, alignment: Alignment.topLeft, child: inner));
          final vc = _ifaceScroll(ifaceId, false);
          final hc = _ifaceScroll(ifaceId, true);
          if (scrollDir == 'horizontal') {
            content = Scrollbar(controller: hc, child: SingleChildScrollView(controller: hc, scrollDirection: Axis.horizontal, child: stage));
          } else if (scrollDir == 'both') {
            content = SingleChildScrollView(controller: vc, child: SingleChildScrollView(controller: hc, scrollDirection: Axis.horizontal, child: stage));
          } else {
            content = Scrollbar(controller: vc, child: SingleChildScrollView(controller: vc, child: stage));
          }
        } else if (!anchored) {
          // Sans ancrages : toute l'application est mise à l'échelle avec la fenêtre (elle grandit et rétrécit avec elle).
          content = Center(child: FittedBox(fit: BoxFit.contain, child: SizedBox(width: width, height: height, child: DecoratedBox(decoration: BoxDecoration(image: bgImage), child: Stack(clipBehavior: Clip.none, children: [
            for (final w in visibleWidgets)
              Positioned.fromRect(rect: _anchoredRect(w, width, height, width, height), child: _buildWidget(context, iface, w)),
            if (_contentOutlet(context, iface) != null) _contentOutlet(context, iface)!,
          ])))));
        } else {
          Widget stage = SizedBox(width: viewW, height: viewH, child: DecoratedBox(decoration: BoxDecoration(image: bgImage), child: Stack(clipBehavior: Clip.none, children: [
            for (final w in visibleWidgets)
              Positioned.fromRect(rect: _anchoredRect(w, width, height, viewW, viewH), child: _buildWidget(context, iface, w)),
            if (_contentOutlet(context, iface) != null) _contentOutlet(context, iface)!,
          ])));
          if (viewW > availW + 0.5 || viewH > availH + 0.5) {
            stage = SingleChildScrollView(scrollDirection: Axis.vertical, child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: stage));
          }
          content = stage;
        }
      }
      return DecoratedBox(decoration: BoxDecoration(color: background, image: mode == 'absolute' ? null : bgImage), child: Padding(padding: mode == 'absolute' ? EdgeInsets.zero : EdgeInsets.all(gap), child: content));
    });
  }

  List<Widget> _withGaps(List<Widget> children, double gap, bool horizontal) {
    final result = <Widget>[];
    for (var i = 0; i < children.length; i++) {
      if (i > 0) result.add(horizontal ? SizedBox(width: gap) : SizedBox(height: gap));
      result.add(children[i]);
    }
    return result;
  }

  Future<void> _refreshTable(Map<String, dynamic> iface, Map<String, dynamic> table, String modelId) async {
    final rows = await _readRecords(modelId);
    if (!mounted) return;
    setState(() => textOverrides[_key(iface['id'].toString(), table['id'].toString())] = jsonEncode(rows));
  }
  Future<void> _refreshModelTables(String modelId) async {
    for (final iface in interfaces) {
      for (final raw in (iface['widgets'] as List? ?? const [])) {
        if (raw is! Map) continue;
        final table = Map<String, dynamic>.from(raw);
        if (table['type'] != 'table') continue;
        final binding = Map<String, dynamic>.from((table['binding'] as Map?) ?? const {});
        if (binding['modelId']?.toString() == modelId) await _refreshTable(iface, table, modelId);
      }
    }
  }
  Future<void> _refreshAllTables() async {
    final modelIds = <String>{};
    for (final iface in interfaces) {
      for (final raw in (iface['widgets'] as List? ?? const [])) {
        if (raw is! Map) continue;
        final table = Map<String, dynamic>.from(raw);
        if (table['type'] != 'table') continue;
        final modelId = ((table['binding'] as Map?)?['modelId'])?.toString() ?? '';
        if (modelId.isNotEmpty && _usesSqlite(modelId)) modelIds.add(modelId);
      }
    }
    for (final modelId in modelIds) await _refreshModelTables(modelId);
  }
  Future<void> _editTableRecord(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> table, String modelId, Map<String, dynamic> record) async {
    final recordId = record['id']?.toString() ?? '';
    if (recordId.isEmpty) return;
    final fields = record.keys.where((field) => field != 'id').toList();
    final editors = <String, TextEditingController>{for (final field in fields) field: TextEditingController(text: record[field]?.toString() ?? '')};
    final save = await showDialog<bool>(context: context, builder: (dialogContext) => AlertDialog(
      title: const Text('Modifier l’enregistrement'),
      content: SizedBox(width: (MediaQuery.of(dialogContext).size.width - 112).clamp(240.0, 440.0).toDouble(), child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [for (final field in fields) Padding(padding: const EdgeInsets.only(bottom: 10), child: TextField(controller: editors[field], decoration: InputDecoration(labelText: field, border: const OutlineInputBorder())))]))),
      actions: [TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Annuler')), FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Enregistrer'))],
    ));
    if (save == true) {
      final values = <String, dynamic>{};
      for (final field in fields) { final original = record[field]; final value = editors[field]!.text; values[field] = original is num ? num.tryParse(value) ?? original : original is bool ? value.toLowerCase() == 'true' : value; }
      try { await _updateRecord(modelId, recordId, values); await _refreshModelTables(modelId); }
      catch (e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Modification impossible : $e'))); }
    }
    for (final editor in editors.values) { editor.dispose(); }
  }
  Future<void> _deleteTableRecord(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> table, String modelId, Map<String, dynamic> record) async {
    final recordId = record['id']?.toString() ?? '';
    if (recordId.isEmpty) return;
    final confirm = await showDialog<bool>(context: context, builder: (dialogContext) => AlertDialog(
      title: const Text('Supprimer cet enregistrement ?'),
      content: const Text('Cette action est définitive.'),
      actions: [TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Annuler')), FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Supprimer'))],
    ));
    if (confirm == true) { try { await _deleteRecord(modelId, recordId); await _refreshModelTables(modelId); } catch (e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Suppression impossible : $e'))); } }
  }
  /// Dernier texte de cellule vu par chaque champ de saisie lié : permet de ne recopier la cellule dans le champ que si elle a
  /// changé ailleurs (macro, autre composant), jamais pendant la frappe (sinon « 1. » deviendrait « 1 »).
  final Map<String, String> excelInputEcho = {};
  bool _isExcelBound(Map<String, dynamic> w) {
    final cell = w['excelCell'];
    return excelHost != null && cell is Map && (cell['address']?.toString() ?? '').isNotEmpty;
  }
  void _syncExcelInput(String key, Map<String, dynamic> w) {
    final now = _excelCellText(w) ?? '';
    if (excelInputEcho[key] == now) return;
    excelInputEcho[key] = now;
    final controller = _controller(key);
    if (controller.text != now) controller.value = TextEditingValue(text: now, selection: TextSelection.collapsed(offset: now.length));
  }
  /// Saisie -> cellule liée (VBA : Range(...).Value = TextBox.Value). Les formules dépendantes sont recalculées et affichées.
  void _writeExcelInput(String key, Map<String, dynamic> w, String value) {
    final host = excelHost; final cell = w['excelCell'];
    if (host == null || cell is! Map) return;
    try {
      host.writeCell(cell['sheet']?.toString() ?? '', cell['address']?.toString() ?? '', value);
      excelInputEcho[key] = _excelCellText(w) ?? '';
    } on ExcelHostError catch (e) { notify(e.message, 'error'); }
  }
  /// Texte d'une cellule du classeur embarqué liée au composant (excelCell), ou null.
  String? _excelCellText(Map<String, dynamic> w) {
    final host = excelHost; final cell = w['excelCell'];
    if (host == null || cell is! Map) return null;
    return host.cellText(cell['sheet']?.toString() ?? '', cell['address']?.toString() ?? '');
  }

  // ── Composant « Tableau de données » (DataTable) : état et affichage natifs ; la logique est dans berkios_datatable.dart ──
  BerkiosDataTable _dataTableFor(Map<String, dynamic> iface, Map<String, dynamic> w) {
    final key = _key(iface['id'].toString(), w['id'].toString());
    final existing = dataTables[key];
    if (existing != null) return existing;
    final t = BerkiosDataTable();
    final o = t.options;
    final selection = w['dtSelection']?.toString();
    if (selection == 'single' || selection == 'multiple') o.selection = selection!;
    final density = w['dtDensity']?.toString();
    if (density == 'compact' || density == 'comfortable') o.density = density!;
    o.striped = w['dtStriped'] != false;
    o.searchable = w['dtSearchable'] != false;
    final pageSize = w['dtPageSize'];
    if (pageSize is num && pageSize >= 0 && pageSize <= 1000) o.pageSize = pageSize.toInt();
    o.stickyHeader = w['dtStickyHeader'] != false;
    o.rowNumbers = w['dtRowNumbers'] == true;
    o.editable = w['dtEditable'] == true;
    o.resizable = w['dtResizable'] != false;
    final emptyText = w['dtEmptyText']?.toString() ?? '';
    if (emptyText.isNotEmpty) o.emptyText = emptyText;
    try {
      final columns = w['dtColumns']?.toString() ?? '';
      if (columns.trim().isNotEmpty) t.setColumns(columns);
      final data = (w['dtData']?.toString() ?? '').trim();
      if (data.isNotEmpty) {
        if (data.startsWith('[')) { t.setRows(data); } else { t.setCsv(data); }
      }
    } on DataTableError catch (e) {
      t.notice = e.message;
    }
    dataTables[key] = t;
    return t;
  }

  void _dtGuard(BerkiosDataTable t, void Function() action) {
    try {
      action();
      t.notice = '';
    } on DataTableError catch (e) {
      t.notice = e.message;
    }
    if (mounted) setState(() {});
  }

  void _dtCommit(Map<String, dynamic> iface, Map<String, dynamic> w, BerkiosDataTable t, String raw, {bool moveNext = false}) {
    final id = t.editingId, colKey = t.editingKey;
    if (id == null || colKey == null) return;
    var changed = false;
    var ok = true;
    try {
      changed = t.commitEdit(raw);
      t.notice = '';
    } on DataTableError catch (e) {
      t.notice = e.message;
      ok = false;
    }
    if (ok && moveNext) {
      final next = t.neighbourEditable(id, colKey, 1);
      if (next != null) { try { t.startEdit(next[0], next[1]); } on DataTableError catch (e) { t.notice = e.message; } }
    }
    if (mounted) setState(() {});
    if (changed) _runEvents(context, iface, w, 'change');
  }

  Color _dtBadgeBackground(String color) => switch (color) {
    'green' => const Color(0xFFDCFAE6),
    'amber' => const Color(0xFFFEF0C7),
    'red' => const Color(0xFFFEE4E2),
    'blue' => const Color(0xFFDBEAFE),
    'violet' => const Color(0xFFF4EBFF),
    _ => const Color(0xFFF2F4F7),
  };

  Color _dtBadgeForeground(String color) => switch (color) {
    'green' => const Color(0xFF067647),
    'amber' => const Color(0xFFB54708),
    'red' => const Color(0xFFB42318),
    'blue' => const Color(0xFF1D4ED8),
    'violet' => const Color(0xFF6941C6),
    _ => const Color(0xFF344054),
  };

  Widget _dtCell(Map<String, dynamic> iface, Map<String, dynamic> w, BerkiosDataTable t, DtColumn col, DtRecord rec, double width, double fontSize, Color ink) {
    final value = rec.values[col.key];
    final align = col.align ?? (col.isNumeric && col.type != 'progress' ? 'right' : (col.type == 'boolean' ? 'center' : 'left'));
    final alignment = align == 'right' ? Alignment.centerRight : (align == 'center' ? Alignment.center : Alignment.centerLeft);
    Widget child;
    final editingHere = t.editingId == rec.id && t.editingKey == col.key;
    if (editingHere) {
      final editorKey = _key(iface['id'].toString(), w['id'].toString()) + ':dt-editor';
      final controller = dtEditors.putIfAbsent(editorKey, () => TextEditingController());
      if (controller.text != t.editorValue(value) && !dtEditorsReady.contains(editorKey + rec.id + col.key)) {
        controller.text = t.editorValue(value);
        controller.selection = TextSelection(baseOffset: 0, extentOffset: controller.text.length);
        dtEditorsReady.add(editorKey + rec.id + col.key);
      }
      child = Focus(
        onFocusChange: (has) { if (!has && t.editingId == rec.id && t.editingKey == col.key) _dtCommit(iface, w, t, controller.text); },
        onKeyEvent: (node, event) {
          if (event is! KeyDownEvent) return KeyEventResult.ignored;
          if (event.logicalKey == LogicalKeyboardKey.escape) { t.cancelEdit(); if (mounted) setState(() {}); return KeyEventResult.handled; }
          if (event.logicalKey == LogicalKeyboardKey.tab) { _dtCommit(iface, w, t, controller.text, moveNext: true); return KeyEventResult.handled; }
          return KeyEventResult.ignored;
        },
        child: TextField(
          controller: controller,
          autofocus: true,
          keyboardType: col.isNumeric ? const TextInputType.numberWithOptions(decimal: true) : TextInputType.text,
          textAlign: align == 'right' ? TextAlign.right : TextAlign.left,
          style: TextStyle(fontSize: fontSize, color: ink),
          decoration: const InputDecoration(isDense: true, border: OutlineInputBorder(), contentPadding: EdgeInsets.symmetric(horizontal: 8, vertical: 6)),
          onSubmitted: (text) => _dtCommit(iface, w, t, text),
        ),
      );
    } else if (value == null || value == '') {
      child = Text('—', style: TextStyle(fontSize: fontSize, color: const Color(0xFF98A2B3)));
    } else if (col.type == 'badge') {
      final color = dtBadgeColor(col, value.toString());
      child = Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3), decoration: BoxDecoration(color: _dtBadgeBackground(color), borderRadius: BorderRadius.circular(999)), child: Text(t.display(col, value), overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: fontSize - 1, fontWeight: FontWeight.w600, color: _dtBadgeForeground(color))));
    } else if (col.type == 'boolean') {
      final yes = value == true;
      final icon = Icon(yes ? Icons.check_circle : Icons.remove, size: fontSize + 5, color: yes ? const Color(0xFF12B76A) : const Color(0xFF98A2B3), semanticLabel: yes ? 'Oui' : 'Non');
      child = t.canEdit(col)
          ? InkWell(borderRadius: BorderRadius.circular(8), onTap: () { var changed = false; _dtGuard(t, () { changed = t.toggleBoolean(rec.id, col.key); }); if (changed) _runEvents(context, iface, w, 'change'); }, child: Padding(padding: const EdgeInsets.all(4), child: icon))
          : icon;
    } else if (col.type == 'progress') {
      final pct = (value as num).toDouble().clamp(0, 100).toDouble();
      child = Row(children: [Expanded(child: ClipRRect(borderRadius: BorderRadius.circular(999), child: LinearProgressIndicator(value: pct / 100, minHeight: 8))), const SizedBox(width: 8), Text(pct.round().toString() + ' %', style: TextStyle(fontSize: fontSize - 1, color: ink))]);
    } else {
      child = Text(t.display(col, value), overflow: TextOverflow.ellipsis, maxLines: 1, style: TextStyle(fontSize: fontSize, color: ink));
    }
    final cell = Container(width: width, alignment: alignment, padding: const EdgeInsets.symmetric(horizontal: 12), child: child);
    if (editingHere || !t.canEdit(col) || col.type == 'boolean') return cell;
    return GestureDetector(behavior: HitTestBehavior.opaque, onDoubleTap: () { _dtGuard(t, () { t.startEdit(rec.id, col.key); }); }, child: cell);
  }

  Widget _buildBerkiosDataTable(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> w, String title, Color ink) {
    final t = _dataTableFor(iface, w);
    final key = _key(iface['id'].toString(), w['id'].toString());
    final o = t.options;
    if (t.editingId == null) dtEditorsReady.removeWhere((k) => k.startsWith(key));
    final v = t.view();
    final cols = t.columns.where((c) => !c.hidden).toList();
    final rowHeight = o.density == 'compact' ? 32.0 : (o.density == 'comfortable' ? 54.0 : 42.0);
    final fontSize = o.density == 'compact' ? 12.0 : (o.density == 'comfortable' ? 14.0 : 13.0);
    const lineColor = Color(0xFFE4E7EC);
    const accent = Color(0xFF2563EB);
    final multi = o.selection == 'multiple';
    final lead = (multi ? 44.0 : 0.0) + (o.rowNumbers ? 48.0 : 0.0);
    double baseWidth(DtColumn c) => (c.width ?? (c.type == 'text' ? 180 : (c.type == 'badge' ? 130 : 120))).toDouble();
    final searchKey = key + ':dt-search';
    final searchController = dtEditors.putIfAbsent(searchKey, () => TextEditingController());
    if (searchController.text != t.query) searchController.text = t.query;
    void fire(String name) { _runEvents(context, iface, w, name); }
    void selectRow(DtRecord rec) {
      if (o.selection == 'none') { fire('click'); return; }
      var changed = false;
      _dtGuard(t, () { changed = t.select(rec.id, o.selection == 'multiple' ? null : true); });
      if (changed) { t.lastEdit = null; fire('change'); }
      fire('click');
    }
    return LayoutBuilder(builder: (tableContext, box) {
      final avail = box.maxWidth.isFinite ? box.maxWidth : 600.0;
      final sum = cols.fold<double>(0, (a, c) => a + baseWidth(c));
      final scale = sum > 0 && lead + sum < avail && cols.every((c) => c.width == null) ? (avail - lead) / sum : 1.0;
      double widthOf(DtColumn c) => baseWidth(c) * scale;
      final totalWidth = lead + cols.fold<double>(0, (a, c) => a + widthOf(c));
      Widget header() {
        return Container(
          height: rowHeight * 0.95,
          decoration: const BoxDecoration(color: Color(0xFFF8FAFC), border: Border(bottom: BorderSide(color: lineColor))),
          child: Row(children: [
            if (multi) SizedBox(width: 44, child: Checkbox(value: v.filtered > 0 && t.filteredRows().every((r) => t.selected.contains(r.id)), tristate: false, onChanged: (on) { _dtGuard(t, () { t.selectAll(on == true); }); t.lastEdit = null; fire('change'); })),
            if (o.rowNumbers) const SizedBox(width: 48, child: Center(child: Text('#', style: TextStyle(fontSize: 11, color: Color(0xFF667085))))),
            for (final c in cols)
              SizedBox(
                width: widthOf(c),
                child: Stack(children: [
                  Positioned.fill(child: InkWell(
                    onTap: c.sortable ? () { _dtGuard(t, () { t.setSort(c.key); }); } : null,
                    child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: Align(
                      alignment: (c.align ?? (c.isNumeric && c.type != 'progress' ? 'right' : 'left')) == 'right' ? Alignment.centerRight : Alignment.centerLeft,
                      child: Row(mainAxisSize: MainAxisSize.min, children: [
                        Flexible(child: Text(c.label.toUpperCase(), overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.4, color: Color(0xFF667085)))),
                        if (t.sortKey == c.key) Icon(t.sortAsc ? Icons.arrow_upward : Icons.arrow_downward, size: 13, color: accent),
                      ]),
                    )),
                  )),
                  if (o.resizable)
                    Positioned(right: 0, top: 0, bottom: 0, width: 10, child: MouseRegion(
                      cursor: SystemMouseCursors.resizeColumn,
                      child: GestureDetector(
                        behavior: HitTestBehavior.translucent,
                        onHorizontalDragUpdate: (d) { setState(() { c.width = ((c.width ?? widthOf(c).round()) + d.delta.dx).clamp(48, 1200).round(); t.touch(); }); },
                        onDoubleTap: () { _dtGuard(t, () { t.setColumnWidth(c.key, null); }); },
                        child: Container(color: Colors.transparent, alignment: Alignment.centerRight, child: Container(width: 1, margin: const EdgeInsets.symmetric(vertical: 8), color: lineColor)),
                      ),
                    )),
                ]),
              ),
          ]),
        );
      }
      Widget body() {
        if (t.loading) {
          return ListView(children: [for (var i = 0; i < 6; i++) Container(height: rowHeight, margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), decoration: BoxDecoration(color: const Color(0xFFF2F4F7), borderRadius: BorderRadius.circular(6)))]);
        }
        if (v.rows.isEmpty) {
          return Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [const Icon(Icons.table_rows_outlined, color: Color(0xFF98A2B3), size: 28), const SizedBox(height: 6), Text(o.emptyText, style: TextStyle(color: const Color(0xFF667085), fontSize: fontSize))])));
        }
        return ListView.builder(
          itemCount: v.rows.length,
          itemExtent: rowHeight,
          itemBuilder: (rowContext, index) {
            final rec = v.rows[index];
            final isSelected = t.selected.contains(rec.id);
            return InkWell(
              onTap: () => selectRow(rec),
              child: Container(
                decoration: BoxDecoration(
                  color: isSelected ? const Color(0xFFE8F0FF) : (o.striped && index.isOdd ? const Color(0xFFFAFBFD) : Colors.white),
                  border: const Border(bottom: BorderSide(color: Color(0xFFF2F4F7))),
                ),
                child: Row(children: [
                  if (multi) SizedBox(width: 44, child: Checkbox(value: isSelected, onChanged: (on) { var changed = false; _dtGuard(t, () { changed = t.select(rec.id, on == true); }); if (changed) { t.lastEdit = null; fire('change'); } })),
                  if (o.rowNumbers) SizedBox(width: 48, child: Center(child: Text((v.from + index).toString(), style: const TextStyle(fontSize: 11, color: Color(0xFF98A2B3))))),
                  for (final c in cols) _dtCell(iface, w, t, c, rec, widthOf(c), fontSize, ink),
                ]),
              ),
            );
          },
        );
      }
      Widget footerRow() {
        if (t.footer.isEmpty) return const SizedBox.shrink();
        return Container(
          height: rowHeight * 0.95,
          decoration: const BoxDecoration(color: Color(0xFFF8FAFC), border: Border(top: BorderSide(color: lineColor))),
          child: Row(children: [
            SizedBox(width: lead),
            for (final c in cols)
              Container(width: widthOf(c), alignment: Alignment.centerRight, padding: const EdgeInsets.symmetric(horizontal: 12), child: () {
                final fn = t.footer[c.key];
                if (fn == null) return const SizedBox.shrink();
                try {
                  final n = t.aggregate(c.key, fn);
                  return Text(fn == 'count' ? n.round().toString() : t.display(c, n), overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: fontSize, fontWeight: FontWeight.w700, color: ink));
                } on DataTableError {
                  return const SizedBox.shrink();
                }
              }()),
          ]),
        );
      }
      final summary = v.filtered == 0 ? '0 résultat' : (o.pageSize > 0 ? v.from.toString() + '–' + v.to.toString() + ' sur ' + v.filtered.toString() : v.filtered.toString() + ' ligne' + (v.filtered > 1 ? 's' : '')) + (v.filtered != v.total ? ' (filtré sur ' + v.total.toString() + ')' : '');
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (title.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(14, 12, 14, 2), child: Text(title, style: TextStyle(fontSize: fontSize + 2, fontWeight: FontWeight.w700, color: ink))),
        if (o.searchable || t.selected.isNotEmpty)
          Padding(padding: const EdgeInsets.fromLTRB(12, 8, 12, 8), child: Row(children: [
            if (o.searchable) Flexible(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 280), child: TextField(
              controller: searchController,
              style: TextStyle(fontSize: fontSize),
              decoration: InputDecoration(hintText: 'Rechercher…', prefixIcon: const Icon(Icons.search, size: 18), isDense: true, border: OutlineInputBorder(borderRadius: BorderRadius.circular(9)), contentPadding: const EdgeInsets.symmetric(vertical: 8)),
              onChanged: (text) { t.setQuery(text); if (mounted) setState(() {}); },
            ))),
            if (t.filters.isNotEmpty) Padding(padding: const EdgeInsets.only(left: 8), child: ActionChip(label: Text(t.filters.length.toString() + ' filtre' + (t.filters.length > 1 ? 's' : '') + ' ✕'), onPressed: () { t.clearFilters(); if (mounted) setState(() {}); })),
            const Spacer(),
            if (t.selected.isNotEmpty) Text(t.selected.length.toString() + ' sélectionnée' + (t.selected.length > 1 ? 's' : ''), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: accent)),
          ])),
        if (t.notice.isNotEmpty) Container(width: double.infinity, margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), padding: const EdgeInsets.all(8), decoration: BoxDecoration(color: const Color(0xFFFEF3F2), borderRadius: BorderRadius.circular(8), border: Border.all(color: const Color(0xFFFECDCA))), child: Text(t.notice, style: const TextStyle(fontSize: 12, color: Color(0xFFB42318)))),
        Expanded(child: Container(
          decoration: const BoxDecoration(border: Border.symmetric(horizontal: BorderSide(color: lineColor))),
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: SizedBox(width: math.max(totalWidth, avail), child: Column(children: [header(), Expanded(child: body()), footerRow()])),
          ),
        )),
        Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), child: Row(children: [
          Expanded(child: Text(summary, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: Color(0xFF667085)))),
          DropdownButton<int>(
            value: dtPageSizes.contains(o.pageSize) ? o.pageSize : null,
            hint: Text(o.pageSize == 0 ? 'Tout' : o.pageSize.toString()),
            underline: const SizedBox.shrink(),
            isDense: true,
            items: [for (final n in dtPageSizes) DropdownMenuItem<int>(value: n, child: Text(n.toString()))],
            onChanged: (n) { if (n == null) return; _dtGuard(t, () { t.setPageSize(n); }); },
          ),
          IconButton(tooltip: 'Page précédente', visualDensity: VisualDensity.compact, icon: const Icon(Icons.chevron_left), onPressed: v.page > 0 ? () { t.goToPage(v.page - 1); if (mounted) setState(() {}); } : null),
          Text((v.page + 1).toString() + ' / ' + v.pageCount.toString(), style: const TextStyle(fontSize: 12, color: Color(0xFF667085))),
          IconButton(tooltip: 'Page suivante', visualDensity: VisualDensity.compact, icon: const Icon(Icons.chevron_right), onPressed: v.page < v.pageCount - 1 ? () { t.goToPage(v.page + 1); if (mounted) setState(() {}); } : null),
        ])),
      ]);
    });
  }

  Widget _buildDataTable(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> table, String fallbackText, TextStyle textStyle) {
    final key = _key(iface['id'].toString(), table['id'].toString());
    final binding = Map<String, dynamic>.from((table['binding'] as Map?) ?? const {});
    final modelId = binding['modelId']?.toString() ?? '';
    final raw = textOverrides[key] ?? '';
    List<Map<String, dynamic>> records = [];
    final excelRange = table['excelRange']; final excelHostForTable = excelHost;
    if (excelRange is Map && excelHostForTable != null) records = excelHostForTable.rangeRecords(excelRange['sheet']?.toString() ?? '', excelRange['range']?.toString() ?? '');
    if (records.isEmpty) try { final decoded = jsonDecode(raw); if (decoded is List) records = decoded.whereType<Map>().map((item) => Map<String, dynamic>.from(item)).toList(); } catch (_) {}
    if (records.isEmpty && modelId.isEmpty && ((table['tableRowsText']?.toString() ?? '').trim().isNotEmpty || (table['tableColumns'] as List? ?? const []).isNotEmpty)) records = staticTableRows.putIfAbsent(key, () => _staticRecords(table));
    if (records.isEmpty && modelId.isEmpty && table['tableAddRowOnTab'] == true && (table['tableCellEditing'] == true || table['tableEditable'] == true)) {
      final emptyColumns = (table['tableColumns'] as List? ?? const []).map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
      if (emptyColumns.isNotEmpty) { records = staticTableRows.putIfAbsent(key, () => <Map<String, dynamic>>[]); records.add(<String, dynamic>{'id': 'row-initial', for (final field in emptyColumns) field: ''}); }
    }
    // Avec « Tab ajoute une ligne », la dernière ligne affichée est la plus récente (ordre chronologique, comme dans le Studio).
    if (modelId.isNotEmpty && table['tableAddRowOnTab'] == true && records.length > 1) records = records.reversed.toList();
    if (records.isEmpty) {
      final emptyText = SingleChildScrollView(child: Text(raw.isNotEmpty ? raw : fallbackText, style: textStyle));
      if (modelId.isNotEmpty && table['tableAddRowOnTab'] == true && (table['tableCellEditing'] == true || table['tableEditable'] == true)) {
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: emptyText), TextButton.icon(onPressed: () => _appendTableRow(context, table, key, modelId), icon: const Icon(Icons.add), label: const Text('Ajouter une ligne'))]);
      }
      return Align(alignment: Alignment.topLeft, child: emptyText);
    }
    final availableKeys = records.expand((r) => r.keys).toSet(); final configuredColumns = <String>[for (final raw in (table['tableColumns'] as List? ?? const [])) () { final wanted = raw.toString().trim(); if (availableKeys.contains(wanted)) return wanted; final lower = wanted.toLowerCase(); return availableKeys.firstWhere((k) => k.toLowerCase() == lower, orElse: () => ''); }()].where((field) => field.isNotEmpty && field != 'id').toSet().toList();
    final columns = configuredColumns.isNotEmpty ? configuredColumns : availableKeys.where((field) => field != 'id').toList();
    if (columns.isEmpty) return const Text('Aucune colonne à afficher.');
    final excelMode = table['tableDisplayMode'] == 'excel';
    final searchable = !excelMode && table['tableSearchable'] == true;
    final showEditAction = modelId.isNotEmpty && table['tableShowEditButton'] == true;
    final showDeleteAction = modelId.isNotEmpty && table['tableShowDeleteButton'] == true;
    final showActions = showEditAction || showDeleteAction;
    final term = searchable ? (tableSearchTerms[key] ?? '').toLowerCase().trim() : '';
    final visibleRecords = (term.isEmpty ? records : records.where((record) => columns.any((field) => (record[field]?.toString() ?? '').toLowerCase().contains(term))).toList());
    final sortField = tableSortFields[key];
    if (table['tableSortable'] != false && sortField != null) { final ascending = tableSortAscending[key] ?? true; visibleRecords.sort((a, b) { final comparison = (a[sortField]?.toString() ?? '').toLowerCase().compareTo((b[sortField]?.toString() ?? '').toLowerCase()); return ascending ? comparison : -comparison; }); }
    final pagination = table['tablePagination'] == true;
    const pageSize = 10;
    final pageCount = (visibleRecords.length / pageSize).ceil().clamp(1, 999999);
    final pageIndex = pagination ? (tablePageIndexes[key] ?? 0).clamp(0, pageCount - 1) : 0;
    if (pagination) tablePageIndexes[key] = pageIndex;
    final pagedRecords = pagination ? visibleRecords.skip(pageIndex * pageSize).take(pageSize).toList() : visibleRecords;
    // Le texte du tableau suit la police, la taille, la graisse et la couleur configurées sur le composant
    // (auparavant DataTable utilisait ses tailles par défaut, 12/13 px, trop petites).
    final tableFontSize = (textStyle.fontSize ?? 14.0).clamp(8.0, 200.0).toDouble();
    final tableLineHeight = _num(table['tableLineHeight'], tableFontSize * 1.45).clamp(10.0, 80.0).toDouble();
    final tableTextStyle = textStyle.copyWith(fontSize: tableFontSize, height: tableLineHeight / tableFontSize);
    final tableBorderStyleName = table['tableBorderStyle']?.toString() ?? 'solid';
    final tableBorderWidth = _num(table['tableBorderWidth'], 1).clamp(0.0, 8.0).toDouble();
    final tableBorderColorValue = table['tableBorderColor']?.toString() ?? '#a6a6a6';
    final tableBorderHex = int.tryParse(tableBorderColorValue.replaceFirst('#', ''), radix: 16) ?? 0xffa6a6a6;
    final tableBorderColor = Color(0xff000000 | tableBorderHex);
    final tableBorderSide = tableBorderStyleName == 'none' || tableBorderWidth <= 0
        ? BorderSide.none
        : BorderSide(color: tableBorderColor, width: tableBorderWidth,
            style: tableBorderStyleName == 'double' ? BorderStyle.solid : BorderStyle.solid);
    final tableOuterBorder = table['tableBorderOuter'] == true;
    final tableHorizontalBorder = table['tableBorderHorizontal'] != false;
    final tableVerticalBorder = table['tableBorderVertical'] == true;
    final tableWordBorder = tableBorderStyleName == 'none' ? null : TableBorder(
      top: tableOuterBorder ? tableBorderSide : BorderSide.none,
      bottom: tableOuterBorder ? tableBorderSide : BorderSide.none,
      left: tableOuterBorder ? tableBorderSide : BorderSide.none,
      right: tableOuterBorder ? tableBorderSide : BorderSide.none,
      horizontalInside: tableHorizontalBorder ? tableBorderSide : BorderSide.none,
      verticalInside: tableVerticalBorder ? tableBorderSide : BorderSide.none,
    );
    final tableRowMinHeight = math.max(36.0, tableFontSize * 2.2);
    final tableRowMaxHeight = table['tableAutoFitRows'] == false ? math.max(tableRowMinHeight, _num(table['tableRowHeight'], tableRowMinHeight)) : double.infinity;
    final tableMaxColumnWidth = _num(table['tableMaxColumnWidth'], 420).clamp(120.0, 900.0).toDouble();
    final fillColumns = table['tableColumnSizing'] != 'manual';
    final minTableWidth = columns.length * 96.0 + (showActions ? 150.0 : 0.0);
    final dataTableWidget = DataTable(
      showCheckboxColumn: false,
      border: tableWordBorder,
      dataTextStyle: tableTextStyle,
      headingTextStyle: tableTextStyle.copyWith(fontWeight: FontWeight.bold),
      dataRowMinHeight: tableRowMinHeight,
      dataRowMaxHeight: tableRowMaxHeight,
      headingRowHeight: math.max(44.0, tableFontSize * 2.8),
      columnSpacing: math.max(12.0, tableFontSize * 0.55),
      horizontalMargin: math.max(8.0, tableFontSize * 0.45),
      columns: [if (showActions && table['tableActionPosition'] == 'left') const DataColumn(label: Text('Actions')), for (var columnIndex = 0; columnIndex < columns.length; columnIndex++) DataColumn(columnWidth: table['tableColumnSizing'] == 'manual' && table['tableColumnWidths'] is List && columnIndex < (table['tableColumnWidths'] as List).length ? FixedColumnWidth(_num((table['tableColumnWidths'] as List)[columnIndex], 140).clamp(48.0, 900.0).toDouble()) : fillColumns ? const IntrinsicColumnWidth(flex: 1.0) : const IntrinsicColumnWidth(), label: ConstrainedBox(constraints: BoxConstraints(maxWidth: tableMaxColumnWidth), child: Text(_tableCase(columns[columnIndex], table['tableTextTransform']), softWrap: table['tableTextWrap'] != false, overflow: TextOverflow.visible, style: const TextStyle(fontWeight: FontWeight.bold))), onSort: table['tableSortable'] == false ? null : (_, ascending) => setState(() { final field = columns[columnIndex]; final wasSame = tableSortFields[key] == field; tableSortFields[key] = field; tableSortAscending[key] = wasSame ? !((tableSortAscending[key]) ?? true) : true; })), if (showActions && table['tableActionPosition'] != 'left') const DataColumn(label: Text('Actions'))],
      rows: [for (final record in pagedRecords) DataRow(selected: modelId.isNotEmpty && tableSelectedRecords[modelId] == record['id']?.toString(), onSelectChanged: modelId.isEmpty ? null : (_) => setState(() { tableSelectedRecords[modelId] = record['id'].toString(); tableSelectedLabels[modelId] = columns.take(2).map((field) => record[field]?.toString() ?? '').where((v) => v.isNotEmpty).join(' · '); }), cells: [if (showActions && table['tableActionPosition'] == 'left') DataCell(_tableRecordActions(context, iface, table, modelId, record, showEditAction, showDeleteAction)), for (var fieldIndex = 0; fieldIndex < columns.length; fieldIndex++) _tableCell(context, iface, table, key, modelId, record, columns[fieldIndex], isLastCell: identical(record, pagedRecords.last) && fieldIndex == columns.length - 1), if (showActions && table['tableActionPosition'] != 'left') DataCell(_tableRecordActions(context, iface, table, modelId, record, showEditAction, showDeleteAction))])],
    );
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (searchable) Padding(padding: const EdgeInsets.only(bottom: 8), child: TextField(decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Rechercher dans le tableau', isDense: true, border: OutlineInputBorder()), onChanged: (value) => setState(() { tableSearchTerms[key] = value; tablePageIndexes[key] = 0; }))),
      Expanded(child: LayoutBuilder(builder: (tableContext, tableConstraints) {
        final availableWidth = tableConstraints.maxWidth.isFinite ? tableConstraints.maxWidth : 0.0;
        if (table['tableResponsiveMode'] == 'stack' && availableWidth > 0 && availableWidth < 520) {
          return ListView.separated(itemCount: pagedRecords.length, separatorBuilder: (_, __) => const SizedBox(height: 8), itemBuilder: (_, index) { final record = pagedRecords[index]; return DecoratedBox(decoration: BoxDecoration(border: Border.all(color: tableBorderColor, width: tableBorderWidth <= 0 ? 1.0 : tableBorderWidth), borderRadius: BorderRadius.circular(6)), child: Padding(padding: const EdgeInsets.all(8), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (final field in columns) Padding(padding: const EdgeInsets.symmetric(vertical: 2), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [SizedBox(width: availableWidth * .38, child: Text(_tableCase(field, table['tableTextTransform']), style: tableTextStyle.copyWith(fontWeight: FontWeight.bold))), Expanded(child: Text(_tableCase(record[field]?.toString() ?? '', table['tableTextTransform']), style: tableTextStyle))]))]))); });
        }
        final Widget sizedTable = fillColumns ? SizedBox(width: math.max(availableWidth, minTableWidth), child: dataTableWidget) : dataTableWidget;
        return SingleChildScrollView(scrollDirection: Axis.horizontal, child: SingleChildScrollView(child: sizedTable));
      })),
      if (pagination) Padding(padding: const EdgeInsets.only(top: 6), child: Row(mainAxisAlignment: MainAxisAlignment.end, children: [Text('Page \${pageIndex + 1} / \$pageCount  ', style: tableTextStyle), IconButton(tooltip: 'Page précédente', onPressed: pageIndex > 0 ? () => setState(() => tablePageIndexes[key] = pageIndex - 1) : null, icon: const Icon(Icons.chevron_left)), IconButton(tooltip: 'Page suivante', onPressed: pageIndex < pageCount - 1 ? () => setState(() => tablePageIndexes[key] = pageIndex + 1) : null, icon: const Icon(Icons.chevron_right))])),
    ]);
  }

  Future<void> _runTableActionCommand(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> table, String modelId, Map<String, dynamic> record, String command, {required bool edit}) async {
    final name = command.trim();
    if (name.isEmpty) {
      if (edit) { await _editTableRecord(context, iface, table, modelId, record); }
      else { await _deleteTableRecord(context, iface, table, modelId, record); }
      return;
    }
    final variables = <String, String>{
      'ligne.id': record['id']?.toString() ?? '',
      'tableau.nom': (table['name'] ?? table['label'] ?? table['id'] ?? '').toString(),
      'tableau.modele': modelId,
    };
    for (final entry in record.entries) {
      variables['ligne.\${entry.key}'] = entry.value?.toString() ?? '';
      variables['ligne.\${entry.key.toString().toLowerCase()}'] = entry.value?.toString() ?? '';
    }
    final expandedCommand = name.replaceAllMapped(RegExp(r'\$([A-Za-z_][A-Za-z0-9_.]*)'), (match) => variables[match.group(1)] ?? '');
    final normalized = expandedCommand.toLowerCase().replaceAll('_', '-');
    try {
      if (normalized == 'donnees-modifier' || normalized == 'tableau-modifier' || normalized == 'data-update') {
        await _editTableRecord(context, iface, table, modelId, record);
      } else if (normalized == 'donnees-supprimer' || normalized == 'tableau-supprimer' || normalized == 'data-delete') {
        await _deleteTableRecord(context, iface, table, modelId, record);
      } else {
        final runtime = await _dataCommandRuntime;
        await runtime.execute(expandedCommand, <dynamic>[record['id']?.toString() ?? '', Map<String, dynamic>.from(record), modelId, Map<String, String>.from(variables)]);
      }
      await _refreshModelTables(modelId);
    } catch (e) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Commande de tableau « $name » impossible : $e')));
    }
  }
  Widget _tableRecordActions(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> table, String modelId, Map<String, dynamic> record, bool showEditAction, bool showDeleteAction) => Row(mainAxisSize: MainAxisSize.min, children: [if (showEditAction) TextButton.icon(onPressed: () => _runTableActionCommand(context, iface, table, modelId, record, table['tableEditCommand']?.toString() ?? '', edit: true), icon: Text(table['tableEditIcon']?.toString() ?? '✎', style: TextStyle(color: _parseColor(table['tableEditColor'], 0xFF2563EB))), label: Text(table['tableEditLabel']?.toString() ?? 'Modifier', style: TextStyle(color: _parseColor(table['tableEditColor'], 0xFF2563EB)))), if (showDeleteAction) TextButton.icon(onPressed: () => _runTableActionCommand(context, iface, table, modelId, record, table['tableDeleteCommand']?.toString() ?? '', edit: false), icon: Text(table['tableDeleteIcon']?.toString() ?? '⌫', style: TextStyle(color: _parseColor(table['tableDeleteColor'], 0xFFDC2626))), label: Text(table['tableDeleteLabel']?.toString() ?? 'Supprimer', style: TextStyle(color: _parseColor(table['tableDeleteColor'], 0xFFDC2626))))]);

  Color _parseColor(dynamic value, int fallback) { final raw = value?.toString() ?? ''; final hex = raw.startsWith('#') ? raw.substring(1) : ''; final parsed = hex.length == 6 ? int.tryParse(hex, radix: 16) : null; return parsed != null ? Color(0xFF000000 | parsed) : Color(fallback); }

  // ───── Rendu fidèle des classeurs Excel importés : images, fonds, bordures, polices ─────
  final Map<String, Uint8List> _excelMediaBytes = {};
  Uint8List? _mediaBytes(dynamic key) {
    final k = key?.toString() ?? '';
    if (k.isEmpty) return null;
    final cached = _excelMediaBytes[k];
    if (cached != null) return cached;
    final media = project['excelMedia'];
    final raw = media is Map ? media[k]?.toString() : null;
    if (raw == null) return null;
    final comma = raw.indexOf(',');
    if (comma < 0) return null;
    try {
      final bytes = base64Decode(raw.substring(comma + 1));
      _excelMediaBytes[k] = bytes;
      return bytes;
    } catch (_) {
      return null;
    }
  }
  // Composant « image » : l'image est intégrée au projet (data URI) ; décodée une seule fois par composant.
  final Map<String, Uint8List> _widgetImageBytes = {};
  Uint8List? _decodeWidgetImage(String id, String raw) {
    if (raw.isEmpty) return null;
    final cacheKey = id + ':' + raw.length.toString();
    final cached = _widgetImageBytes[cacheKey];
    if (cached != null) return cached;
    final comma = raw.indexOf(',');
    if (comma < 0) return null;
    try {
      final bytes = base64Decode(raw.substring(comma + 1));
      _widgetImageBytes[cacheKey] = bytes;
      return bytes;
    } catch (_) {
      return null;
    }
  }
  Widget? _mediaImage(dynamic key, BoxFit fit) {
    final bytes = _mediaBytes(key);
    if (bytes == null) return null;
    return Image.memory(bytes, fit: fit, gaplessPlayback: true, filterQuality: FilterQuality.medium, errorBuilder: (_, __, ___) => const SizedBox.shrink());
  }
  DecorationImage? _canvasImage(Map<String, dynamic> canvas) {
    final bytes = _mediaBytes(canvas['backgroundImageKey']);
    if (bytes == null) return null;
    final size = canvas['backgroundSize']?.toString() ?? 'clip';
    final pos = canvas['backgroundPosition']?.toString() ?? 'center';
    final dy = pos.startsWith('top') ? -1.0 : (pos.startsWith('bottom') ? 1.0 : 0.0);
    final dx = pos.endsWith('left') ? -1.0 : (pos.endsWith('right') ? 1.0 : 0.0);
    final opacity = (((canvas['backgroundOpacity'] as num?)?.toDouble() ?? 100.0).clamp(0.0, 100.0)) / 100.0;
    return DecorationImage(
      image: MemoryImage(bytes),
      fit: size == 'stretch' ? BoxFit.fill : (size == 'zoom' ? BoxFit.contain : (size == 'cover' ? BoxFit.cover : BoxFit.none)),
      alignment: Alignment(dx, dy),
      repeat: canvas['backgroundRepeat'] == 'repeat' ? ImageRepeat.repeat : ImageRepeat.noRepeat,
      // Opacité de l'image seule (la couleur de fond reste pleine) : modulation du canal alpha.
      colorFilter: opacity < 1.0 ? ColorFilter.mode(Color.fromRGBO(255, 255, 255, opacity), BlendMode.modulate) : null,
    );
  }
  TextStyle _excelTextExtras(Map<String, dynamic> style, TextStyle base) {
    final family = style['fontFamily']?.toString() ?? '';
    final underline = style['textDecoration'] == 'underline';
    return base.copyWith(
      fontFamily: family.isEmpty ? null : family,
      fontFamilyFallback: family.isEmpty ? null : const ['Arial', 'Calibri', 'Segoe UI', 'Roboto'],
      fontStyle: style['fontStyle'] == 'italic' ? FontStyle.italic : null,
      decoration: underline ? TextDecoration.underline : null,
      decorationColor: underline ? base.color : null,
    );
  }
  Alignment _textAlignment(Map<String, dynamic> style) {
    final dx = switch (style['align']?.toString()) { 'center' => 0.0, 'right' => 1.0, _ => -1.0 };
    final dy = switch (style['verticalAlign']?.toString()) { 'top' => -1.0, 'bottom' => 1.0, _ => 0.0 };
    return Alignment(dx, dy);
  }
  TextStyle _excelLayerTextStyle(dynamic raw) {
    final ts = raw is Map ? Map<String, dynamic>.from(raw) : <String, dynamic>{};
    final color = _color(ts['color'], fallback: const Color(0xFF111827));
    final family = ts['fontFamily']?.toString() ?? '';
    return TextStyle(
      color: color,
      fontSize: (ts['fontSize'] as num?)?.toDouble() ?? 14.0,
      fontWeight: ts['fontWeight'] == 'bold' ? FontWeight.bold : FontWeight.normal,
      fontStyle: ts['fontStyle'] == 'italic' ? FontStyle.italic : FontStyle.normal,
      decoration: ts['textDecoration'] == 'underline' ? TextDecoration.underline : TextDecoration.none,
      decorationColor: color,
      fontFamily: family.isEmpty ? null : family,
      fontFamilyFallback: const ['Arial', 'Calibri', 'Segoe UI', 'Roboto'],
    );
  }
  List<Widget> _excelLayers(dynamic raw) {
    final layers = (raw is List ? raw : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
    layers.sort((a, b) => ((a['zOrder'] as num?) ?? 0).compareTo((b['zOrder'] as num?) ?? 0));
    return [for (final layer in layers) _excelLayer(layer)];
  }
  Widget _excelLayer(Map<String, dynamic> layer) {
    final x = (layer['x'] as num?)?.toDouble() ?? 0.0;
    final y = (layer['y'] as num?)?.toDouble() ?? 0.0;
    final w = ((layer['width'] as num?)?.toDouble() ?? 0.0).clamp(0.0, 100000.0).toDouble();
    final h = ((layer['height'] as num?)?.toDouble() ?? 0.0).clamp(0.0, 100000.0).toDouble();
    final rotation = ((layer['rotation'] as num?)?.toDouble() ?? 0.0) / 60000.0 * math.pi / 180.0;
    final flipH = layer['flipH'] == true;
    final flipV = layer['flipV'] == true;
    final parts = <Widget>[];
    final image = _mediaImage(layer['imageKey'], BoxFit.fill);
    if (image != null) parts.add(Positioned.fill(child: image));
    final text = layer['text']?.toString() ?? '';
    if (text.isNotEmpty) parts.add(Positioned.fill(child: Center(child: Text(text, textAlign: TextAlign.center, style: _excelLayerTextStyle(layer['textStyle'])))));
    parts.addAll(_excelLayers(layer['children']));
    Widget box = ClipRect(child: Stack(clipBehavior: Clip.none, children: parts));
    if (rotation != 0.0 || flipH || flipV) {
      box = Transform(alignment: Alignment.center, transform: Matrix4.rotationZ(rotation) * Matrix4.diagonal3Values(flipH ? -1.0 : 1.0, flipV ? -1.0 : 1.0, 1.0), child: box);
    }
    return Positioned(left: x, top: y, width: w, height: h, child: box);
  }
  Widget? _excelDrawing(Map<String, dynamic> w) {
    final raw = w['excelDrawing'];
    if (raw is! Map) return null;
    final drawing = Map<String, dynamic>.from(raw);
    final composite = drawing['composite'];
    if (composite is List && composite.isNotEmpty) return Stack(clipBehavior: Clip.none, children: _excelLayers(composite));
    final picture = _mediaImage(drawing['imageKey'], BoxFit.contain);
    return picture == null ? null : SizedBox.expand(child: picture);
  }

  Widget _richText(Map<String, dynamic> w, String text, TextStyle base, TextAlign align) {
    if (w['richText'] is! Map) return Text(text, textAlign: align, style: base);
    final rt = Map<String, dynamic>.from(w['richText'] as Map);
    final old = (rt['base'] ?? '').toString();
    var a = 0;
    while (a < old.length && a < text.length && old[a] == text[a]) { a++; }
    var b = 0;
    while (b < old.length - a && b < text.length - a && old[old.length - 1 - b] == text[text.length - 1 - b]) { b++; }
    TextStyle styleAt(int i) {
      final j = i < a ? i : (i >= text.length - b ? i - text.length + old.length : -1);
      var s = const TextStyle();
      for (final r in (rt['runs'] as List? ?? const [])) {
        if (j < (r['start'] as num) || j >= (r['end'] as num)) continue;
        Color? hex(dynamic v) => v == null ? null : Color(int.parse('FF' + v.toString().substring(1), radix: 16));
        s = s.copyWith(fontSize: (r['size'] as num?)?.toDouble(), color: hex(r['color']), backgroundColor: hex(r['bg']), fontFamily: r['font']?.toString(),
          fontWeight: r['bold'] == null ? null : (r['bold'] == true ? FontWeight.bold : FontWeight.normal), fontStyle: r['italic'] == null ? null : (r['italic'] == true ? FontStyle.italic : FontStyle.normal), decoration: r['underline'] == null ? null : (r['underline'] == true ? TextDecoration.underline : TextDecoration.none));
      }
      return s;
    }
    final spans = <TextSpan>[];
    var offset = 0;
    for (final rune in text.runes) {
      final ch = String.fromCharCode(rune);
      spans.add(TextSpan(text: ch, style: styleAt(offset)));
      offset += ch.length;
    }
    final label = Text.rich(TextSpan(style: base, children: spans), textAlign: align);
    final img = rt['image'];
    if (img is! Map) return label;
    final src = img['src'].toString();
    final width = (img['size'] as num).toDouble();
    final Widget picture = src.startsWith('data:') ? Image.memory(base64Decode(src.split(',').last), width: width, gaplessPlayback: true) : Image.asset(src, width: width, errorBuilder: (_, __, ___) => const Icon(Icons.broken_image));
    final position = img['position'];
    if (position == 'behind') return Stack(alignment: Alignment.center, children: [picture, label]);
    final gap = (img['gap'] as num).toDouble();
    final first = position == 'left' || position == 'top';
    final horizontal = position == 'left' || position == 'right';
    final children = <Widget>[first ? picture : Flexible(child: label), SizedBox(width: gap, height: gap), first ? Flexible(child: label) : picture];
    return Flex(direction: horizontal ? Axis.horizontal : Axis.vertical, mainAxisSize: MainAxisSize.min, children: children);
  }

  bool _inScrollPanel(List<dynamic> all, Map<String, dynamic> w) {
    return all.any((raw) => raw is Map && (raw['panelScroll']?.toString() ?? '').isNotEmpty && _isPanelMember(all, Map<String, dynamic>.from(raw), w));
  }

  bool _isPanelMember(List<dynamic> all, Map<String, dynamic> panel, Map<String, dynamic> w) {
    final panelId = panel['id']?.toString();
    final id = w['id']?.toString();
    if (id == panelId) return false;
    final hostId = w['hostId']?.toString() ?? '';
    if (hostId.isNotEmpty) return hostId == panelId;
    final ids = [for (final raw in all) if (raw is Map) raw['id']?.toString()];
    if (ids.indexOf(id) < ids.indexOf(panelId)) return false;
    double read(Map<String, dynamic> item, String name) => (item[name] as num?)?.toDouble() ?? 0.0;
    return read(w, 'x') >= read(panel, 'x') && read(w, 'x') < read(panel, 'x') + read(panel, 'width') && read(w, 'y') >= read(panel, 'y') && read(w, 'y') < read(panel, 'y') + read(panel, 'height');
  }

  Widget _scrollArea(String key, String direction, Widget child) {
    if (direction != 'vertical') child = SingleChildScrollView(key: PageStorageKey<String>(key + ':h'), scrollDirection: Axis.horizontal, child: child);
    if (direction != 'horizontal') child = SingleChildScrollView(key: PageStorageKey<String>(key + ':v'), child: child);
    return child;
  }

  Widget _buildWidget(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> w) {
    final base = _buildPlainWidget(context, iface, w);
    final scroll = w['panelScroll']?.toString() ?? '';
    if (scroll.isEmpty) return base;
    final all = iface['widgets'] as List? ?? const [];
    double read(Map<String, dynamic> item, String name) => (item[name] as num?)?.toDouble() ?? 0.0;
    final children = <Map<String, dynamic>>[];
    for (final raw in all) {
      if (raw is! Map) continue;
      final item = Map<String, dynamic>.from(raw);
      if (!_isPanelMember(all, w, item)) continue;
      if (all.any((f) => f is Map && f['id']?.toString() == iface['footerWidgetId']?.toString() && _inFooter(Map<String, dynamic>.from(f), item))) continue;
      if (_widgetIsVisible(iface, item) && !_hostedHidden(iface, all, item)) children.add(item);
    }
    var contentW = read(w, 'width');
    var contentH = read(w, 'height');
    for (final item in children) {
      contentW = math.max(contentW, read(item, 'x') - read(w, 'x') + read(item, 'width'));
      contentH = math.max(contentH, read(item, 'y') - read(w, 'y') + read(item, 'height'));
    }
    final content = SizedBox(width: contentW, height: contentH, child: Stack(children: [
      for (final item in children) Positioned(left: read(item, 'x') - read(w, 'x'), top: read(item, 'y') - read(w, 'y'), width: read(item, 'width'), height: read(item, 'height'), child: _buildWidget(context, iface, item)),
    ]));
    return Stack(fit: StackFit.expand, children: [base, ClipRect(child: _scrollArea(w['id'].toString(), scroll, content))]);
  }

  Widget _buildPlainWidget(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> w) {
    final id = w['id'].toString();
    final key = _key(iface['id'].toString(), id);
    final style = Map<String, dynamic>.from((w['style'] as Map?) ?? const {});
    if (colorOverrides.containsKey(key)) style['color'] = colorOverrides[key];
    if (backgroundOverrides.containsKey(key)) style['background'] = backgroundOverrides[key];
    final fg = _color(style['color'], fallback: const Color(0xFF111827));
    final bg = _color(style['background']);
    final fontSize = (style['fontSize'] as num?)?.toDouble() ?? 14.0;
    final radius = (style['radius'] as num?)?.toDouble() ?? 0.0;
    final borderColor = _color(style['borderColor']);
    final borderWidth = w['type']?.toString() == 'table' ? 0.0 : ((style['borderWidth'] as num?)?.toDouble() ?? 0.0);
    final align = switch (style['align']?.toString()) { 'center' => TextAlign.center, 'right' => TextAlign.right, _ => TextAlign.left };
    final weight = style['fontWeight'] == 'bold' ? FontWeight.bold : FontWeight.normal;
    final text = textOverrides[key] ?? _excelCellText(w) ?? w['text']?.toString() ?? '';
    final rawIcon = w['icon']?.toString() ?? '';
    final textStyleBase = _excelTextExtras(style, TextStyle(color: fg, fontSize: fontSize, fontWeight: weight));
    final textWidget = w['richText'] is Map ? _richText(w, text, textStyleBase, align) : Text(text, textAlign: align, overflow: text.contains('\\n') ? TextOverflow.clip : TextOverflow.ellipsis, style: textStyleBase);
    Widget content;
    switch (w['type']?.toString()) {
      // BERKIOS_EXTENSION_RENDERERS
      case 'button':
        // v0.7.272 : une image / un groupe Excel auquel une macro est affectee est importe en bouton ; il doit etre dessine
        // (image + libelle), cliquable, et non remplace par un bouton Material portant le nom de l'objet.
        final drawingButton = _excelDrawing(w);
        if (drawingButton != null) {
          content = Semantics(button: true, label: text.isNotEmpty ? text : null, child: MouseRegion(cursor: SystemMouseCursors.click, child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () async { await _runAction(context, iface, w); await _runEvents(context, iface, w, 'click'); },
            child: drawingButton,
          )));
          break;
        }
        content = SizedBox.expand(child: FilledButton(
          style: FilledButton.styleFrom(backgroundColor: bg == Colors.transparent ? null : bg, foregroundColor: fg, padding: EdgeInsets.zero, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius))),
          onPressed: () async { await _runAction(context, iface, w); await _runEvents(context, iface, w, 'click'); },
          child: Row(mainAxisAlignment: MainAxisAlignment.center, mainAxisSize: MainAxisSize.min, children: [if (_iconData(rawIcon) != null) _icon(rawIcon, fg), if (_iconData(rawIcon) != null) const SizedBox(width: 6), Flexible(child: w['richText'] is Map ? _richText(w, text, TextStyle(fontSize: fontSize, fontWeight: weight), align) : Text(text, textAlign: align, overflow: text.contains('\\n') ? TextOverflow.clip : TextOverflow.ellipsis, style: _excelTextExtras(style, TextStyle(fontSize: fontSize, fontWeight: weight)))) ]),
        ));
        break;
      case 'input':
        final validation = Map<String, dynamic>.from((w['validation'] as Map?) ?? const {});
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {});
        final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? '';
        final componentId = w['componentId']?.toString() ?? '';
        final inputKind = w['inputKind']?.toString() ?? 'text';
        final boundInitial = modelId.isNotEmpty && field.isNotEmpty ? boundValues[_bindingKey(modelId, field)] : null;
        if (boundInitial != null && _controller(key).text.isEmpty) _controller(key).text = boundInitial.toString();
        final keyboardType = switch (inputKind) {
          'number' => TextInputType.number,
          'email' => TextInputType.emailAddress,
          'tel' => TextInputType.phone,
          'url' => TextInputType.url,
          'date' => TextInputType.datetime,
          'time' => TextInputType.datetime,
          _ => TextInputType.text,
        };
        if (componentId == 'input.searchable.select') {
          final options = (w['options'] as List? ?? const []).map((e) => e.toString()).where((e) => e.isNotEmpty).toSet().toList();
          final selected = dropdownValues[key] ?? boundInitial?.toString() ?? '';
          content = Autocomplete<String>(initialValue: TextEditingValue(text: selected), optionsBuilder: (value) { final query = value.text.trim().toLowerCase(); return options.where((option) => option.toLowerCase().contains(query)); }, onSelected: (value) { setState(() => dropdownValues[key] = value); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, value); _runEvents(context, iface, w, 'change'); }, fieldViewBuilder: (context, controller, focusNode, onSubmitted) => TextField(controller: controller, focusNode: focusNode, decoration: InputDecoration(labelText: text, prefixIcon: const Icon(Icons.search), border: const OutlineInputBorder(), isDense: true), onSubmitted: (_) => onSubmitted()));
        } else if (componentId == 'input.tags.chips') {
          final options = (w['options'] as List? ?? const []).map((e) => e.toString()).where((e) => e.isNotEmpty).toSet().toList();
          final initial = boundInitial is List ? boundInitial.map((e) => e.toString()).toList() : (boundInitial is String && boundInitial.startsWith('[') ? (jsonDecode(boundInitial) as List).map((e) => e.toString()).toList() : <String>[]);
          if (!multiValues.containsKey(key)) multiValues[key] = initial;
          final selected = multiValues[key]!;
          content = SingleChildScrollView(child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [if (text.isNotEmpty) _richText(w, text, TextStyle(color: fg, fontSize: fontSize), TextAlign.left), Wrap(spacing: 4, runSpacing: 2, children: [for (final option in options) FilterChip(label: Text(option), selected: selected.contains(option), onSelected: (on) { setState(() { if (on && !selected.contains(option)) selected.add(option); if (!on) selected.remove(option); }); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, List<String>.from(selected)); _runEvents(context, iface, w, 'change'); }), for (final value in selected.where((v) => !options.contains(v))) InputChip(label: Text(value), onDeleted: () { setState(() => selected.remove(value)); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, List<String>.from(selected)); })]) ]));
        } else if (componentId == 'input.textarea') {
          final ta = Map<String, dynamic>.from((w['textArea'] as Map?) ?? const {});
          final taSides = ta['borderSides']?.toString() ?? 'trbl';
          final taBorderW = ta['borderWidth'] is num ? (ta['borderWidth'] as num).toDouble() : 1.0;
          final taBorderOn = (ta['borderStyle']?.toString() ?? 'solid') != 'none' && taBorderW > 0;
          final taBorderColor = _color(ta['borderColor'], fallback: const Color(0xFF98A2B3));
          BorderSide taSide(String s) => taBorderOn && taSides.contains(s) ? BorderSide(color: taBorderColor, width: taBorderW) : BorderSide.none;
          final taRadius = ta['borderRadius'] is num ? (ta['borderRadius'] as num).toDouble() : 6.0;
          final taAccent = _color(ta['effectColor'], fallback: const Color(0xFF2563EB));
          final taTextEffect = ta['textEffect']?.toString() ?? 'none';
          final List<Shadow>? taShadows = taTextEffect == 'shadow'
              ? <Shadow>[const Shadow(color: Color(0x73000000), offset: Offset(1, 1), blurRadius: 2)]
              : (taTextEffect == 'glow' || taTextEffect == 'neon')
                  ? <Shadow>[Shadow(color: taAccent, blurRadius: 6), Shadow(color: taAccent, blurRadius: 14)]
                  : taTextEffect == 'emboss'
                      ? <Shadow>[const Shadow(color: Color(0xD9FFFFFF), offset: Offset(1, 1)), const Shadow(color: Color(0x59000000), offset: Offset(-1, -1))]
                      : taTextEffect == 'engrave'
                          ? <Shadow>[const Shadow(color: Color(0x99FFFFFF), offset: Offset(-1, -1)), const Shadow(color: Color(0x66000000), offset: Offset(1, 1))]
                          : null;
          final taBoxEffect = ta['boxEffect']?.toString() ?? 'none';
          final List<BoxShadow>? taBoxShadows = taBoxEffect == 'shadow'
              ? <BoxShadow>[const BoxShadow(color: Color(0x2E000000), offset: Offset(0, 4), blurRadius: 14)]
              : taBoxEffect == 'glow'
                  ? <BoxShadow>[BoxShadow(color: taAccent.withOpacity(0.55), blurRadius: 14)]
                  : null;
          final taVAlign = ta['vAlign'] == 'middle' ? TextAlignVertical.center : (ta['vAlign'] == 'bottom' ? TextAlignVertical.bottom : TextAlignVertical.top);
          final taHAlign = ta['hAlign'] == 'center' ? TextAlign.center : (ta['hAlign'] == 'right' ? TextAlign.right : (ta['hAlign'] == 'justify' ? TextAlign.justify : TextAlign.left));
          final taMax = ta['maxLength'] is num && (ta['maxLength'] as num) > 0 ? (ta['maxLength'] as num).toInt() : (validation['maxLength'] is num ? (validation['maxLength'] as num).toInt() : null);
          final taScroll = textAreaScrolls.putIfAbsent(key, () => ScrollController());
          if (!textAreaSeeded.contains(key)) {
            textAreaSeeded.add(key);
            if (_controller(key).text.isEmpty && boundInitial == null) _controller(key).text = _taPlain(ta['html']?.toString() ?? '');
          }
          Widget taField = TextField(
            controller: _controller(key), focusNode: _focusNodeFor(iface, w, key), scrollController: taScroll,
            keyboardType: TextInputType.multiline, textInputAction: TextInputAction.newline,
            maxLines: null, minLines: null, expands: true,
            textAlign: taHAlign, textAlignVertical: taVAlign, readOnly: ta['readOnly'] == true,
            maxLength: taMax, maxLengthEnforcement: MaxLengthEnforcement.enforced,
            onChanged: (value) { if (modelId.isNotEmpty && field.isNotEmpty) { boundValues[_bindingKey(modelId, field)] = value; _writeBoundValue(iface, w, value); } _runEvents(context, iface, w, 'change'); },
            style: TextStyle(color: fg, fontSize: fontSize, height: ta['lineHeight'] is num ? (ta['lineHeight'] as num).toDouble() : 1.4, letterSpacing: ta['letterSpacing'] is num ? (ta['letterSpacing'] as num).toDouble() : 0.0, shadows: taShadows),
            decoration: InputDecoration(hintText: ta['placeholder']?.toString().isNotEmpty == true ? ta['placeholder'].toString() : text, border: InputBorder.none, isDense: true, counterText: '', contentPadding: EdgeInsets.all(ta['padding'] is num ? (ta['padding'] as num).toDouble() : 8.0)));
          final taScrollMode = ta['scroll']?.toString() ?? 'auto';
          if (taScrollMode == 'always') {
            taField = Scrollbar(controller: taScroll, thumbVisibility: true, child: taField);
          } else if (taScrollMode == 'hidden') {
            taField = ScrollConfiguration(behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false), child: taField);
          }
          Widget taFrame = DecoratedBox(
            decoration: BoxDecoration(
              color: bg == Colors.transparent ? Colors.white : bg,
              border: Border(top: taSide('t'), right: taSide('r'), bottom: taSide('b'), left: taSide('l')),
              borderRadius: taSides.length == 4 || !taBorderOn ? BorderRadius.circular(taRadius) : null,
              boxShadow: taBoxShadows),
            child: ClipRRect(borderRadius: BorderRadius.circular(taRadius), child: taField));
          if (ta['orientation'] == 'bottom-up') taFrame = RotatedBox(quarterTurns: 3, child: taFrame);
          content = taFrame;
        } else if (componentId == 'input.textfield' || (componentId.isEmpty && (w['catalogType']?.toString() ?? '').trim().isEmpty && (inputKind == 'text' || inputKind == 'email' || inputKind == 'tel' || inputKind == 'url'))) {
          final tf = Map<String, dynamic>.from((w['textField'] as Map?) ?? const {});
          final tfVariant = tf['variant']?.toString() ?? 'outlined';
          final tfSize = tf['size']?.toString() ?? 'md';
          final tfLabelMode = tf['labelMode']?.toString() ?? 'floating';
          final tfAccent = _color(tf['accentColor'], fallback: const Color(0xFF2563EB));
          final tfHelper = tf['helper']?.toString() ?? '';
          final tfPlaceholder = tf['placeholder']?.toString() ?? '';
          final tfPrefix = tf['prefix']?.toString() ?? '';
          final tfSuffix = tf['suffix']?.toString() ?? '';
          final tfLead = tf['leadingIcon']?.toString() ?? '';
          final tfTrail = tf['trailingIcon']?.toString() ?? '';
          final tfRead = tf['readOnly'] == true;
          final tfDisabled = tf['disabled'] == true;
          final tfClearable = tf['clearable'] != false && !tfRead && !tfDisabled;
          final tfCounter = tf['showCounter'] == true;
          final tfMax = validation['maxLength'] is num && (validation['maxLength'] as num) > 0 ? (validation['maxLength'] as num).toInt() : null;
          final tfTransform = tf['transform']?.toString() ?? 'none';
          final tfSuggestions = (tf['suggestions'] as List? ?? const []).map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
          final tfMaxSuggestions = tf['maxSuggestions'] is num ? (tf['maxSuggestions'] as num).toInt() : 6;
          final tfStarts = tf['suggestMode']?.toString() == 'starts';
          final tfEnterNext = tf['enterNext'] == true;
          final tfTrim = tf['trim'] == true;
          final tfCollapse = tf['collapseSpaces'] == true;
          final tfRadius = tfVariant == 'pill' ? 999.0 : radius;
          final tfPad = tfSize == 'sm' ? 8.0 : (tfSize == 'lg' ? 16.0 : 12.0);
          final tfAlign = tf['hAlign'] == 'center' ? TextAlign.center : (tf['hAlign'] == 'right' ? TextAlign.right : TextAlign.left);
          final tfBase = bg == Colors.transparent ? Colors.white : bg;
          final tfKeyboard = switch (tf['inputMode']?.toString()) {
            'numeric' => TextInputType.number,
            'decimal' => const TextInputType.numberWithOptions(decimal: true),
            'tel' => TextInputType.phone,
            'email' => TextInputType.emailAddress,
            'url' => TextInputType.url,
            _ => keyboardType,
          };
          final tfCapitalization = tfTransform == 'uppercase' ? TextCapitalization.characters : tfTransform == 'capitalize' ? TextCapitalization.words : tfTransform == 'sentence' ? TextCapitalization.sentences : switch (tf['autocapitalize']?.toString()) {
            'sentences' => TextCapitalization.sentences,
            'words' => TextCapitalization.words,
            'characters' => TextCapitalization.characters,
            _ => TextCapitalization.none,
          };
          final tfAction = tfEnterNext ? TextInputAction.next : switch (tf['enterKeyHint']?.toString()) {
            'next' => TextInputAction.next,
            'done' => TextInputAction.done,
            'go' => TextInputAction.go,
            'search' => TextInputAction.search,
            'send' => TextInputAction.send,
            _ => null,
          };
          final excelBound = _isExcelBound(w);
          if (excelBound) _syncExcelInput(key, w);
          void tfChanged(String value) {
            if (excelBound) _writeExcelInput(key, w, value);
            if (modelId.isNotEmpty && field.isNotEmpty) { boundValues[_bindingKey(modelId, field)] = value; _writeBoundValue(iface, w, value); }
            _runEvents(context, iface, w, 'change');
          }
          InputBorder tfBorder(Color color, double width) {
            if (tfVariant == 'underline' || tfVariant == 'filled') return UnderlineInputBorder(borderSide: BorderSide(color: color, width: width));
            return OutlineInputBorder(borderRadius: BorderRadius.circular(tfRadius), borderSide: BorderSide(color: color, width: width));
          }
          final tfWidth = borderWidth > 0 ? borderWidth : 1.0;
          final tfLabelStyle = TextStyle(color: fg.withOpacity(0.6), fontSize: fontSize);
          Widget tfBuild(TextEditingController tfController, FocusNode tfNode) {
            return ValueListenableBuilder<TextEditingValue>(
              valueListenable: tfController,
              builder: (BuildContext tfContext, TextEditingValue tfValue, Widget? tfChild) {
                final tfHasText = tfValue.text.isNotEmpty;
                final tfSuffixChildren = <Widget>[
                  if (tfClearable && tfHasText) IconButton(
                    icon: const Icon(Icons.close, size: 18), tooltip: 'Effacer', padding: EdgeInsets.zero, visualDensity: VisualDensity.compact,
                    constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                    onPressed: () { tfController.clear(); tfChanged(''); }),
                  if (tfTrail.isNotEmpty) Padding(padding: const EdgeInsets.only(left: 4, right: 10), child: Text(tfTrail, style: TextStyle(fontSize: fontSize * 1.15, color: fg.withOpacity(0.6)))),
                ];
                return TextField(
                  controller: tfController, focusNode: tfNode, enabled: !tfDisabled, readOnly: tfRead,
                  keyboardType: tfKeyboard, textInputAction: tfAction, textCapitalization: tfCapitalization,
                  autocorrect: tf['spellcheck'] == true, enableSuggestions: tf['spellcheck'] == true,
                  textAlign: tfAlign,
                  maxLength: tfMax, maxLengthEnforcement: MaxLengthEnforcement.enforced,
                  buildCounter: tfCounter && tfMax == null ? (BuildContext c, {required int currentLength, required bool isFocused, required int? maxLength}) => Text(currentLength.toString()) : null,
                  inputFormatters: <TextInputFormatter>[
                    if (tfTransform != 'none') TextInputFormatter.withFunction((TextEditingValue oldValue, TextEditingValue newValue) {
                      final changed = _tfTransform(newValue.text, tfTransform);
                      if (changed == newValue.text) return newValue;
                      final base = newValue.selection.baseOffset;
                      return TextEditingValue(text: changed, selection: TextSelection.collapsed(offset: base < 0 ? changed.length : math.min(base, changed.length)));
                    }),
                  ],
                  onChanged: tfChanged,
                  onSubmitted: (_) => _runEvents(context, iface, w, 'submit'),
                  style: _excelTextExtras(style, TextStyle(color: fg, fontSize: fontSize, letterSpacing: tf['letterSpacing'] is num ? (tf['letterSpacing'] as num).toDouble() : 0.0)),
                  decoration: InputDecoration(
                    isDense: true,
                    label: (tfLabelMode == 'floating' || tfLabelMode == 'above') && text.isNotEmpty ? _richText(w, text, tfLabelStyle ?? const TextStyle(), TextAlign.left) : null,
                    labelStyle: tfLabelStyle, floatingLabelStyle: TextStyle(color: tfAccent),
                    floatingLabelBehavior: tfLabelMode == 'above' ? FloatingLabelBehavior.always : FloatingLabelBehavior.auto,
                    hintText: tfLabelMode == 'placeholder' ? (tfPlaceholder.isNotEmpty ? tfPlaceholder : text) : (tfPlaceholder.isNotEmpty ? tfPlaceholder : null),
                    hintStyle: TextStyle(color: fg.withOpacity(0.45), fontSize: fontSize),
                    helperText: tfHelper.isEmpty ? null : tfHelper, helperMaxLines: 3,
                    counterText: tfCounter ? null : '',
                    prefixText: tfPrefix.isEmpty ? null : tfPrefix, suffixText: tfSuffix.isEmpty ? null : tfSuffix,
                    prefixIcon: tfLead.isEmpty ? null : Padding(padding: const EdgeInsets.symmetric(horizontal: 10), child: Text(tfLead, style: TextStyle(fontSize: fontSize * 1.15, color: fg.withOpacity(0.6)))),
                    prefixIconConstraints: const BoxConstraints(minWidth: 0, minHeight: 0),
                    suffixIcon: tfSuffixChildren.isEmpty ? null : Row(mainAxisSize: MainAxisSize.min, children: tfSuffixChildren),
                    suffixIconConstraints: const BoxConstraints(minWidth: 0, minHeight: 0),
                    filled: tfVariant == 'filled' || bg != Colors.transparent,
                    fillColor: tfVariant == 'filled' ? Color.alphaBlend(fg.withOpacity(0.06), tfBase) : (bg == Colors.transparent ? null : bg),
                    border: tfBorder(borderColor, tfWidth), enabledBorder: tfBorder(borderColor, tfWidth), focusedBorder: tfBorder(tfAccent, tfWidth + 1),
                    contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: tfPad),
                  ),
                );
              },
            );
          }
          final tfControllerMain = _controller(key);
          final tfNodeMain = _focusNodeFor(iface, w, key);
          Widget tfField;
          if (tfSuggestions.isNotEmpty && !tfRead && !tfDisabled) {
            tfField = RawAutocomplete<String>(
              textEditingController: tfControllerMain, focusNode: tfNodeMain,
              optionsBuilder: (TextEditingValue value) {
                final query = _tfFold(value.text.trim());
                if (query.isEmpty) return const Iterable<String>.empty();
                return tfSuggestions.where((option) { final folded = _tfFold(option); return folded != query && (tfStarts ? folded.startsWith(query) : folded.contains(query)); }).take(tfMaxSuggestions);
              },
              onSelected: (String picked) => tfChanged(picked),
              fieldViewBuilder: (BuildContext c, TextEditingController tfController, FocusNode tfNode, VoidCallback onFieldSubmitted) => tfBuild(tfController, tfNode),
              optionsViewBuilder: (BuildContext c, AutocompleteOnSelected<String> onSelected, Iterable<String> options) => Align(
                alignment: Alignment.topLeft,
                child: Material(
                  elevation: 4, borderRadius: BorderRadius.circular(8),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxHeight: 220, maxWidth: 360),
                    child: ListView.builder(
                      padding: EdgeInsets.zero, shrinkWrap: true, itemCount: options.length,
                      itemBuilder: (BuildContext c2, int index) {
                        final option = options.elementAt(index);
                        return InkWell(onTap: () => onSelected(option), child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10), child: Text(option)));
                      },
                    ),
                  ),
                ),
              ),
            );
          } else {
            tfField = tfBuild(tfControllerMain, tfNodeMain);
          }
          if (tfTrim || tfCollapse) {
            final tfInner = tfField;
            tfField = Focus(
              onFocusChange: (bool focused) {
                if (focused) return;
                var cleaned = tfControllerMain.text;
                if (tfCollapse) cleaned = cleaned.replaceAll(RegExp(r' {2,}'), ' ');
                if (tfTrim) cleaned = cleaned.trim();
                if (cleaned != tfControllerMain.text) { tfControllerMain.text = cleaned; tfChanged(cleaned); }
              },
              child: tfInner,
            );
          }
          final tfBoxEffect = tf['boxEffect']?.toString() ?? 'none';
          if (tfBoxEffect == 'shadow' || tfBoxEffect == 'glow') {
            tfField = DecoratedBox(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(tfRadius),
                boxShadow: tfBoxEffect == 'shadow' ? <BoxShadow>[const BoxShadow(color: Color(0x29101828), offset: Offset(0, 4), blurRadius: 14)] : <BoxShadow>[BoxShadow(color: tfAccent.withOpacity(0.5), blurRadius: 14)]),
              child: tfField);
          }
          content = tfField;
        } else {
          final excelBound = _isExcelBound(w);
          if (excelBound) _syncExcelInput(key, w);
          content = TextField(controller: _controller(key), focusNode: _focusNodeFor(iface, w, key), keyboardType: keyboardType,
            obscureText: componentId == 'input.passwordinput',
            maxLines: componentId == 'input.textarea' ? 4 : 1,
            minLines: componentId == 'input.textarea' ? 3 : 1,
            onChanged: (value) { if (excelBound) _writeExcelInput(key, w, value); if (modelId.isNotEmpty && field.isNotEmpty) { boundValues[_bindingKey(modelId, field)] = value; _writeBoundValue(iface, w, value); } _runEvents(context, iface, w, 'change'); },
            onSubmitted: (_) => _runEvents(context, iface, w, 'submit'),
            style: _excelTextExtras(style, TextStyle(color: fg, fontSize: fontSize)), decoration: InputDecoration(hintText: excelBound ? (textOverrides[key] ?? w['text']?.toString() ?? '') : text, prefixIcon: componentId == 'input.searchinput' ? const Icon(Icons.search) : null, isDense: true, filled: bg != Colors.transparent, fillColor: bg == Colors.transparent ? null : bg, border: OutlineInputBorder(borderRadius: BorderRadius.circular(radius), borderSide: BorderSide(color: borderColor, width: borderWidth)), contentPadding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8)),
            maxLength: validation['maxLength'] is num ? (validation['maxLength'] as num).toInt() : null);
        }
        break;
      case 'checkbox':
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; final boundInitial = modelId.isNotEmpty && field.isNotEmpty ? boundValues[_bindingKey(modelId, field)] : null;
        if (boundInitial != null && !checkboxValues.containsKey(key)) checkboxValues[key] = boundInitial == true || boundInitial.toString() == 'true';
        content = CheckboxListTile(value: checkboxValues[key] ?? false, onChanged: (v) { final next = v ?? false; setState(() => checkboxValues[key] = next); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, next); _runEvents(context, iface, w, 'change'); }, title: textWidget, contentPadding: EdgeInsets.zero, controlAffinity: ListTileControlAffinity.leading, dense: true);
        break;
      case 'switch':
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; final boundInitial = modelId.isNotEmpty && field.isNotEmpty ? boundValues[_bindingKey(modelId, field)] : null;
        if (boundInitial != null && !switchValues.containsKey(key)) switchValues[key] = boundInitial == true || boundInitial.toString() == 'true';
        content = SwitchListTile(value: switchValues[key] ?? false, onChanged: (next) { setState(() => switchValues[key] = next); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, next); _runEvents(context, iface, w, 'change'); }, title: textWidget, contentPadding: const EdgeInsets.symmetric(horizontal: 4), dense: true);
        break;
      case 'radio':
        final radioOptions = (w['options'] as List? ?? const []).map((item) => item.toString()).where((item) => item.isNotEmpty).toList();
        final radioBinding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final radioModel = radioBinding['modelId']?.toString() ?? ''; final radioField = radioBinding['field']?.toString() ?? '';
        final radioSelected = radioValues[key] ?? (radioModel.isNotEmpty && radioField.isNotEmpty ? boundValues[_bindingKey(radioModel, radioField)]?.toString() : null) ?? (radioOptions.isNotEmpty ? radioOptions.first : '');
        content = Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [if (text.isNotEmpty) _richText(w, text, TextStyle(color: fg, fontSize: fontSize), TextAlign.left), for (final option in radioOptions) RadioListTile<String>(value: option, groupValue: radioSelected, dense: true, contentPadding: EdgeInsets.zero, title: Text(option, style: TextStyle(color: fg, fontSize: fontSize)), onChanged: (value) { if (value == null) return; setState(() => radioValues[key] = value); if (radioModel.isNotEmpty && radioField.isNotEmpty) _writeBoundValue(iface, w, value); _runEvents(context, iface, w, 'change'); })]);
        break;
      case 'dropdown':
      case 'select':
        final options = (w['options'] as List? ?? const []).map((item) => item.toString()).where((item) => item.isNotEmpty).toSet().toList();
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; final boundInitial = modelId.isNotEmpty && field.isNotEmpty ? boundValues[_bindingKey(modelId, field)]?.toString() : null;
        final desired = dropdownValues[key] ?? boundInitial;
        final selected = desired != null && options.contains(desired) ? desired : (options.isNotEmpty ? options.first : null);
        content = options.isEmpty ? TextField(controller: _controller(key), decoration: InputDecoration(hintText: text, isDense: true, border: const OutlineInputBorder()), onChanged: (value) { if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, value); _runEvents(context, iface, w, 'change'); }) : DropdownButtonFormField<String>(value: selected, isExpanded: true, decoration: InputDecoration(labelText: text.isNotEmpty ? text : null, isDense: true, border: const OutlineInputBorder()), items: [for (final option in options) DropdownMenuItem<String>(value: option, child: Text(option, overflow: TextOverflow.ellipsis))], onChanged: (value) { if (value == null) return; setState(() => dropdownValues[key] = value); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, value); _runEvents(context, iface, w, 'change'); });
        break;
      case 'slider':
        final minValue = (w['min'] as num? ?? 0).toDouble(); final maxValue = (w['max'] as num? ?? 100).toDouble(); final safeMax = maxValue > minValue ? maxValue : minValue + 1;
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; final boundInitial = modelId.isNotEmpty && field.isNotEmpty ? double.tryParse(boundValues[_bindingKey(modelId, field)]?.toString() ?? '') : null;
        final current = (sliderValues[key] ?? boundInitial ?? minValue).clamp(minValue, safeMax).toDouble();
        content = Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [Text('\$text: \${current.toStringAsFixed(1)}', style: TextStyle(color: fg, fontSize: fontSize)), Slider(value: current, min: minValue, max: safeMax, divisions: ((safeMax - minValue) / ((w['step'] as num? ?? 1).toDouble())).round().clamp(1, 1000).toInt(), onChanged: (value) { setState(() => sliderValues[key] = value); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, value); _runEvents(context, iface, w, 'change'); })]);
        break;
      case 'image':
        final imgBytes = _decodeWidgetImage(w['id']?.toString() ?? key, w['imageSrc']?.toString() ?? '');
        final imgFitName = w['imageFit']?.toString() ?? 'contain';
        final imgFit = imgFitName == 'cover' ? BoxFit.cover : imgFitName == 'fill' ? BoxFit.fill : BoxFit.contain;
        content = imgBytes == null
            ? const SizedBox.shrink()
            : Semantics(image: true, label: w['imageAlt']?.toString() ?? '', child: ClipRect(child: Image.memory(imgBytes, fit: imgFit, width: double.infinity, height: double.infinity, gaplessPlayback: true, errorBuilder: (imgContext, imgError, imgStack) => const SizedBox.shrink())));
        break;
      case 'gamecanvas':
        final gcId = w['id']?.toString() ?? key;
        final gcTick = gameCanvasTicks.putIfAbsent(gcId, () => ValueNotifier<int>(0));
        final gcWidth = (w['width'] as num? ?? 600).toDouble();
        final gcHeight = (w['height'] as num? ?? 150).toDouble();
        content = LayoutBuilder(builder: (canvasContext, constraints) {
          final viewW = constraints.maxWidth; final viewH = constraints.maxHeight;
          Offset? panStart; Offset? panCurrent;
          void dispatchCanvasClick(Offset local, {required bool dragged}) {
            scriptEngine.variables[r'$jeu_x'] = (local.dx * gcWidth / math.max(1.0, viewW)).toString();
            scriptEngine.variables[r'$jeu_y'] = (local.dy * gcHeight / math.max(1.0, viewH)).toString();
            scriptEngine.variables[r'$jeu_action'] = dragged ? 'glisser' : 'clic';
            scriptEngine.variables[r'$jeu_glisse'] = dragged ? '1' : '0';
            _runEvents(context, iface, w, 'click');
          }
          return ClipRect(child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapUp: (details) => dispatchCanvasClick(details.localPosition, dragged: false),
            // Un glissement est traduit en sélection à la source puis dépôt à la destination.
            // Le modèle de règles reste dans le runtime BERKIOS, pas dans le widget Flutter.
            onPanStart: (details) { panStart = details.localPosition; panCurrent = details.localPosition; },
            onPanUpdate: (details) { panCurrent = details.localPosition; },
            onPanEnd: (_) {
              final start = panStart; final end = panCurrent;
              panStart = null; panCurrent = null;
              if (start == null || end == null || (start - end).distance < 8) return;
              dispatchCanvasClick(start, dragged: true);
              dispatchCanvasClick(end, dragged: true);
            },
            child: CustomPaint(painter: _BerkiosGameCanvasPainter(() => gameCanvasFront[gcId] ?? const <Map<String, dynamic>>[], gcWidth, gcHeight, gcTick), size: Size.infinite)));
        });
        break;
      case 'kpi':
        final fallbackValue = (w['kpiValue'] as num?)?.toDouble() ?? 12480.0;
        final trend = (w['kpiTrend'] as num?)?.toDouble() ?? 0.0;
        final unit = w['kpiUnit']?.toString() ?? 'FC';
        final modelId = w['kpiDataModelId']?.toString() ?? '';
        final field = w['kpiField']?.toString() ?? '';
        final aggregation = w['kpiAggregation']?.toString() ?? 'sum';
        content = modelId.isEmpty ? _kpiCard(text, fallbackValue, trend, unit, fg) : FutureBuilder<List<Map<String, dynamic>>>(future: _readRecords(modelId), builder: (context, snapshot) { if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator()); if (snapshot.hasError) return _dataErrorCard(text, snapshot.error, fg, () { if (mounted) setState(() {}); }); final rows = snapshot.data ?? const <Map<String, dynamic>>[]; final numbers = rows.map((r) { final v = r[field]; return v is num ? v.toDouble() : double.tryParse(v?.toString().trim().replaceAll(',', '.') ?? ''); }).whereType<double>().where((n) => n.isFinite).toList(); double value = fallbackValue; if (aggregation == 'count') { value = rows.length.toDouble(); } else if (numbers.isNotEmpty) { value = switch (aggregation) { 'avg' => numbers.reduce((a,b) => a+b) / numbers.length, 'min' => numbers.reduce((a,b) => a < b ? a : b), 'max' => numbers.reduce((a,b) => a > b ? a : b), _ => numbers.fold<double>(0, (a,b) => a+b) }; } else { value = 0; } return _kpiCard(text, value, trend, unit, fg, onRefresh: () { if (mounted) setState(() {}); }); });
        break;
      case 'chart':
        final chartKind = ['bar', 'line', 'pie'].contains(w['chartKind']) ? w['chartKind'].toString() : 'bar';
        final modelId = w['chartDataModelId']?.toString() ?? '';
        final labelField = w['chartLabelField']?.toString() ?? '';
        final valueField = w['chartValueField']?.toString() ?? '';
        final chartColor = const Color(0xFF2563EB);
        content = modelId.isEmpty ? _chartCard(text, (w['chartLabels'] as List? ?? const ['Jan', 'Fév', 'Mar', 'Avr', 'Mai']).map((e) => e.toString()).toList(), (w['chartValues'] as List? ?? const [12, 19, 14, 27, 22]).whereType<num>().map((e) => e.toDouble()).take(20).toList(), chartKind, chartColor, fg, fontSize) : FutureBuilder<List<Map<String, dynamic>>>(future: _readRecords(modelId), builder: (context, snapshot) { if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator()); if (snapshot.hasError) return _dataErrorCard(text, snapshot.error, fg, () { if (mounted) setState(() {}); }); final rows = (snapshot.data ?? const <Map<String, dynamic>>[]).toList().reversed.toList(); final pairs = rows.map((r) { final v = r[valueField]; final n = v is num ? v.toDouble() : double.tryParse(v?.toString().trim().replaceAll(',', '.') ?? ''); return (label: (r[labelField] ?? '').toString(), value: n); }).where((pair) => pair.value != null && pair.value!.isFinite).take(20).toList(); final labels = pairs.map((pair) => pair.label).toList(); final values = pairs.map((pair) => pair.value!).toList(); return _chartCard(text, labels, values, chartKind, chartColor, fg, fontSize, onRefresh: () { if (mounted) setState(() {}); }); });
        break;
      case 'datatable':
        content = _buildBerkiosDataTable(context, iface, w, text, fg);
        break;
      case 'table':
        content = _buildDataTable(context, iface, w, text, textStyleBase);
        break;
      case 'panel':
        if (_isNavWidget(w)) {
          content = _buildNavigation(context, iface, w, text, fg, fontSize);
        } else if (_isTabsWidget(w)) {
          final vertical = w['componentId']?.toString() == 'layout.panneau.onglets.verticaux';
          final tabs = _parseTabs(w['options']);
          final current = _currentTab(iface, w);
          Widget tabButton(int i, [bool? sideBorder]) { final side = sideBorder ?? vertical; final active = i == current; return Semantics(button: true, selected: active, label: tabs[i]['title'], child: InkWell(onTap: () { setState(() => tabSelection[key] = i); _runEvents(context, iface, w, 'change'); }, child: Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10), decoration: BoxDecoration(border: side ? Border(left: BorderSide(color: active ? const Color(0xFF2563EB) : Colors.transparent, width: 3)) : Border(bottom: BorderSide(color: active ? const Color(0xFF2563EB) : Colors.transparent, width: 3))), child: Text(tabs[i]['title']!, style: TextStyle(color: fg.withValues(alpha: active ? 1 : .7), fontSize: fontSize, fontWeight: active ? FontWeight.bold : FontWeight.normal))))); }
          final horizontalBar = SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [for (var i = 0; i < tabs.length; i++) tabButton(i, false)]));
          final bar = vertical ? SizedBox(width: 140, child: SingleChildScrollView(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (var i = 0; i < tabs.length; i++) tabButton(i, true)]))) : horizontalBar;
          final body = Padding(padding: const EdgeInsets.all(12), child: SingleChildScrollView(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [if (text.isNotEmpty) _richText(w, text, TextStyle(color: fg, fontSize: fontSize, fontWeight: FontWeight.bold), TextAlign.left), if ((tabs[current]['content'] ?? '').isNotEmpty) Text(tabs[current]['content']!, style: TextStyle(color: fg, fontSize: fontSize))])));
          final stackedTabs = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [horizontalBar, Divider(height: 1, color: fg.withValues(alpha: .2)), Expanded(child: body)]);
          // Responsive : en dessous de 360 px de large, la liste verticale passe au-dessus du contenu (bande défilante).
          content = vertical ? LayoutBuilder(builder: (tabsContext, tabsBox) => tabsBox.maxWidth < 360 ? stackedTabs : Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [bar, VerticalDivider(width: 1, color: fg.withValues(alpha: .2)), Expanded(child: body)])) : stackedTabs;
        } else if (_isDialogWidget(w)) {
          final confirm = w['componentId']?.toString() == 'layout.boite.dialogue.confirmation';
          final opts = (w['options'] as List? ?? const []).map((e) => e.toString()).toList();
          final message = opts.isNotEmpty && opts[0].isNotEmpty ? opts[0] : (confirm ? 'Voulez-vous vraiment continuer ?' : 'Contenu de la fenêtre.');
          final confirmLabel = opts.length > 1 && opts[1].isNotEmpty ? opts[1] : (confirm ? 'Confirmer' : 'Fermer');
          final cancelLabel = opts.length > 2 && opts[2].isNotEmpty ? opts[2] : 'Annuler';
          void closeWith(String eventName) { setState(() => visibility[key] = false); _runEvents(context, iface, w, eventName); }
          content = Semantics(container: true, label: text.isNotEmpty ? text : (confirm ? 'Confirmation' : 'Fenêtre'), child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [Expanded(child: Text(text.isNotEmpty ? text : (confirm ? 'Confirmation' : 'Fenêtre'), style: TextStyle(color: fg, fontSize: fontSize + 2, fontWeight: FontWeight.bold))), if (!confirm) IconButton(tooltip: 'Fermer', visualDensity: VisualDensity.compact, onPressed: () => closeWith('blur'), icon: Icon(Icons.close, color: fg))]),
            const SizedBox(height: 8), Expanded(child: SingleChildScrollView(child: Text(message, style: TextStyle(color: fg, fontSize: fontSize)))),
            Row(mainAxisAlignment: MainAxisAlignment.end, children: [if (confirm) TextButton(onPressed: () => closeWith('blur'), child: Text(cancelLabel)), const SizedBox(width: 8), FilledButton(onPressed: () => closeWith(confirm ? 'submit' : 'blur'), child: Text(confirmLabel))]),
          ])));
        } else if (w['componentId']?.toString() == 'input.checkboxgroup') {
          final options = (w['options'] as List? ?? const []).map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
          final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; final initial = modelId.isNotEmpty && field.isNotEmpty ? boundValues[_bindingKey(modelId, field)] : null;
          if (!multiValues.containsKey(key)) multiValues[key] = initial is List ? initial.map((e) => e.toString()).toList() : <String>[];
          content = SingleChildScrollView(child: LayoutBuilder(builder: (groupContext, groupBox) { final groupColumns = groupBox.maxWidth >= 420 ? 2 : 1; final groupItemWidth = groupColumns == 1 ? groupBox.maxWidth : (groupBox.maxWidth - 12) / 2; return Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [if (text.isNotEmpty) _richText(w, text, TextStyle(color: fg, fontSize: fontSize), TextAlign.left), Wrap(spacing: 12, children: [for (final option in options) SizedBox(width: groupItemWidth, child: CheckboxListTile(value: multiValues[key]!.contains(option), dense: true, contentPadding: EdgeInsets.zero, title: Text(option, style: TextStyle(color: fg, fontSize: fontSize)), onChanged: (checked) { setState(() { if (checked == true && !multiValues[key]!.contains(option)) multiValues[key]!.add(option); if (checked != true) multiValues[key]!.remove(option); }); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, List<String>.from(multiValues[key]!)); _runEvents(context, iface, w, 'change'); }))])]); }));
        } else { content = Align(alignment: Alignment.topLeft, child: SingleChildScrollView(child: textWidget)); }
        break;
      default:
        final excelDrawing = _excelDrawing(w);
        if (excelDrawing != null) {
          content = excelDrawing;
        } else if (_isProgressWidget(w)) {
          final parsed = double.tryParse((textOverrides[key] ?? '').replaceAll(',', '.'));
          final percent = (parsed ?? (w['progressValue'] as num?)?.toDouble() ?? 0.0).clamp(0.0, 100.0).toDouble();
          final indeterminate = w['progressIndeterminate'] == true;
          final showLabel = w['progressShowLabel'] != false && !indeterminate;
          final pStyle = (w['progressStyle']?.toString() ?? '').isNotEmpty ? w['progressStyle'].toString() : berkiosProgressDefaultStyle(w['componentId']?.toString() ?? '');
          final pColor = (w['progressColor']?.toString() ?? '');
          if (pStyle == 'linear') {
            content = Row(children: [
              if ((w['text']?.toString() ?? '').isNotEmpty) Padding(padding: const EdgeInsets.only(right: 10), child: Text(w['text'].toString(), style: TextStyle(color: fg, fontSize: fontSize))),
              Expanded(child: Semantics(label: (w['text']?.toString() ?? '').isNotEmpty ? w['text'].toString() : 'Progression', value: indeterminate ? null : percent.round().toString() + ' %', child: ClipRRect(borderRadius: BorderRadius.circular(999), child: LinearProgressIndicator(value: indeterminate ? null : percent / 100, minHeight: 12, color: pColor.length == 7 ? Color(int.parse('FF' + pColor.substring(1), radix: 16)) : null)))),
              if (showLabel) Padding(padding: const EdgeInsets.only(left: 10), child: Text(percent.toStringAsFixed(percent == percent.roundToDouble() ? 0 : 1) + ' %', style: TextStyle(color: fg, fontSize: fontSize))),
            ]);
          } else {
            content = Padding(padding: const EdgeInsets.all(2), child: BerkiosProgress(style: pStyle, percent: percent, indeterminate: indeterminate, showLabel: showLabel, count: (w['progressCount'] as num?)?.toInt() ?? 0, color: pColor.length == 7 ? Color(int.parse('FF' + pColor.substring(1), radix: 16)) : null, title: w['text']?.toString() ?? '', titleWidget: w['richText'] is Map ? _richText(w, w['text']?.toString() ?? '', TextStyle(color: fg, fontSize: fontSize), TextAlign.left) : null, fg: fg, fontSize: fontSize));
          }
        } else if (_isTooltipWidget(w)) {
          content = Align(alignment: Alignment.centerLeft, child: Tooltip(message: _tooltipText(w), preferBelow: w['tooltipPlacement'] == 'bottom', triggerMode: TooltipTriggerMode.tap, showDuration: const Duration(seconds: 4), child: Row(mainAxisSize: MainAxisSize.min, children: [rawIcon.isNotEmpty ? _icon(rawIcon, fg) : Icon(Icons.info_outline, color: fg, size: fontSize + 4), if (text.isNotEmpty) const SizedBox(width: 6), if (text.isNotEmpty) Flexible(child: textWidget)])));
        } else content = Align(alignment: _textAlignment(style), child: rawIcon.isNotEmpty ? Row(mainAxisSize: MainAxisSize.min, children: [_icon(rawIcon, fg), const SizedBox(width: 6), Flexible(child: textWidget)]) : textWidget);
    }
    final attachedTip = _tooltipFor(iface, id);
    final padLeft = ((style['paddingLeft'] as num?)?.toDouble() ?? 0.0).clamp(0.0, 200.0).toDouble();
    if (padLeft > 0 && w['excelDrawing'] is! Map) content = Padding(padding: EdgeInsets.only(left: padLeft), child: content);
    final borderSides = style['borderSides']?.toString() ?? '';
    final borderLineStyle = style['borderStyle']?.toString() ?? 'solid';
    final customBorder = borderWidth > 0 && (borderSides.isNotEmpty || borderLineStyle != 'solid');
    final tipped = attachedTip == null ? content : Tooltip(message: _tooltipText(attachedTip), preferBelow: attachedTip['tooltipPlacement'] == 'bottom', waitDuration: const Duration(milliseconds: 300), child: content);
    return _scriptWrap(context, iface, w, key, Container(decoration: BoxDecoration(color: _isDialogWidget(w) ? (bg == Colors.transparent ? Colors.white : bg) : (bg == Colors.transparent ? null : bg), borderRadius: BorderRadius.circular(radius), border: borderWidth > 0 && !customBorder ? Border.all(color: borderColor, width: borderWidth) : null, boxShadow: _isDialogWidget(w) ? const [BoxShadow(color: Color(0x80000000), spreadRadius: 4000, blurRadius: 0)] : null), child: customBorder ? CustomPaint(foregroundPainter: _BerkiosBorderPainter(color: borderColor, width: borderWidth, style: borderLineStyle, sides: borderSides), child: tipped) : tipped));
  }

  Widget _dataErrorCard(String text, Object? error, Color fg, VoidCallback onRetry) => Padding(padding: const EdgeInsets.all(10), child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [Text(text, style: TextStyle(color: fg, fontWeight: FontWeight.w600)), const SizedBox(height: 6), Text('Impossible de lire les données.', style: TextStyle(color: fg.withValues(alpha: .7), fontSize: 11)), IconButton(tooltip: 'Réessayer', onPressed: onRetry, icon: const Icon(Icons.refresh))]));

  Widget _kpiCard(String text, double value, double trend, String unit, Color fg, {VoidCallback? onRefresh}) => Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [Row(children: [Expanded(child: Text(text, style: TextStyle(color: fg.withValues(alpha: .72), fontSize: 12))), if (onRefresh != null) IconButton(tooltip: 'Actualiser les données', visualDensity: VisualDensity.compact, onPressed: onRefresh, icon: const Icon(Icons.refresh, size: 18))]), const SizedBox(height: 8), FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text('\${value.toStringAsFixed(value == value.roundToDouble() ? 0 : 2)} \$unit', style: TextStyle(color: fg, fontSize: 28, fontWeight: FontWeight.bold))), const SizedBox(height: 6), Text('\${trend >= 0 ? '▲' : '▼'} \${trend.abs().toStringAsFixed(1)}% vs période précédente', style: TextStyle(color: trend >= 0 ? const Color(0xFF15803D) : const Color(0xFFB91C1C), fontSize: 11, fontWeight: FontWeight.w600))]));

  Widget _chartCard(String text, List<String> labels, List<double> values, String chartKind, Color chartColor, Color fg, double fontSize, {VoidCallback? onRefresh}) => Padding(padding: const EdgeInsets.all(10), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Row(children: [Expanded(child: Text(text, style: TextStyle(color: fg, fontWeight: FontWeight.w600, fontSize: fontSize))), if (onRefresh != null) IconButton(tooltip: 'Actualiser les données', visualDensity: VisualDensity.compact, onPressed: onRefresh, icon: const Icon(Icons.refresh, size: 18))]), const SizedBox(height: 8), Expanded(child: values.isEmpty ? Center(child: Text('Aucune donnée', style: TextStyle(color: fg.withValues(alpha: .7)))) : CustomPaint(painter: _BerkiosChartPainter(kind: chartKind, values: values, color: chartColor), child: const SizedBox.expand())), if (chartKind != 'pie' && labels.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Row(children: [for (var i = 0; i < values.length; i++) Expanded(child: Text(i < labels.length ? labels[i] : 'S\${i + 1}', textAlign: TextAlign.center, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 9, color: fg)))]))]));

  String _resolveTemplate(String source, Map<String, dynamic> iface, {bool urlValues = false}) {
    final widgets = (iface['widgets'] as List? ?? const []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    return source.replaceAllMapped(RegExp(r'\\{\\{([a-zA-Z0-9_-]+)\\}\\}'), (match) {
      final name = match.group(1) ?? '';
      Map<String, dynamic>? widget;
      for (final candidate in widgets) { if (candidate['name']?.toString() == name) { widget = candidate; break; } }
      if (widget == null) return match.group(0) ?? '';
      final key = _key(iface['id'].toString(), widget['id'].toString());
      final componentId = widget['componentId']?.toString() ?? ''; final value = (componentId == 'input.tags.chips' || componentId == 'input.checkboxgroup') ? jsonEncode(multiValues[key] ?? const <String>[]) : componentId == 'input.searchable.select' ? (dropdownValues[key] ?? _controller(key).text) : widget['type'] == 'input' ? _controller(key).text : widget['type'] == 'checkbox' ? (checkboxValues[key] ?? false).toString() : widget['type'] == 'switch' ? (switchValues[key] ?? false).toString() : (widget['type'] == 'dropdown' || widget['type'] == 'select') ? (dropdownValues[key] ?? '') : widget['type'] == 'radio' ? (radioValues[key] ?? '') : widget['type'] == 'slider' ? (sliderValues[key] ?? 0).toString() : (widget['text']?.toString() ?? '');
      final encoded = jsonEncode(value);
      return urlValues ? Uri.encodeComponent(value) : encoded.substring(1, encoded.length - 1);
    });
  }

  bool _eventConditionMatches(Map<String, dynamic> iface, Map condition) {
    final targetId = condition['widgetId']?.toString() ?? '';
    Map<String, dynamic>? target;
    for (final raw in (iface['widgets'] as List? ?? const [])) {
      if (raw is Map && raw['id']?.toString() == targetId) { target = Map<String, dynamic>.from(raw); break; }
    }
    if (target == null) return false;
    final actual = _controller(_key(iface['id'].toString(), targetId)).text;
    final expected = condition['value']?.toString() ?? '';
    final op = condition['operator']?.toString() ?? 'equals';
    final a = num.tryParse(actual); final b = num.tryParse(expected);
    switch (op) {
      case 'not-equals': return actual != expected;
      case 'contains': return actual.toLowerCase().contains(expected.toLowerCase());
      case 'gt': return a != null && b != null && a > b;
      case 'gte': return a != null && b != null && a >= b;
      case 'lt': return a != null && b != null && a < b;
      case 'lte': return a != null && b != null && a <= b;
      case 'truthy': return actual.trim().isNotEmpty && actual != '0' && actual.toLowerCase() != 'false';
      case 'empty': return actual.trim().isEmpty;
      default: return actual == expected;
    }
  }

  Future<void> _runEvents(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> widget, String eventName) async {
    // RunApp : la macro VBA d'origine s'exécute sur le service ExcelPro (jamais traduite).
    if (await BerkiosRunApp.instance.runWidget(context, widget, eventName)) return;
    await _runScript(iface, widget, eventName);
    final events = (widget['events'] as List? ?? const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).where((e) => e['event']?.toString() == eventName).toList();
    for (final event in events) {
      for (final raw in (event['actions'] as List? ?? const [])) {
        if (raw is! Map) continue;
        final action = Map<String, dynamic>.from(raw);
        final condition = action['when'];
        if (condition is Map && !_eventConditionMatches(iface, condition)) continue;
        final type = action['type']?.toString() ?? 'none';
        if (type == 'increment-value' || type == 'decrement-value') {
          final targetId = action['targetWidgetId']?.toString() ?? '';
          final controller = _controller(_key(iface['id'].toString(), targetId));
          final current = double.tryParse(controller.text) ?? 0;
          final step = double.tryParse(action['step']?.toString() ?? '1') ?? 1;
          controller.text = (current + (type == 'increment-value' ? step : -step)).toString();
          setState(() {});
        } else if (type == 'calculate') {
          final leftId = action['leftWidgetId']?.toString() ?? ''; final rightId = action['rightWidgetId']?.toString() ?? ''; final targetId = action['targetWidgetId']?.toString() ?? '';
          final a = double.tryParse(_controller(_key(iface['id'].toString(), leftId)).text); final b = double.tryParse(_controller(_key(iface['id'].toString(), rightId)).text);
          if (a == null || b == null) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Saisissez deux nombres valides.'))); continue; }
          final rawOp = (action['operator']?.toString() ?? 'add').trim().toLowerCase(); final op = const {'+':'add','-':'subtract','*':'multiply','×':'multiply','/':'divide','÷':'divide'}[rawOp] ?? rawOp; final double result = op == 'add' ? a + b : op == 'subtract' ? a - b : op == 'multiply' ? a * b : op == 'divide' ? (b == 0 ? double.nan : a / b) : double.nan;
          if (!result.isFinite) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Division par zéro impossible.'))); continue; }
          _controller(_key(iface['id'].toString(), targetId)).text = result.toString(); setState(() {});
        } else if (type == 'module-call') {
          await _runModuleCall(context, iface, action);
        } else if (type == 'data-create' || type == 'data-read' || type == 'data-update' || type == 'data-delete') {
          try {
            final modelId = action['modelId']?.toString() ?? '';
            if (modelId.isEmpty) throw StateError('modelId est obligatoire pour une action de données.');
            final recordId = action['recordId']?.toString() ?? '';
            if (type == 'data-create') { await _createRecord(modelId, _actionValues(action['values'], iface)); }
            else if (type == 'data-read') { final records = await _readRecords(modelId); final target = action['targetWidgetId']?.toString(); if (target != null && target.isNotEmpty) setState(() => textOverrides[_key(iface['id'].toString(), target)] = jsonEncode(records)); }
            else if (type == 'data-update') { if (recordId.isEmpty) throw StateError('recordId est obligatoire pour data-update.'); await _updateRecord(modelId, recordId, _actionValues(action['values'], iface)); }
            else { if (recordId.isEmpty) throw StateError('recordId est obligatoire pour data-delete.'); await _deleteRecord(modelId, recordId); }
            if (type == 'data-read') {
              final refreshTarget = action['targetWidgetId']?.toString();
              if (refreshTarget != null && refreshTarget.isNotEmpty) {
                Map<String, dynamic>? targetWidget;
                for (final item in (iface['widgets'] as List? ?? const [])) { if (item is Map && item['id']?.toString() == refreshTarget) { targetWidget = Map<String, dynamic>.from(item); break; } }
                if (targetWidget != null && targetWidget['type'] == 'table') await _refreshTable(iface, targetWidget, modelId);
              }
            } else {
              await _refreshModelTables(modelId);
            }
            if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(type == 'data-create' ? 'Données enregistrées dans SQLite.' : type == 'data-read' ? 'Lecture SQLite terminée.' : type == 'data-update' ? 'Enregistrement mis à jour.' : 'Enregistrement supprimé.')));
          } catch (e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Erreur de données : $e'))); }
        } else if (type == 'message') {
          final localizedMessages = action['messages'] as Map?;
          final language = (project['primaryLanguage']?.toString() ?? 'fr').toLowerCase().split(RegExp('[-_]')).first;
          final localizedMessage = localizedMessages?[language]?.toString() ?? localizedMessages?['fr']?.toString() ?? localizedMessages?['en']?.toString() ?? action['message']?.toString() ?? '';
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(localizedMessage)));
        } else if (type == 'set-value') {
          final targetId = action['targetWidgetId']?.toString() ?? '';
          final value = action['value']?.toString() ?? '';
          Map<String, dynamic>? targetWidget;
          for (final rawWidget in (iface['widgets'] as List? ?? const [])) { if (rawWidget is Map && rawWidget['id']?.toString() == targetId) { targetWidget = Map<String, dynamic>.from(rawWidget); break; } }
          if (targetWidget != null) {
            final key = _key(iface['id'].toString(), targetId);
            if (targetWidget['type'] == 'dropdown' || targetWidget['type'] == 'select' || targetWidget['type'] == 'radio') dropdownValues[key] = value;
            else if (targetWidget['type'] == 'checkbox') checkboxValues[key] = value == 'true' || value == '1';
            else if (targetWidget['type'] == 'switch') switchValues[key] = value == 'true' || value == '1';
            else _controller(key).text = value;
            setState(() {});
          }
        } else if (type == 'show-widget' || type == 'hide-widget' || type == 'toggle-widget') {
          final target = action['targetWidgetId']?.toString();
          if (target != null) setState(() => visibility[_key(iface['id'].toString(), target)] = type == 'show-widget' ? true : type == 'hide-widget' ? false : !(visibility[_key(iface['id'].toString(), target)] ?? true));
        } else if (type == 'navigate-content') {
          _navigateContent(action['targetInterfaceId']?.toString());
        } else if (type == 'open-interface') {
          final target = action['targetInterfaceId']?.toString();
          if (target != null && interfaces.any((e) => e['id'].toString() == target)) _visitInterface(target);
        } else if (type == 'reset-form') {
          for (final item in (iface['widgets'] as List? ?? const [])) { if (item is Map && item['type'] == 'input') _controller(_key(iface['id'].toString(), item['id'].toString())).clear(); }
          setState(() {});
        }
      }
    }
  }

  List<String> _validateInterface(Map<String, dynamic> iface) {
    final errors = <String>[];
    for (final raw in (iface['widgets'] as List? ?? const [])) {
      if (raw is! Map) continue;
      final widget = Map<String, dynamic>.from(raw);
      if (widget['type'] != 'input') continue;
      final validation = Map<String, dynamic>.from((widget['validation'] as Map?) ?? const {});
      final value = _controller(_key(iface['id'].toString(), widget['id'].toString())).text;
      final label = widget['text']?.toString().trim().isNotEmpty == true ? widget['text'].toString() : 'Champ';
      final customMessage = validation['message']?.toString();
      if (validation['required'] == true && value.trim().isEmpty) {
        errors.add(customMessage?.isNotEmpty == true ? customMessage! : '$label : ce champ est obligatoire.');
        continue;
      }
      if (value.isEmpty) continue;
      final minLength = validation['minLength'];
      final maxLength = validation['maxLength'];
      if (minLength is num && value.length < minLength.toInt()) errors.add('$label : minimum \${minLength.toInt()} caractères.');
      if (maxLength is num && value.length > maxLength.toInt()) errors.add('$label : maximum \${maxLength.toInt()} caractères.');
      final inputKind = widget['inputKind']?.toString() ?? 'text';
      if (inputKind == 'email' && !RegExp(r'^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$').hasMatch(value)) errors.add('$label : adresse e-mail invalide.');
      if (inputKind == 'number') {
        final number = num.tryParse(value);
        if (number == null) {
          errors.add('$label : valeur numérique invalide.');
        } else {
          final min = validation['min']; final max = validation['max'];
          if (min is num && number < min) errors.add('$label : la valeur doit être supérieure ou égale à $min.');
          if (max is num && number > max) errors.add('$label : la valeur doit être inférieure ou égale à $max.');
        }
      }
      final pattern = validation['pattern']?.toString() ?? '';
      if (pattern.isNotEmpty) {
        try { if (!RegExp(pattern).hasMatch(value)) errors.add(customMessage?.isNotEmpty == true ? customMessage! : '$label : format invalide.'); }
        catch (_) { errors.add('$label : règle de validation invalide dans le projet.'); }
      }
    }
    return errors;
  }

  void _navigateContent(String? targetId) {
    final shell = _interface(homeInterfaceId);
    if (shell['contentHostWidgetId'] == null) {
      notify('Navigation impossible : configurez une zone hôte de contenu sur l’interface principale.', 'error');
      return;
    }
    if (targetId == null || !interfaces.any((item) => item['id']?.toString() == targetId) || targetId == homeInterfaceId) {
      notify('Interface de contenu invalide : choisissez une section différente du shell.', 'error');
      return;
    }
    setState(() { currentInterfaceId = homeInterfaceId; runtimeContentInterfaceId = targetId; });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final child = _interface(targetId);
      for (final raw in (child['widgets'] as List? ?? const [])) {
        if (raw is Map) _runEvents(context, child, Map<String, dynamic>.from(raw), 'load');
      }
    });
  }

  void _toggleSidebar() {
    final shell = _interface(homeInterfaceId);
    if (shell['sidebarWidgetId'] == null) {
      notify('Configurez la barre latérale et la zone de contenu dans Propriétés → Interface.', 'error');
      return;
    }
    setState(() => sidebarCollapsed = !sidebarCollapsed);
  }

  Future<void> _runAction(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> widget) async {
    final action = Map<String, dynamic>.from((widget['buttonAction'] as Map?) ?? const {'type': 'none'});
    final type = action['type']?.toString() ?? 'none';
    final targetWidget = action['targetWidgetId']?.toString();
    final targetInterface = action['targetInterfaceId']?.toString();
    final navigationComponent = widget['componentId']?.toString() ?? '';
    if (navigationComponent == 'navigation.back') { _historyGo(-1); return; }
    if (navigationComponent == 'navigation.forward') { _historyGo(1); return; }
    if (navigationComponent == 'layout.clair.sombre') { setTheme('toggle'); return; }
    switch (type) {
      case 'data-command': {
        try {
          final command = action['command']?.toString() ?? action['commandName']?.toString() ?? '';
          if (command.isEmpty) throw ArgumentError('Le nom de commande BERKIOS est obligatoire.');
          final rawArgs = action['arguments'] ?? action['args'] ?? const <dynamic>[];
          if (rawArgs is! List) throw ArgumentError('Les arguments de la commande doivent être une liste.');
          final runtime = await _dataCommandRuntime;
          final result = await runtime.execute(command, List<dynamic>.from(rawArgs));
          final outputWidget = action['targetWidgetId']?.toString() ?? '';
          if (outputWidget.isNotEmpty && mounted) {
            setState(() => textOverrides[_key(iface['id'].toString(), outputWidget)] = result is String ? result : jsonEncode(result));
          }
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Commande « $command » exécutée.')));
        } catch (e) {
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Erreur commande BERKIOS : $e')));
        }
        break;
      }
      case 'module-call':
        await _runModuleCall(context, iface, action);
        break;
      case 'data-create':
      case 'data-read':
      case 'data-update':
      case 'data-delete':
        // Les actions CRUD déclenchées depuis un formulaire doivent appliquer
        // les règles UI avant toute écriture, pas uniquement le schéma du modèle.
        if (type == 'data-create' || type == 'data-update') {
          final formErrors = _validateInterface(iface);
          if (formErrors.isNotEmpty) {
            if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text(formErrors.take(4).join('\\n'))),
            );
            break;
          }
        }
        try {
          final modelId = action['modelId']?.toString() ?? '';
          if (modelId.isEmpty) throw StateError('modelId est obligatoire.');
          final recordId = action['recordId']?.toString() ?? '';
          if (type == 'data-create') { await _createRecord(modelId, _actionValues(action['values'], iface)); }
          else if (type == 'data-read') { final records = await _readRecords(modelId); final target = action['targetWidgetId']?.toString(); if (target != null && target.isNotEmpty) setState(() => textOverrides[_key(iface['id'].toString(), target)] = jsonEncode(records)); }
          else if (type == 'data-update') { if (recordId.isEmpty) throw StateError('recordId est obligatoire.'); await _updateRecord(modelId, recordId, _actionValues(action['values'], iface)); }
          else { if (recordId.isEmpty) throw StateError('recordId est obligatoire.'); await _deleteRecord(modelId, recordId); }
          if (type == 'data-read') {
            if (targetWidget != null && targetWidget.isNotEmpty) {
              Map<String, dynamic>? table;
              for (final raw in (iface['widgets'] as List? ?? const [])) { if (raw is Map && raw['id']?.toString() == targetWidget) { table = Map<String, dynamic>.from(raw); break; } }
              if (table != null && table['type'] == 'table') await _refreshTable(iface, table, modelId);
            }
          } else {
            await _refreshModelTables(modelId);
          }
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(type == 'data-create' ? 'Données enregistrées dans SQLite.' : type == 'data-read' ? 'Lecture SQLite terminée.' : type == 'data-update' ? 'Enregistrement mis à jour.' : 'Enregistrement supprimé.')));
        } catch (e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Erreur SQLite : $e'))); }
        break;
      case 'message': {
        // Message typé (langage .bk) : bandeau, ou fenêtre (modal, confirmation, saisie) puis action « oui » (onYes) / « non » (onNo).
        final message = action['message']?.toString() ?? widget['text']?.toString() ?? '';
        const kinds = <String>{'info', 'success', 'warning', 'error', 'confirm', 'ask'};
        final kind = kinds.contains(action['messageKind']?.toString()) ? action['messageKind'].toString() : 'info';
        final interactive = kind == 'confirm' || kind == 'ask';
        Future<void> branch(bool ok) async {
          final next = ok ? action['onYes'] : action['onNo'];
          if (next is Map) await _runAction(context, iface, <String, dynamic>{...widget, 'buttonAction': Map<String, dynamic>.from(next)});
        }
        if (!interactive && action['messageDisplay']?.toString() != 'modal') {
          notify(message, kind);
          await branch(true);
          break;
        }
        final lang = (project['primaryLanguage']?.toString() ?? 'fr').toLowerCase().split(RegExp('[-_]')).first;
        const titles = <String, Map<String, String>>{
          'fr': {'info': 'Information', 'success': 'Succès', 'warning': 'Avertissement', 'error': 'Erreur', 'confirm': 'Confirmation', 'ask': 'Saisie', 'ok': 'OK', 'yes': 'Oui', 'no': 'Non', 'validate': 'Valider', 'cancel': 'Annuler'},
          'en': {'info': 'Information', 'success': 'Success', 'warning': 'Warning', 'error': 'Error', 'confirm': 'Confirmation', 'ask': 'Input', 'ok': 'OK', 'yes': 'Yes', 'no': 'No', 'validate': 'Confirm', 'cancel': 'Cancel'},
          'es': {'info': 'Información', 'success': 'Éxito', 'warning': 'Advertencia', 'error': 'Error', 'confirm': 'Confirmación', 'ask': 'Entrada', 'ok': 'Aceptar', 'yes': 'Sí', 'no': 'No', 'validate': 'Validar', 'cancel': 'Cancelar'},
        };
        final words = titles[lang] ?? titles['en']!;
        final answer = await messageDialog(MessageDialogOptions(
          kind: kind,
          title: action['messageTitle']?.toString() ?? words[kind] ?? '',
          message: message,
          okLabel: action['okLabel']?.toString() ?? (kind == 'confirm' ? words['yes']! : (kind == 'ask' ? words['validate']! : words['ok']!)),
          cancelLabel: kind == 'confirm' ? (action['cancelLabel']?.toString() ?? words['no']!) : (kind == 'ask' ? (action['cancelLabel']?.toString() ?? words['cancel']!) : null),
          danger: action['danger'] == true,
          defaultValue: '',
        ));
        if (kind == 'ask' && answer.ok) {
          final answerTarget = action['responseTargetWidgetId']?.toString() ?? '';
          if (answerTarget.isNotEmpty) {
            _controller(_key(iface['id'].toString(), answerTarget)).text = answer.value;
            setState(() {});
          }
        }
        await branch(!interactive || answer.ok);
        break;
      }
      case 'show-widget':
      case 'hide-widget':
      case 'toggle-widget':
        if (targetWidget == null) break;
        final key = _key(iface['id'].toString(), targetWidget);
        setState(() => visibility[key] = type == 'show-widget' ? true : type == 'hide-widget' ? false : !(visibility[key] ?? true));
        break;
      case 'navigate-content':
        _navigateContent(targetInterface);
        break;
      case 'toggle-sidebar':
        _toggleSidebar();
        break;
      case 'open-interface':
        if (targetInterface == null || !interfaces.any((e) => e['id'].toString() == targetInterface)) break;
        final target = _interface(targetInterface);
        if (target['kind'] == 'modal') {
          await showDialog<void>(context: context, builder: (dialogContext) => Dialog(child: SizedBox(width: ((target['canvas'] as Map?)?['width'] as num?)?.toDouble() ?? 520, height: ((target['canvas'] as Map?)?['height'] as num?)?.toDouble() ?? 380, child: _canvas(dialogContext, target))));
        } else if (target['kind'] == 'drawer') {
          await showGeneralDialog<void>(context: context, barrierDismissible: true, barrierLabel: 'Fermer le panneau', pageBuilder: (dialogContext, a, b) => Align(alignment: Alignment.centerRight, child: Material(elevation: 12, child: SizedBox(width: ((target['canvas'] as Map?)?['width'] as num?)?.toDouble() ?? 380, height: double.infinity, child: _canvas(dialogContext, target)))));
        } else {
          _visitInterface(targetInterface);
        }
        break;
      case 'close-interface':
        if (Navigator.of(context).canPop()) { Navigator.of(context).pop(); } else { _goHome(); }
        break;
      case 'reset-form':
        for (final w in (iface['widgets'] as List? ?? const [])) {
          final map = Map<String, dynamic>.from(w as Map);
          if (map['type'] == 'input') _controller(_key(iface['id'].toString(), map['id'].toString())).clear();
          if (map['type'] == 'checkbox') checkboxValues[_key(iface['id'].toString(), map['id'].toString())] = false;
              if (map['type'] == 'switch') switchValues[_key(iface['id'].toString(), map['id'].toString())] = false;
              if (map['type'] == 'dropdown' || map['type'] == 'select') dropdownValues.remove(_key(iface['id'].toString(), map['id'].toString()));
              if (map['type'] == 'slider') sliderValues.remove(_key(iface['id'].toString(), map['id'].toString()));
        }
        setState(() {});
        break;
      case 'submit-form':
        final errors = _validateInterface(iface);
        if (errors.isNotEmpty) {
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errors.take(4).join('\\n'))));
          break;
        }
        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Formulaire valide et soumis.')));
        await _runEvents(context, iface, widget, 'submit');
        break;
      case 'api-request':
        try {
          final url = Uri.parse(_resolveTemplate(action['apiUrl']?.toString() ?? '', iface, urlValues: true));
          final client = HttpClient();
          final request = await client.openUrl(action['apiMethod']?.toString() ?? 'GET', url);
          request.headers.set(HttpHeaders.acceptHeader, 'application/json');
          final rawBody = action['apiBody']?.toString();
          final body = rawBody == null ? null : _resolveTemplate(rawBody, iface);
          if (body != null && body.isNotEmpty) { request.headers.contentType = ContentType.json; request.write(body); }
          final response = await request.close();
          final responseText = await response.transform(utf8.decoder).join();
          client.close();
          final responseTarget = action['responseTargetWidgetId']?.toString();
          if (responseTarget != null && responseTarget.isNotEmpty) {
            setState(() => textOverrides[_key(iface['id'].toString(), responseTarget)] = responseText);
          }
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('API \${response.statusCode}: \${responseText.isEmpty ? 'requête terminée' : responseText.substring(0, responseText.length > 180 ? 180 : responseText.length)}')));
        } catch (e) {
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Erreur API : $e')));
        }
        break;
      case 'excel-read':
      case 'excel-write':
        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Les actions Excel nécessitent une intégration spécifique à la plateforme et ne sont pas disponibles dans cette application Flutter autonome.')));
        break;
      case 'none':
      default:
        break;
    }
  }
}
`;
}


const PNG_SIGNATURE = "89504e470d0a1a0a";
const isPng = (bytes) => bytes.length > 24 && bytes.toString("hex", 0, 8) === PNG_SIGNATURE;
const DEFAULT_ICON_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "assets", "default_app_icon.png");

/** Retourne le plus grand flux PNG contenu dans un fichier ICO (null si l'ICO ne contient que des bitmaps BMP). */
function pngFromIco(ico) {
  if (ico.length < 22 || ico.readUInt16LE(0) !== 0 || ico.readUInt16LE(2) !== 1) return null;
  let best = null;
  for (let i = 0, count = ico.readUInt16LE(4); i < count; i++) {
    const at = 6 + i * 16;
    if (at + 16 > ico.length) break;
    const size = ico.readUInt32LE(at + 8), offset = ico.readUInt32LE(at + 12);
    if (offset + size > ico.length) continue;
    const data = ico.subarray(offset, offset + size);
    if (isPng(data) && (!best || data.readUInt32BE(16) > best.readUInt32BE(16))) best = data;
  }
  return best;
}

function icoFromPng(png) {
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  const entry = Buffer.alloc(16);
  entry[0] = width >= 256 ? 0 : width;
  entry[1] = height >= 256 ? 0 : height;
  entry.writeUInt16LE(1, 4); entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8); entry.writeUInt32LE(22, 12);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
  return Buffer.concat([header, entry, png]);
}

/**
 * Détermine l'icône de l'application : celle du projet si elle est exploitable, sinon le logo BERKIOS GRAPHIC.
 * Retourne toujours un PNG (Android, Web) et un ICO (Windows) ; `source` vaut "user" ou "default".
 */
export async function resolveAppIcon(project) {
  const raw = typeof project?.icon === "string" ? project.icon : "";
  const match = raw.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\r\n]+)$/i);
  let note = raw ? "Icône du projet illisible : logo BERKIOS GRAPHIC utilisé." : "Aucune icône définie dans le projet : logo BERKIOS GRAPHIC utilisé.";
  let userIco = null;
  if (match) {
    const mime = match[1].toLowerCase();
    const bytes = Buffer.from(match[2].replace(/\s/g, ""), "base64");
    if (mime === "image/png" && isPng(bytes)) return { source: "user", png: bytes, ico: icoFromPng(bytes), note: null };
    if (/^image\/(x-icon|vnd\.microsoft\.icon|ico)$/.test(mime) && bytes.length >= 6 && bytes.readUInt16LE(0) === 0 && bytes.readUInt16LE(2) === 1) {
      const inner = pngFromIco(bytes);
      if (inner) return { source: "user", png: inner, ico: bytes, note: null };
      userIco = bytes;
      note = "Icône ICO sans image PNG : utilisée pour Windows ; logo BERKIOS GRAPHIC pour Android et Web. Réimportez un PNG pour tous les appareils.";
    } else if (mime !== "image/png") {
      note = `Format d'icône « ${mime} » non converti : logo BERKIOS GRAPHIC utilisé. Réimportez l'icône depuis le Studio (conversion PNG).`;
    }
  }
  const png = await readFile(DEFAULT_ICON_FILE);
  return { source: userIco ? "user-ico" : "default", png, ico: userIco ?? icoFromPng(png), note };
}

/** Écrit l'icône dans tous les emplacements lus par Flutter : assets, runner Windows, icônes Web. */
async function writeAppIcons(project, outputDir) {
  const icon = await resolveAppIcon(project);
  await mkdir(path.join(outputDir, "assets"), { recursive: true });
  await writeFile(path.join(outputDir, "assets", "app_icon.png"), icon.png);
  const resources = path.join(outputDir, "windows", "runner", "resources");
  await mkdir(resources, { recursive: true });
  await writeFile(path.join(resources, "app_icon.ico"), icon.ico);
  if (existsSync(path.join(outputDir, "web"))) {
    await mkdir(path.join(outputDir, "web", "icons"), { recursive: true });
    await writeFile(path.join(outputDir, "web", "favicon.png"), icon.png);
    for (const name of ["Icon-192.png", "Icon-512.png", "Icon-maskable-192.png", "Icon-maskable-512.png"]) await writeFile(path.join(outputDir, "web", "icons", name), icon.png);
  }
  return { source: icon.source, note: icon.note };
}

/**
 * Décode et matérialise les ressources d'icônes embarquées par un paquet .berkios.
 * Les chemins sont strictement relatifs et ne peuvent pas sortir du dossier assets.
 */
async function prepareBundledIconResources(resources, outputDir) {
  if (resources == null) return { assetEntries: [], fontEntries: [], iconCases: [], needsSvg: false };
  if (resources.schemaVersion !== 1 || !Array.isArray(resources.iconLibraries)) throw new Error("Ressources d'icônes embarquées invalides.");
  const assetEntries = new Set();
  const fontEntries = [];
  const iconCases = [];
  let needsSvg = false;
  const safePart = (value) => /^[a-zA-Z0-9_-]+$/.test(String(value)) && !String(value).includes("..");
  for (const library of resources.iconLibraries) {
    if (!library || !safePart(library.id) || !Array.isArray(library.assets)) throw new Error("Identifiant ou liste de ressources de bibliothèque invalide.");
    const assetMap = new Map();
    for (const asset of library.assets) {
      const relative = String(asset.path || "");
      if (!relative || relative.startsWith("/") || relative.includes("\\") || relative.split("/").some((p) => !p || p === "." || p === "..")) throw new Error(`Chemin de ressource invalide : ${relative}`);
      if (!/^[A-Za-z0-9._/-]+$/.test(relative)) throw new Error(`Caractères non autorisés dans le chemin de ressource : ${relative}`);
      if (typeof asset.base64 !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(asset.base64)) throw new Error(`Contenu Base64 invalide : ${relative}`);
      const bytes = Buffer.from(asset.base64, "base64");
      const outputRelative = `assets/icon_libraries/${library.id}/${relative}`;
      const outputPath = path.resolve(outputDir, outputRelative);
      const assetRoot = path.resolve(outputDir, "assets", "icon_libraries", library.id) + path.sep;
      if (!outputPath.startsWith(assetRoot)) throw new Error(`Chemin de sortie interdit : ${relative}`);
      await mkdir(path.dirname(outputPath), { recursive: true });
      await writeFile(outputPath, bytes);
      assetMap.set(relative, { outputRelative: outputRelative.replace(/\\/g, "/"), mimeType: String(asset.mimeType || "application/octet-stream") });
      assetEntries.add(outputRelative.replace(/\\/g, "/"));
    }
    const manifestAsset = [...assetMap.entries()].find(([name]) => name === "icons.json" || name.endsWith("/icons.json"));
    let icons = [];
    if (manifestAsset) {
      try { const parsed = JSON.parse((await readFile(path.join(outputDir, manifestAsset[1].outputRelative), "utf8"))); icons = Array.isArray(parsed) ? parsed : Array.isArray(parsed.icons) ? parsed.icons : []; }
      catch { throw new Error(`Le fichier d'icônes de la bibliothèque « ${library.id} » est invalide.`); }
    }
    const fontAssetPath = typeof library.asset === "string" ? library.asset : "";
    const fontFile = fontAssetPath ? assetMap.get(fontAssetPath) : null;
    if (library.format === "font" && library.fontFamily && fontFile) {
      fontEntries.push({ family: String(library.fontFamily), asset: fontFile.outputRelative });
    }
    for (const icon of icons) {
      if (!icon || typeof icon.name !== "string" || !/^[a-zA-Z0-9_-]+$/.test(icon.name)) continue;
      const key = `bg:library:${library.id}/${icon.name}`;
      if (icon.asset && assetMap.has(icon.asset)) {
        const found = assetMap.get(icon.asset);
        if (/\.svg$/i.test(icon.asset) || /image\/svg\+xml/i.test(found.mimeType)) {
          needsSvg = true;
          iconCases.push([key, `SvgPicture.asset(${dart(found.outputRelative)}, width: 18, height: 18, colorFilter: ColorFilter.mode(color, BlendMode.srcIn))`]);
        } else if (/^image\//i.test(found.mimeType) || /\.(png|jpe?g|webp|gif)$/i.test(icon.asset)) {
          iconCases.push([key, `Image.asset(${dart(found.outputRelative)}, width: 18, height: 18, color: color, errorBuilder: (_, __, ___) => const SizedBox.shrink())`]);
        }
      } else if (library.format === "font" && library.fontFamily && Number.isInteger(icon.unicodeCodepoint) && icon.unicodeCodepoint >= 0 && icon.unicodeCodepoint <= 0x10ffff && fontFile) {
        iconCases.push([key, `IconData(${icon.unicodeCodepoint}, fontFamily: ${dart(String(library.fontFamily))})`]);
      }
    }
  }
  return { assetEntries: [...assetEntries].sort(), fontEntries, iconCases, needsSvg };
}

const PROGRESS_STYLE_NAMES = ["linear", "striped", "playstore", "segments", "dots", "steps", "battery", "circular", "snake", "clock", "gauge", "wave"];
// Même défaut que studio/src/model/progress-styles.ts (defaultProgressStyleFor) : « circulaire » et « jauge » sont des barres pré-stylées.
function normalizeProgressStyleName(value, componentId) {
  const v = String(value || "").trim().toLowerCase();
  if (PROGRESS_STYLE_NAMES.includes(v)) return v;
  return componentId === "layout.circularprogress" ? "circular" : componentId === "layout.gaugechart" ? "gauge" : "linear";
}

// Flutter refuse un pubspec.yaml qui déclare deux fois le même paquet (« Duplicate mapping key »).
// Une extension peut redéclarer un paquet du socle : sa contrainte, écrite en dernier, est conservée.
export function dedupePubspecDependencies(pubspec) {
  const pattern = /^(dependencies:\n)((?:[ \t]+.*\n)+)/m;
  return pubspec.replace(pattern, (_, header, body) => {
    const entries = new Map();
    for (const block of body.split(/^(?=  \S)/m).filter(Boolean)) entries.set(block.slice(2, block.indexOf(":")), block);
    return header + [...entries.values()].join("");
  });
}

export async function generateFlutterProject(project, outputDir, bundledResources = null, options = {}) {
  project = await embedProjectImages(project);
  const analysis = analyzeProject(project);
  if (!analysis.ok) throw Object.assign(new Error(analysis.errors.join(" ")), { code: "PROJECT_VALIDATION_FAILED", details: analysis });
  await mkdir(path.join(outputDir, "lib"), { recursive: true });
  const appId = safeName(project.name);
  const extensionRegistry = await loadExtensionRegistry();
  const resolvedExtensions = resolveProjectExtensions(project, extensionRegistry, "flutter");
  const bundled = await prepareBundledIconResources(bundledResources, outputDir);
  if (project.runApp) {
    // Service cloud ExcelPro : adresse et identifiant de l'application publiée (le VBA est exécuté là-bas, tel quel).
    await mkdir(path.join(outputDir, "assets"), { recursive: true });
    await writeFile(path.join(outputDir, "assets", "runapp_config.json"), JSON.stringify({ cloudUrl: options.runtime?.cloudUrl || "https://excelpro-api.berkios.online", appId: options.runtime?.appId || "" }, null, 2));
    if (!bundled.assetEntries.includes("assets/runapp_config.json")) bundled.assetEntries.push("assets/runapp_config.json");
  }
  let main = multiInterfaceDart(project, bundled.iconCases);
  if (bundled.needsSvg) main = main.replace("import 'package:flutter/material.dart';", "import 'package:flutter/material.dart';\nimport 'package:flutter_svg/flutter_svg.dart';");
  const extensionSources = [];
  const extensionAdapterFiles = [];
  const extensionImports = new Set();
  const rendererCases = [];
  for (const extension of resolvedExtensions.extensions) {
    const cfg = extension.targets.flutter || {};
    for (const importPath of (cfg.dartImports || [])) extensionImports.add(importPath);
    if (cfg.dartAdapterFile) {
      const extensionRoot = path.resolve(extensionDirectory(extension.id));
      const adapterPath = path.resolve(extensionRoot, cfg.dartAdapterFile);
      if (!adapterPath.startsWith(extensionRoot + path.sep)) throw new Error(`Chemin d'adaptateur invalide pour ${extension.id}`);
      const adapterBytes = await readFile(adapterPath);
      extensionSources.push(adapterBytes.toString("utf8"));
      extensionAdapterFiles.push({ extensionId: extension.id, relativePath: cfg.dartAdapterFile.replace(/\\/g, "/"), bytes: adapterBytes });
    }
    for (const renderer of (cfg.renderers || [])) {
      for (const widgetType of renderer.widgetTypes || []) {
        rendererCases.push(`      case ${dart(widgetType)}:\n        content = ${renderer.host ? `${renderer.constructor}(key: ValueKey(key), config: Map<String, dynamic>.from(w), host: _berkiosHost(context, iface, w))` : `const ${renderer.constructor}()`};\n        break;`);
      }
    }
  }
  if (rendererCases.length) main = main.replace('      // BERKIOS_EXTENSION_RENDERERS', rendererCases.join("\n"));
  else main = main.replace('      // BERKIOS_EXTENSION_RENDERERS\n', '');
  if (extensionImports.size) {
    const imports = [...extensionImports].map(value => {
      const m = EXTENSION_IMPORT_RE.exec(value);
      if (!m) throw new Error(`Import Dart d'extension invalide : ${value}`);
      return `import ${dart(m[1])}${m[2] ? " " + m[2].replace(/\s+/g, " ") : ""};`;
    }).join("\n") + "\n";
    main = main.replace("import 'package:flutter/services.dart';\n", "import 'package:flutter/services.dart';\n" + imports);
  }
  if (extensionSources.length) main = main.replace('const String _berkiosProjectJson =', extensionSources.join("\n\n") + "\n\nconst String _berkiosProjectJson =");
  // file_picker est aussi utilisé par le runtime de base : si une extension exige une
  // version différente, la contrainte de l'extension devient l'unique contrainte YAML.
  const extensionDependencies = Object.entries(resolvedExtensions.dependencies)
    .filter(([name]) => name !== "file_picker")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, version]) => `\n  ${name}: ${version}`).join("");
  const filePickerConstraint = resolvedExtensions.dependencies.file_picker || "^8.1.7";
  const hasAndroidPngIcon = true; // toujours une icône : celle du projet ou le logo BERKIOS GRAPHIC
  for (const entry of await copyProjectAssets(outputDir, project.assetsDir)) if (!bundled.assetEntries.includes(entry)) bundled.assetEntries.push(entry);
  const pubspec = `name: ${appId}\ndescription: ${JSON.stringify(String(project.description || "Application générée par BERKIOS BRIDGE").replace(/[\r\n]+/g, " ").trim())}\npublish_to: none\nversion: ${String(project.appVersion || "1.0.0").replace(/[^0-9.+-]/g, "")}\nenvironment:\n  sdk: '>=3.3.0 <4.0.0'\ndependencies:\n  flutter:\n    sdk: flutter\n  cupertino_icons: ^1.0.8\n  sqflite: ^2.4.2\n  sqflite_common_ffi: ^2.3.6\n  path: ^1.9.1\n  path_provider: ^2.1.5\n  pdf: ^3.11.1\n  printing: ^5.13.1\n  flutter_tts: ^4.2.0\n  window_manager: ^0.5.1
  file_picker: ${filePickerConstraint}
  image_picker: ^1.1.2
  audioplayers: ^6.1.0
  record: ^5.2.1
  image: ^4.5.4
  battery_plus: ^6.2.1
  url_launcher: ^6.3.1\n  http: ^1.2.2\n  crypto: ^3.0.3${bundled.needsSvg ? "\n  flutter_svg: ^2.0.17" : ""}${extensionDependencies}\ndev_dependencies:\n  flutter_test:\n    sdk: flutter\n  flutter_lints: ^5.0.0${hasAndroidPngIcon ? "\n  flutter_launcher_icons: ^0.14.3" : ""}\n${hasAndroidPngIcon ? "flutter_launcher_icons:\n  android: true\n  image_path: assets/app_icon.png\n  min_sdk_android: 21\n" : ""}flutter:\n  uses-material-design: true\n${bundled.assetEntries.length ? `  assets:\n${bundled.assetEntries.map((entry) => `    - ${entry}\n`).join("")}` : ""}${bundled.fontEntries.length ? `  fonts:\n${bundled.fontEntries.map((font) => `    - family: ${JSON.stringify(font.family)}\n      fonts:\n        - asset: ${font.asset}\n`).join("")}` : ""}` + "dependency_overrides:\n  record_linux: ^1.3.1\n";
  await writeFile(path.join(outputDir, "lib", "main.dart"), main, "utf8");
  await copyFile(path.join(path.dirname(fileURLToPath(import.meta.url)), "runtime", "berkios_script.dart"), path.join(outputDir, "lib", "berkios_script.dart"));
  await copyFile(path.join(path.dirname(fileURLToPath(import.meta.url)), "adaptator", "berkios_adaptator.dart"), path.join(outputDir, "lib", "berkios_adaptator.dart"));
  // BERKIOS PYTHON ENGINE 1.4 : intégration Android/Web automatique et ressources de runtime.
  const python13Root = path.join(path.dirname(fileURLToPath(import.meta.url)), "templates", "python-engine-1.4");
  await copyFile(path.join(python13Root, "android", "berkios_python_android.dart"), path.join(outputDir, "lib", "berkios_python_android.dart"));
  await copyFile(path.join(python13Root, "web", "berkios_python_web.dart"), path.join(outputDir, "lib", "berkios_python_web.dart"));
  await copyFile(path.join(python13Root, "web", "berkios_python_stub.dart"), path.join(outputDir, "lib", "berkios_python_stub.dart"));
  await mkdir(path.join(outputDir, "web"), { recursive: true });
  await copyFile(path.join(python13Root, "web", "berkios_python_runtime.js"), path.join(outputDir, "web", "berkios_python_runtime.js"));
  const androidPythonDir = path.join(outputDir, "android", "app", "src", "main", "python");
  await mkdir(androidPythonDir, { recursive: true });
  await copyFile(path.join(python13Root, "android", "app", "src", "main", "python", "berkios_runtime.py"), path.join(androidPythonDir, "berkios_runtime.py"));
  await copyFile(path.join(python13Root, "android", "chaquopy.gradle.kts.fragment"), path.join(outputDir, "android", "berkios-chaquopy.gradle.kts.fragment"));
  await copyFile(path.join(python13Root, "android", "MainActivity.python-channel.kt.fragment"), path.join(outputDir, "android", "MainActivity.python-channel.kt.fragment"));
  await copyFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "RELEASE_NOTES_v0.7.334-python-engine-1.4.md"), path.join(outputDir, "RELEASE_NOTES_v0.7.334-python-engine-1.4.md"));
  await copyFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "BERKIOS_PYTHON_ENGINE_1_4_AUTOMATIC_INTEGRATION.md"), path.join(outputDir, "BERKIOS_PYTHON_ENGINE_1_4_AUTOMATIC_INTEGRATION.md"));
  await copyFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "RELEASE_NOTES_v0.7.336-python-print-ui.md"), path.join(outputDir, "RELEASE_NOTES_v0.7.336-python-print-ui.md"));
  await copyFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "runtime_flutter", "lib", "data_command_runtime.dart"), path.join(outputDir, "lib", "data_command_runtime.dart"));
  await copyFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "runtime_flutter", "lib", "passo_local_runtime.dart"), path.join(outputDir, "lib", "passo_local_runtime.dart"));
  // Classeur Excel embarqué : magasin de cellules, moteur de formules et hôte de commandes « Classeur » (v0.7.262).
  for (const dartFile of ["berkios_pdf.dart", "berkios_runapp.dart", "berkios_app_host.dart", "berkios_workbook.dart", "berkios_formula_values.dart", "berkios_formula_parser.dart", "berkios_formula_functions.dart", "berkios_formula_engine.dart", "berkios_excel_host.dart", "berkios_sheet_pdf.dart", "berkios_datatable.dart", "berkios_progress.dart", "berkios_builder.dart", "berkios_rest_api.dart", "berkios_rest_server.dart"]) {
    await copyFile(path.join(path.dirname(fileURLToPath(import.meta.url)), "runtime", dartFile), path.join(outputDir, "lib", dartFile));
  }
  await writeFile(path.join(outputDir, "pubspec.yaml"), dedupePubspecDependencies(pubspec), "utf8");
  const extensionLock = {
    format: "berkios-lock/1",
    generator: DISTRIBUTION_VERSION,
    target: "flutter",
    extensions: resolvedExtensions.extensions.map(extension => {
      const manifestPath = path.join(extensionDirectory(extension.id), "berkios-extension.json");
      const manifestBytes = readFileSync(manifestPath);
      return { id: extension.id, version: extension.version, sha256: createHash("sha256").update(manifestBytes).digest("hex") };
    }),
    dependencies: resolvedExtensions.dependencies,
    files: extensionAdapterFiles.map(file => ({ path: `berkios-extensions/${file.extensionId}/${file.relativePath}`, sha256: createHash("sha256").update(file.bytes).digest("hex") })).sort((a, b) => a.path.localeCompare(b.path)),
  };
  await writeFile(path.join(outputDir, "berkios.lock"), `${JSON.stringify(extensionLock, null, 2)}\n`, "utf8");
  // Embarque les adaptateurs utilisés et verrouille leurs empreintes, pas seulement celles des manifestes.
  for (const file of extensionAdapterFiles) {
    const adapterOutput = path.join(outputDir, "berkios-extensions", file.extensionId, file.relativePath);
    await mkdir(path.dirname(adapterOutput), { recursive: true });
    await writeFile(adapterOutput, file.bytes);
  }
  // Embarque les manifestes exacts dont les empreintes figurent dans berkios.lock.
  // Le projet généré peut ainsi vérifier son verrou même si l'extension n'est plus installée sur le poste.
  for (const extension of resolvedExtensions.extensions) {
    const manifestPath = path.join(extensionDirectory(extension.id), "berkios-extension.json");
    const manifestBytes = readFileSync(manifestPath);
    const manifestOutput = path.join(outputDir, "berkios-extensions", extension.id, "berkios-extension.json");
    await mkdir(path.dirname(manifestOutput), { recursive: true });
    await writeFile(manifestOutput, manifestBytes);
  }
  await copyFile(path.join(path.dirname(fileURLToPath(import.meta.url)), "runtime", "verify-berkios-lock.mjs"), path.join(outputDir, "verify-berkios-lock.mjs"));
  const appIcon = await writeAppIcons(project, outputDir);
  await writeFile(path.join(outputDir, "README.md"), `# ${project.name}\n\nProjet Flutter généré par BERKIOS GRAPHIC v${DISTRIBUTION_VERSION}.\n\n## Démarrage\n\nPrérequis : Flutter stable installé et configuré (` + "`flutter doctor`" + `). Les icônes Material sont incluses par Flutter (uses-material-design: true) et les icônes Cupertino via cupertino_icons.\n\n\`\`\`sh\nflutter pub get\nflutter run -d windows\n\`\`\`\n\nLa première résolution crée \`pubspec.lock\`. Les scripts de compilation le respectent ensuite avec \`flutter pub get --enforce-lockfile\` et échouent si les contraintes ont changé. Pour mettre à jour volontairement les dépendances, lancez update-dependencies.bat sous Windows ou ./update-dependencies.sh sous macOS/Linux. Testez ensuite le projet. Ne supprimez pas pubspec.lock pour une compilation ordinaire.\n\nPour compiler Windows : \`flutter build windows --release\` (nécessite les outils C++ de Visual Studio).\n\n## Analyse BERKIOS\n\n- Schéma : ${project.schemaVersion}\n- Mode : ${project.mode || "standalone"}\n- Composants analysés : ${analysis.summary.widgetCount}\n- Générateur : ${analysis.summary.generator}\n- Cibles déclarées : ${(project.targets || []).join(", ")}\n\n${[...analysis.warnings, ...(appIcon.note ? [appIcon.note] : [])].map(w => "- ⚠️ " + w).join("\n")}\n\n${GENERATED_README_RUNTIME_NOTE}\n`);
  await writeFile(path.join(outputDir, "build-windows.bat"), `@echo off
setlocal EnableExtensions
cd /d "%~dp0"
echo [1/4] Verification des outils...
where flutter >nul 2>nul || (echo ERREUR : Flutter introuvable dans PATH. & exit /b 1)
where node >nul 2>nul || (echo ERREUR : Node.js introuvable dans PATH. & exit /b 1)
echo [2/4] Verification du registre BERKIOS...
node "%~dp0\\verify-berkios-lock.mjs" || exit /b 1
echo [3/4] Recuperation des dependances Flutter...
if exist "pubspec.lock" (call flutter pub get --enforce-lockfile) else (call flutter pub get)
if errorlevel 1 exit /b 1
echo [4/4] Compilation Windows Release...
call flutter build windows --release
if errorlevel 1 exit /b 1
if not exist "%CD%\\build\\windows\\x64\\runner\\Release\\${appId}.exe" (echo ERREUR : executable Flutter absent. & exit /b 1)
if not exist "%~dp0\\build-installer.mjs" (echo ERREUR : build-installer.mjs absent. Regenerez le projet avec une version corrigee de BERKIOS GRAPHIC. & exit /b 1)
echo Creation de l'installateur BERKIOS SETUP...
node "%~dp0\\build-installer.mjs" --project "%CD%" --name "${String(project.name).replace(/["%&|<>^]/g, "")}" --version "${String(project.appVersion || "1.0.0").replace(/[^0-9.+-]/g, "")}" --id "${appId}"
if errorlevel 1 (echo ERREUR : la compilation de l'installateur a echoue. & exit /b 1)
echo Termine. Le dossier build\\installer contient le Setup.exe.
`, "utf8");
  await writeFile(path.join(outputDir, "build-windows.sh"), `#!/usr/bin/env sh\nset -eu\ncommand -v node >/dev/null 2>&1 || { echo "Node.js est requis pour vérifier berkios.lock." >&2; exit 1; }\nnode "$(dirname "$0")/verify-berkios-lock.mjs"\ncommand -v flutter >/dev/null 2>&1 || { echo "Flutter introuvable. Installez Flutter et configurez PATH." >&2; exit 1; }\nif [ -f pubspec.lock ]; then flutter pub get --enforce-lockfile; else flutter pub get; fi\nflutter build windows --release\nprintf 'Build terminé. Voir build/windows/x64/runner/Release\n'\n`);
  await writeFile(path.join(outputDir, "build-installer.bat"), `@echo off
setlocal EnableExtensions
cd /d "%~dp0"
where node >nul 2>nul || (echo ERREUR : Node.js requis pour verifier berkios.lock. & exit /b 1)
node "%~dp0\\verify-berkios-lock.mjs" || exit /b 1
if not exist "%CD%\\build\\windows\\x64\\runner\\Release\\${appId}.exe" (
  echo Application compilee introuvable : lancement du build Flutter...
  where flutter >nul 2>nul || (echo ERREUR : Flutter introuvable dans PATH. & exit /b 1)
  if exist "pubspec.lock" (call flutter pub get --enforce-lockfile) else (call flutter pub get)
  if errorlevel 1 exit /b 1
  call flutter build windows --release || exit /b 1
)
if not exist "%~dp0\\build-installer.mjs" (echo ERREUR : build-installer.mjs absent. Regenerez le projet depuis BERKIOS GRAPHIC mis a jour. & exit /b 1)
echo Creation de l'installateur BERKIOS SETUP...
node "%~dp0\\build-installer.mjs" --project "%CD%" --name "${String(project.name).replace(/["%&|<>^]/g, "")}" --version "${String(project.appVersion || "1.0.0").replace(/[^0-9.+-]/g, "")}" --id "${appId}"
if errorlevel 1 (echo ERREUR : la creation du Setup.exe a echoue. & exit /b 1)
echo Termine. Verifiez le dossier build\\installer.
`, "utf8");
  await writeFile(path.join(outputDir, "build-android.bat"), `@echo off
setlocal EnableExtensions
cd /d "%~dp0"
where flutter >nul 2>nul || (echo ERREUR : Flutter introuvable dans PATH. & exit /b 1)
where node >nul 2>nul || (echo ERREUR : Node.js requis pour verifier berkios.lock. & exit /b 1)
node "%~dp0\\verify-berkios-lock.mjs" || exit /b 1
echo [1/3] Verification des dependances verrouillees...
if exist "pubspec.lock" (call flutter pub get --enforce-lockfile) else (call flutter pub get)
if errorlevel 1 exit /b 1
if exist "assets\app_icon.png" (
  echo [2/3] Generation des icones Android...
  call dart run flutter_launcher_icons || exit /b 1
) else echo [2/3] Aucune icone PNG personnalisee : icone Flutter par defaut.
if /I "%~1"=="aab" (
  echo [3/3] Compilation Android App Bundle (AAB)...
  call flutter build appbundle --release || exit /b 1
  echo SUCCES : build\app\outputs\bundle\release\app-release.aab
) else (
  echo [3/3] Compilation Android APK...
  call flutter build apk --release || exit /b 1
  echo SUCCES : build\app\outputs\flutter-apk\app-release.apk
)
`, "utf8");
  await writeFile(path.join(outputDir, "update-dependencies.bat"), `@echo off
setlocal EnableExtensions
cd /d "%~dp0"
where flutter >nul 2>nul || (echo ERREUR : Flutter introuvable dans PATH. & exit /b 1)
echo ATTENTION : cette operation met volontairement a jour les versions verrouillees.
choice /M "Continuer et modifier pubspec.lock"
if errorlevel 2 exit /b 0
call flutter pub upgrade
if errorlevel 1 exit /b 1
echo Dependances mises a jour. Verifiez les tests avant de distribuer le projet.
`, "utf8");
  await writeFile(path.join(outputDir, "update-dependencies.sh"), `#!/usr/bin/env sh\nset -eu\ncommand -v flutter >/dev/null 2>&1 || { echo "Flutter introuvable. Installez Flutter et configurez PATH." >&2; exit 1; }\nprintf '%s\n' 'ATTENTION : cette opération met volontairement à jour les versions verrouillées.'\nprintf '%s' 'Continuer ? [y/N] '\nread answer\ncase "$answer" in y|Y|yes|YES|o|O|oui|OUI) ;; *) echo 'Annulé.'; exit 0 ;; esac\nflutter pub upgrade\nprintf '%s\n' 'Dépendances mises à jour. Vérifiez les tests avant de distribuer le projet.'\n`, "utf8");
  return { analysis, appId, appIcon, generator: analysis.summary.generator, sourceFiles: ["windows/", "android/", "lib/main.dart", "lib/berkios_script.dart", "lib/berkios_app_host.dart", "lib/berkios_excel_host.dart", "lib/berkios_sheet_pdf.dart", "lib/berkios_datatable.dart", "lib/berkios_builder.dart", "lib/berkios_workbook.dart", "lib/berkios_rest_api.dart", "lib/berkios_rest_server.dart", "pubspec.yaml", "pubspec.lock (créé lors de la première résolution)", "berkios.lock", "berkios-extensions/", "verify-berkios-lock.mjs", "build-windows.bat", "build-windows.sh", "build-installer.bat", "build-android.bat", "update-dependencies.bat", "update-dependencies.sh"] };
}
