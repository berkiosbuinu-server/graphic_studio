import { createEmptyProject, syncActiveInterface, type BerkiosProject } from "./model/project.ts";
import { generateInterfaces } from "./excel-interfaces.mjs";
import { parseUserForm, type ParsedUserForm } from "../../excel_engine/src/userform-parser.mjs";
// Import direct du projet VBA (sans Excel ni export manuel) : modules, designers UserForm MS-OFORMS et entrée de démarrage.
import { readVbaProject } from "../../excel_engine/src/vba-project-reader.mjs";
import { decodeBinaryUserForms } from "../../excel_engine/src/userform-binary-import.mjs";
import { detectWorkbookStartup } from "../../excel_engine/src/workbook-startup.mjs";
// Traducteur unique partagé avec excel_engine : une fonction n'est reconnue que si le runtime sait l'exécuter.
import { translateFormula } from "../../excel_engine/src/formula-translator.mjs";
import { extractProcedureBodies } from "../../excel_engine/src/workbook-startup.mjs";
import { bindRuntimeMacros } from "../../excel_engine/src/runtime-macro-binding.mjs";
// Géométrie réelle des feuilles, styles du paquet et cibles des macros de boutons (modules purs, sans dépendance Node).
import { createAxes, anchorToRect, parseSheetGeometry, parseThemePalette, textStyleToWidgetStyle, resolveMacroTarget, normalizeNavigationMode } from "../../excel_engine/src/sheet-layout.mjs";
import { parseStyles, applyPackageStyles, attachPackageStyles } from "../../excel_engine/src/sheet-styles.mjs";

export type ExcelNavigationChoice = "auto" | "manual";
export interface ExcelBrowserImportOptions { navigation?: ExcelNavigationChoice }
type SheetLayoutInfo = { axes: ReturnType<typeof createAxes>; hasDrawings: boolean; width: number; height: number; reservedTop: number };

type SheetJsCell = { v?: unknown; f?: string; t?: string; z?: string };
type SheetJsSheet = Record<string, SheetJsCell | unknown> & { "!ref"?: string; "!merges"?: unknown[] };
type SheetJsWorkbook = { SheetNames: string[]; Sheets: Record<string, SheetJsSheet>; Workbook?: { CalcPr?: { calcMode?: string }; Names?: Array<{ Name?: string; Ref?: string; Sheet?: number }>; Sheets?: Array<{ name?: string; Hidden?: number }> }; vbaraw?: unknown; files?: Record<string, { content?: Uint8Array | ArrayBuffer | string }> };
type SheetJsApi = { read(data: ArrayBuffer, options: Record<string, unknown>): SheetJsWorkbook; utils: { decode_range(ref: string): { s: { r: number; c: number }; e: { r: number; c: number } }; encode_range(range: unknown): string } };
declare global { interface Window { XLSX?: SheetJsApi } }

const columnName = (n: number): string => { let out = ""; while (n > 0) { const r = (n - 1) % 26; out = String.fromCharCode(65 + r) + out; n = Math.floor((n - 1) / 26); } return out; };
/** `wb.vbaraw` / contenu d'un fichier du paquet : selon la version de SheetJS, Uint8Array, ArrayBuffer ou tableau d'octets. */
function toUint8(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (Array.isArray(value) && value.length) return Uint8Array.from(value as number[]);
  return null;
}
/**
 * RunApp : le VBA n'est PAS traduit. On conserve la source telle quelle et on se contente de l'inventorier
 * (procédures, événements) ; l'exécution est assurée par le runtime RunApp (excelpro-runner / berkios-excel-runtime).
 */
function translateVbaBrowser(source: string, sourceName: string) {
  const diagnostics: Array<{ code: string; line: number; message: string; source: string }> = [];
  const events: Array<{ name: string; type: string; sourceLine: number; status: string }> = [];
  const eventType = (name: string) => /^Workbook_Open$/i.test(name) ? "application.start" : /^Worksheet_Change$/i.test(name) ? "sheet.change" : /^[A-Za-z_]\w*_Click$/i.test(name) ? "ui.click" : /^[A-Za-z_]\w*_Change$/i.test(name) ? "ui.change" : "";
  source.replace(/\r\n?/g, "\n").split("\n").forEach((raw, index) => {
    const m = /^\s*(?:(?:Public|Private|Friend|Static)\s+)?(?:Sub|Function)\s+([A-Za-z_]\w*)/i.exec(raw);
    const type = m ? eventType(m[1]) : "";
    if (m && type) events.push({ name: m[1], type, sourceLine: index + 1, status: "runapp" });
  });
  return { sourceName, source, berkios: "", status: "preserved-runapp", dialect: "vba-original", procedures: (source.match(/\b(?:Sub|Function)\s+[A-Za-z_]\w*/gi) || []).length, events, diagnostics,
    execution: { safe: true, executable: true, engine: "berkios-excel-runtime", reason: "Code VBA conservé tel quel et exécuté par le runtime RunApp ; aucune traduction." } };
}

/** Source d'exécution RunApp : le classeur d'origine est toujours conservé dans le projet (base64 ; limite 64 Mo). */
async function embedOriginal(fileName: string, buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  const base = { fileName, sizeBytes: bytes.length, sha256, reason: "Source d’exécution RunApp (VBA, macros et formules exécutés tels quels)." };
  if (bytes.length > 64 * 1024 * 1024) return { ...base, storage: "none", warning: "Classeur trop volumineux pour être intégré : importez-le avec le Bridge (fichier annexe)." };
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { ...base, storage: "embedded-base64", contentBase64: btoa(binary) };
}

function rawCell(cell: SheetJsCell | undefined) {
  if (!cell) return null;
  if (cell.f) return { value: cell.v ?? null, formula: `=${cell.f}`, translated: translateFormula(`=${cell.f}`) };
  return cell.v ?? null;
}


/** Lecteur des parties OOXML exposées par SheetJS (`bookFiles`) : texte, XML, relations. */
function packageReader(wb: SheetJsWorkbook) {
  const files = wb.files;
  const partText = (name: string): string | null => {
    const raw = files?.[name]?.content;
    if (raw == null) return null;
    if (typeof raw === "string") return raw;
    const bytes = raw instanceof ArrayBuffer ? new Uint8Array(raw) : raw;
    return new TextDecoder().decode(bytes);
  };
  const xml = (name: string): Document | null => {
    const source = partText(name);
    if (!source || typeof DOMParser === "undefined") return null;
    const doc = new DOMParser().parseFromString(source, "application/xml");
    return doc.querySelector("parsererror") ? null : doc;
  };
  const local = (node: Element | null, name: string) => node ? Array.from(node.children).find(child => child.localName === name) ?? null : null;
  const all = (node: Document | Element, name: string): Element[] => Array.from(node.getElementsByTagNameNS("*", name));
  const attr = (node: Element | null, name: string) => node?.getAttribute(name) ?? node?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", name) ?? null;
  const resolve = (base: string, target: string) => {
    const stack = target.startsWith("/") ? [] : base.split("/").slice(0, -1);
    for (const segment of target.replace(/^\//, "").split("/")) { if (segment === "..") stack.pop(); else if (segment && segment !== ".") stack.push(segment); }
    return stack.join("/");
  };
  const relMap = (part: string) => {
    const relPart = `${part.slice(0, part.lastIndexOf("/") + 1)}_rels/${part.slice(part.lastIndexOf("/") + 1)}.rels`;
    const doc = xml(relPart); const map = new Map<string, { type: string; target: string }>();
    if (doc) for (const rel of all(doc, "Relationship")) { const id = attr(rel, "Id"); const target = attr(rel, "Target"); if (id && target && attr(rel, "TargetMode") !== "External") map.set(id, { type: attr(rel, "Type") || "", target: resolve(part, target) }); }
    return map;
  };
  /** Feuilles du classeur : nom → partie XML de la feuille. */
  const sheetParts = (): Array<{ name: string; part: string }> => {
    const workbook = xml("xl/workbook.xml"); const rels = relMap("xl/workbook.xml");
    if (!workbook) return [];
    return all(workbook, "sheet").flatMap((node) => { const rel = rels.get(attr(node, "id") || ""); return rel && rel.type.endsWith("/worksheet") ? [{ name: attr(node, "name") || "", part: rel.target }] : []; });
  };
  /** Métadonnées des vrais ListObjects Excel (tableParts OOXML), distinctes des grilles de feuilles. */
  const tableInventory = () => sheetParts().map(({ name, part }) => {
    const sheetDoc = xml(part);
    const rels = relMap(part);
    const tables = sheetDoc ? all(sheetDoc, "tablePart").flatMap((node) => {
      const rel = rels.get(attr(node, "id") || "");
      if (!rel || !rel.type.endsWith("/table")) return [];
      const tableDoc = xml(rel.target);
      const root = tableDoc?.documentElement;
      if (!root) return [];
      const columns = all(root, "tableColumn").map((column) => ({ id: Number(attr(column, "id") || 0), name: attr(column, "name") || "" }));
      const tableName = attr(root, "displayName") || attr(root, "name");
      const ref = attr(root, "ref");
      return tableName && ref ? [{ name: tableName, displayName: tableName, ref, columns }] : [];
    }) : [];
    return { name, features: { tables } };
  });
  return { files, partText, xml, local, all, attr, resolve, relMap, sheetParts, tableInventory };
}

/** Objet d'ancrage (même forme que le lecteur OOXML du moteur) à partir d'un `xdr:*Anchor`. */
function anchorObjectOf(reader: ReturnType<typeof packageReader>, anchor: Element) {
  const { local } = reader;
  const point = (node: Element | null) => node ? { col: Number(local(node, "col")?.textContent || 0) || 0, colOff: Number(local(node, "colOff")?.textContent || 0) || 0, row: Number(local(node, "row")?.textContent || 0) || 0, rowOff: Number(local(node, "rowOff")?.textContent || 0) || 0 } : null;
  const ext = local(anchor, "ext"), pos = local(anchor, "pos");
  return { anchorType: anchor.localName, from: point(local(anchor, "from")), to: point(local(anchor, "to")),
    extent: ext ? { cx: Number(ext.getAttribute("cx") || 0), cy: Number(ext.getAttribute("cy") || 0) } : null,
    position: pos ? { x: Number(pos.getAttribute("x") || 0), y: Number(pos.getAttribute("y") || 0) } : null };
}

/**
 * Dimensions réelles des feuilles (colonnes, lignes) + styles du paquet (polices, fonds, bandeaux) ; ces styles sont
 * appliqués aux cellules AVANT la génération. Sans parties brutes, les axes par défaut (64 × 20 px) servent de repli.
 */
function prepareSheetLayouts(wb: SheetJsWorkbook, sheets: Array<Record<string, any>>): Record<string, SheetLayoutInfo> {
  const reader = packageReader(wb);
  const layouts: Record<string, SheetLayoutInfo> = {};
  const palette = parseThemePalette(reader.partText("xl/theme/theme1.xml"));
  const stylesXml = reader.partText("xl/styles.xml");
  const styles = stylesXml ? parseStyles(stylesXml, palette) : null;
  for (const { name, part } of reader.sheetParts()) {
    const text = reader.partText(part);
    if (text == null) continue;
    const axes = createAxes(parseSheetGeometry(text));
    const sheet = sheets.find((item) => item.name === name);
    if (sheet && styles) {
      const applied = applyPackageStyles(sheet, text, styles);
      attachPackageStyles(sheet, applied);
    }
    const drawingRel = [...reader.relMap(part).values()].find((rel) => rel.type.endsWith("/drawing"));
    const drawing = drawingRel ? reader.xml(drawingRel.target) : null;
    const rects = drawing ? Array.from(drawing.documentElement.children).filter((a) => ["twoCellAnchor", "oneCellAnchor", "absoluteAnchor"].includes(a.localName)).map((a) => anchorToRect(anchorObjectOf(reader, a), axes)) : [];
    layouts[name] = { axes, hasDrawings: rects.length > 0, width: Math.max(0, ...rects.map((r) => r.x + r.width)), height: Math.max(0, ...rects.map((r) => r.y + r.height)), reservedTop: Math.max(0, ...rects.filter((r) => r.y < 240).map((r) => r.y + r.height)) };
  }
  return layouts;
}

/** Lit les formes et groupes de dessin directement dans les parties OOXML exposées par SheetJS. */
/** Police, taille, gras, couleur et alignement du texte d'une forme (`a:rPr` / `a:pPr`), sans interprétation hasardeuse. */
function drawingTextStyle(reader: ReturnType<typeof packageReader>, shape: Element, palette: string[] | null): Record<string, unknown> {
  const { all, attr, local } = reader;
  const run = all(shape, "rPr")[0] ?? all(shape, "endParaRPr")[0] ?? all(shape, "defRPr")[0];
  const fontRef = all(shape, "fontRef")[0];
  const fill = run ? local(run, "solidFill") : null;
  const clr = fill ? (local(fill, "srgbClr") ?? local(fill, "schemeClr")) : (fontRef ? (local(fontRef, "schemeClr") ?? local(fontRef, "srgbClr")) : null);
  if (!run && !clr) return {};
  const flag = (name: string) => run?.getAttribute(name) === "1" || run?.getAttribute(name) === "true";
  const underline = run?.getAttribute("u");
  return textStyleToWidgetStyle({
    sz: run ? Number(run.getAttribute("sz")) || null : null, bold: flag("b"), italic: flag("i"), underline: Boolean(underline && underline !== "none"),
    rgb: clr?.localName === "srgbClr" ? clr.getAttribute("val") : null, scheme: clr?.localName === "schemeClr" ? clr.getAttribute("val") : null,
    font: run ? (local(run, "latin")?.getAttribute("typeface") ?? null) : null, align: attr(all(shape, "pPr")[0] ?? null, "algn"),
  }, palette);
}

async function importDrawingLabelsInBrowser(wb: SheetJsWorkbook, generated: ReturnType<typeof generateInterfaces>, diagnostics: Array<Record<string, unknown>>, layouts: Record<string, SheetLayoutInfo> = {}, navigation: ExcelNavigationChoice = "auto", procedures: Map<string, string> = new Map()) {
  const files = wb.files;
  if (typeof DOMParser === "undefined") return {};
  if (!files) {
    diagnostics.push({ code: "EXCEL_DRAWING_MEDIA_UNAVAILABLE", message: "SheetJS n'a pas exposé les parties OOXML brutes ; les formes et images ne peuvent pas être lues dans ce navigateur. Utilisez l'importateur desktop ou réessayez avec une version de SheetJS exposant bookFiles." });
    return {};
  }
  const reader = packageReader(wb);
  const { xml, local, all, attr, relMap } = reader;
  const themePalette = parseThemePalette(reader.partText("xl/theme/theme1.xml"));
  const excelMediaRegistry: Record<string, { id: string; sha256: string; mime: string; extension: string; sizeBytes: number; sourceParts: string[]; data: string }> = {};
  const workbook = xml("xl/workbook.xml");
  const workbookRels = relMap("xl/workbook.xml");
  if (!workbook) return excelMediaRegistry;
  let count = 0, macroBound = 0, macroReview = 0;
  const SIDEBAR_WIDTH = 224;
  const macroContext = { sheets: new Map<string, string>(), forms: new Map<string, string>(), procedures };
  for (const item of generated.sheetInterfaces) {
    if (item.kind === "userform") macroContext.forms.set(item.source.replace(/^UserForm\s+/i, "").toLowerCase(), item.interface);
    else macroContext.sheets.set(item.source.replace(/^Feuille\s+/i, "").toLowerCase(), item.interface);
  }
  for (const sheetNode of all(workbook, "sheet")) {
    const sheetName = attr(sheetNode, "name") || "";
    const relId = attr(sheetNode, "id");
    const sheetRel = relId ? workbookRels.get(relId) : undefined;
    if (!sheetRel || !sheetRel.type.endsWith("/worksheet")) continue;
    const sheetPart = sheetRel.target;
    const drawingRel = [...relMap(sheetPart).values()].find(rel => rel.type.endsWith("/drawing"));
    if (!drawingRel) continue;
    const drawing = xml(drawingRel.target);
    if (!drawing) continue;
    const drawingRels = relMap(drawingRel.target);
    const ifaceRef = generated.sheetInterfaces.find(item => item.source.toLowerCase() === `feuille ${sheetName.toLowerCase()}`);
    const iface = ifaceRef && generated.interfaces.find(item => item.id === ifaceRef.interface);
    if (!iface) continue;
    const used = new Set(iface.widgets.map(widget => widget.name));
    for (const anchor of Array.from(drawing.documentElement.children)) {
      if (!["twoCellAnchor", "oneCellAnchor", "absoluteAnchor"].includes(anchor.localName)) continue;
      for (const object of Array.from(anchor.children).filter(node => ["sp", "grpSp", "pic"].includes(node.localName))) {
        const properties = all(object, "cNvPr")[0];
        const isPicture = object.localName === "pic";
        const label = all(object, "t").map(node => node.textContent || "").join("").replace(/\s+/g, " ").trim();
        if (!label && !isPicture) continue;
        const displayLabel = label || attr(properties || null, "descr") || attr(properties || null, "name") || "Image Excel";
        const base = (attr(properties || null, "name") || displayLabel).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "objet_excel";
        let name = base, suffix = 2; while (used.has(name)) name = `${base}_${suffix++}`; used.add(name);
        const labelTarget = generated.sheetInterfaces.find(item => item.source.toLowerCase() === `feuille ${label.toLowerCase()}`);
        // Macro du bouton : portée par l'objet ou, pour un groupe, par l'une de ses images / zones de texte.
        const macroRef = [object, ...all(object, "sp"), ...all(object, "pic")].map((node) => attr(node, "macro")).find(Boolean) || null;
        const macroResolution = macroRef ? resolveMacroTarget(macroRef, macroContext) : null;
        const guardedMacro = Boolean(macroResolution?.guarded);
        let target: { interface: string } | undefined = labelTarget && !guardedMacro ? labelTarget : (macroResolution?.target && macroResolution.status !== "needs_review" && macroResolution.status !== "none" ? { interface: macroResolution.target.id } : undefined);
        if (target && target.interface === iface.id) target = undefined;
        // Position réelle : colonnes et lignes de la feuille (et non une grille fictive), sans décalage en mode manuel.
        const rect = anchorToRect(anchorObjectOf(reader, anchor), layouts[sheetName]?.axes ?? createAxes(null));
        const x = Math.round((rect.x + (navigation === "manual" ? 0 : SIDEBAR_WIDTH)) * 100) / 100;
        const y = rect.y;
        const blip = (isPicture || object.localName === "grpSp") ? all(object, "blip")[0] : null;
        const embedId = blip ? (attr(blip, "embed") || attr(blip, "link")) : null;
        const mediaPart = embedId ? drawingRels.get(embedId)?.target : null;
        const mediaEntry = mediaPart ? files?.[mediaPart] : undefined;
        const rawMedia = mediaEntry?.content;
        let imageData: string | null = null;
        if (isPicture && rawMedia != null) {
          const bytes = typeof rawMedia === "string" ? new TextEncoder().encode(rawMedia) : rawMedia instanceof ArrayBuffer ? new Uint8Array(rawMedia) : rawMedia;
          let binary = "";
          for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          const extension = mediaPart?.split(".").pop()?.toLowerCase() || "bin";
          const mime = ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", svg: "image/svg+xml", webp: "image/webp" } as Record<string, string>)[extension] || "application/octet-stream";
          imageData = `data:${mime};base64,${btoa(binary)}`;
          const digestBytes = await crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource);
          const hash = Array.from(new Uint8Array(digestBytes)).map(value => value.toString(16).padStart(2, "0")).join("");
          const assetId = `excel_asset_${hash.slice(0, 20)}`;
          const existing = excelMediaRegistry[assetId];
          if (existing) { if (mediaPart && !existing.sourceParts.includes(mediaPart)) existing.sourceParts.push(mediaPart); }
          else excelMediaRegistry[assetId] = { id: assetId, sha256: hash, mime, extension, sizeBytes: bytes.byteLength, sourceParts: mediaPart ? [mediaPart] : [], data: imageData };
        }
        const assetId = imageData && mediaPart ? Object.keys(excelMediaRegistry).find(id => excelMediaRegistry[id].sourceParts.includes(mediaPart)) || null : null;
        const composite: Array<Record<string, unknown>> = [];
        if (object.localName === "grpSp") {
          const groupXfrm = all(object, "xfrm").find(node => node.parentElement?.localName === "grpSpPr") || null;
          const chOff = local(groupXfrm, "chOff"), chExt = local(groupXfrm, "chExt");
          const childOriginX = Number(chOff?.getAttribute("x") || 0), childOriginY = Number(chOff?.getAttribute("y") || 0);
          const childWidth = Number(chExt?.getAttribute("cx") || 0), childHeight = Number(chExt?.getAttribute("cy") || 0);
          const groupExt = local(groupXfrm, "ext");
          const groupWidth = Math.max(1, rect.width);
          const groupHeight = Math.max(1, rect.height);
          void groupExt;
          const walkGroup = async (parent: Element, orderPrefix = 0): Promise<void> => {
            let z = orderPrefix;
            for (const childObject of Array.from(parent.children).filter(node => ["pic", "sp", "grpSp"].includes(node.localName))) {
              if (childObject.localName === "grpSp") { await walkGroup(childObject, z++ * 100); continue; }
              const childProps = all(childObject, "cNvPr")[0];
              const childXfrm = all(childObject, "xfrm")[0] || null;
              const childOff = local(childXfrm, "off"), childExt = local(childXfrm, "ext");
              const cx = Number(childOff?.getAttribute("x") || 0), cy = Number(childOff?.getAttribute("y") || 0);
              const cw = Number(childExt?.getAttribute("cx") || 0), ch = Number(childExt?.getAttribute("cy") || 0);
              const layer: Record<string, unknown> = {
                kind: childObject.localName === "pic" ? "picture" : "shape",
                name: attr(childProps || null, "name"),
                text: all(childObject, "t").map(node => node.textContent || "").join("").replace(/\s+/g, " ").trim(),
                x: childWidth ? (cx - childOriginX) * groupWidth / childWidth : cx / 9525,
                y: childHeight ? (cy - childOriginY) * groupHeight / childHeight : cy / 9525,
                width: childWidth ? cw * groupWidth / childWidth : cw / 9525,
                height: childHeight ? ch * groupHeight / childHeight : ch / 9525,
                zOrder: z++, rotation: Number(childXfrm?.getAttribute("rot") || 0),
                flipH: attr(childXfrm, "flipH") === "1", flipV: attr(childXfrm, "flipV") === "1",
                macro: attr(childObject, "macro"),
              };
              if (childObject.localName === "pic") {
                const childBlip = all(childObject, "blip")[0];
                const childRelId = childBlip ? (attr(childBlip, "embed") || attr(childBlip, "link")) : null;
                const childPart = childRelId ? drawingRels.get(childRelId)?.target : null;
                const childRaw = childPart ? files?.[childPart]?.content : null;
                if (childRaw != null) {
                  const bytes = typeof childRaw === "string" ? new TextEncoder().encode(childRaw) : childRaw instanceof ArrayBuffer ? new Uint8Array(childRaw) : childRaw;
                  let binary = "";
                  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
                  const extension = childPart?.split(".").pop()?.toLowerCase() || "";
                  const mime = ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", svg: "image/svg+xml", webp: "image/webp" } as Record<string, string>)[extension] || "application/octet-stream";
                  const data = `data:${mime};base64,${btoa(binary)}`;
                  const digestBytes = await crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource);
                  const hash = Array.from(new Uint8Array(digestBytes)).map(value => value.toString(16).padStart(2, "0")).join("");
                  const childAssetId = `excel_asset_${hash.slice(0, 20)}`;
                  const previous = excelMediaRegistry[childAssetId];
                  if (previous) { if (childPart && !previous.sourceParts.includes(childPart)) previous.sourceParts.push(childPart); }
                  else excelMediaRegistry[childAssetId] = { id: childAssetId, sha256: hash, mime, extension, sizeBytes: bytes.byteLength, sourceParts: childPart ? [childPart] : [], data };
                  layer.assetId = childAssetId; layer.imageData = data; layer.mediaPart = childPart;
                }
              }
              if (childObject.localName === "sp") { const ts = drawingTextStyle(reader, childObject, themePalette); if (Object.keys(ts).length) layer.textStyle = ts; }
              composite.push(layer);
            }
          };
          await walkGroup(object);
          composite.sort((left, right) => Number(left.zOrder || 0) - Number(right.zOrder || 0));
        }
        const widget: Record<string, unknown> = { id: `${iface.id}__${name}`, type: isPicture || object.localName === "grpSp" ? "button" : "label", name, text: displayLabel.slice(0, 160), x, y, width: rect.width, height: rect.height, visible: true, locked: false, style: { color: "#1e293b", ...(isPicture || object.localName === "grpSp" ? { background: "transparent" } : drawingTextStyle(reader, object, themePalette)) }, excelDrawing: { kind: isPicture ? "picture" : object.localName === "grpSp" ? "group" : "shape", name: attr(properties || null, "name"), macro: macroRef, mediaPart, assetId, imageData, composite: object.localName === "grpSp" ? composite : undefined, ...(macroResolution ? { macroBinding: { procedure: macroResolution.procedure, status: labelTarget && !guardedMacro ? "resolved" : macroResolution.status, via: labelTarget && !guardedMacro ? "label" : macroResolution.via, ...(macroResolution.target ? { target: macroResolution.target } : {}), ...(guardedMacro ? { guarded: true } : {}) } } : {}) } };
        if (target) { widget.buttonAction = { type: "open-interface", targetInterfaceId: target.interface }; macroBound++; } else if (macroRef) macroReview++;
        iface.widgets.push(widget as unknown as typeof iface.widgets[number]); count++;
      }
    }
    iface.canvas.height = Math.max(iface.canvas.height || 800, ...iface.widgets.map(widget => widget.y + widget.height + 32));
    iface.canvas.width = Math.max(iface.canvas.width || 1280, ...iface.widgets.map(widget => widget.x + widget.width + 32));
  }
  if (macroBound || macroReview) diagnostics.push({ code: "EXCEL_DRAWING_MACROS_LINKED", severity: "info", message: `${macroBound} bouton(s) de dessin relié(s) à une interface ; ${macroReview} macro(s) conservée(s) sans action (à valider : ni exécutées, ni devinées).` });
  if (count) diagnostics.push({ code: "EXCEL_DRAWING_LABELS_IMPORTED", message: `${count} forme(s), groupe(s) et image(s) de dessin ajoutés aux interfaces. Les macros liées restent désactivées.` });
  return excelMediaRegistry;
}

/** Conversion dans le navigateur : le fichier est lu localement et n'est pas envoyé à un serveur. */
export async function convertExcelFileInBrowser(file: File, relatedFiles: File[] = [], options: ExcelBrowserImportOptions = {}): Promise<{ project: BerkiosProject; summary: { sheets: number; cells: number; formulas: number; diagnostics: number; interfaces: number; models: number; relatedFiles: number; vbaModules: number } }> {
  const XLSX = window.XLSX;
  if (!XLSX) throw new Error("Le module de lecture Excel n’est pas chargé. Vérifiez votre connexion, puis rechargez le Studio.");
  const ext = file.name.toLowerCase().match(/\.(xlsx|xlsm|xls)$/)?.[0];
  if (!ext) throw new Error("Format non pris en charge. Sélectionnez un fichier .xlsx, .xlsm ou .xls.");
  if (file.size > 100 * 1024 * 1024) throw new Error("Le classeur dépasse la limite de 100 Mo pour l’importation dans le navigateur.");
  const relatedTotal = relatedFiles.reduce((n, f) => n + f.size, 0);
  if (relatedFiles.some((f) => f.size > 20 * 1024 * 1024) || relatedTotal > 50 * 1024 * 1024) throw new Error("Les fichiers associés sont limités à 20 Mo chacun et 50 Mo au total.");
  const originalBuffer = await file.arrayBuffer();
  const wb = XLSX.read(originalBuffer, { type: "array", cellFormula: true, cellStyles: true, bookVBA: true, bookFiles: true, cellDates: true });
  const diagnostics: Array<Record<string, unknown>> = [];
  const sheets = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const range = typeof ws["!ref"] === "string" ? ws["!ref"] as string : "A1:A1";
    const cells: Record<string, { value: unknown; type: string; numberFormat: string | null }> = {};
    for (const [address, raw] of Object.entries(ws)) {
      if (address.startsWith("!")) continue;
      const cell = raw as SheetJsCell;
      const value = rawCell(cell);
      cells[address] = { value, type: cell.t ?? "z", numberFormat: cell.z ?? null };
      if (value && typeof value === "object" && "translated" in value) {
        const translated = (value as { translated: { diagnostics?: Array<Record<string, unknown>> } }).translated;
        for (const item of translated.diagnostics || []) diagnostics.push({ sheet: name, cell: address, ...item });
      }
    }
    const hidden = wb.Workbook?.Sheets?.find((x) => x.name === name)?.Hidden ?? 0;
    return { name, range, cells, state: hidden === 0 ? "visible" : hidden === 1 ? "hidden" : "veryHidden", merges: Array.isArray(ws["!merges"]) ? (ws["!merges"] as unknown[]).map((m) => XLSX.utils.encode_range(m)) : [] };
  });
  // Projet VBA binaire : lecture statique directe de vbaProject.bin (aucune macro exécutée, aucun Excel requis).
  const vbaBytes = toUint8(wb.vbaraw) ?? toUint8(wb.files?.["xl/vbaProject.bin"]?.content);
  let vbaProject: ReturnType<typeof readVbaProject> | null = null;
  let binaryForms: ReturnType<typeof decodeBinaryUserForms> | null = null;
  if (vbaBytes) {
    try {
      const read = readVbaProject(vbaBytes);
      diagnostics.push(...read.diagnostics.filter((d) => d.severity !== "info").map((d) => ({ ...d })));
      if (read.ok) { vbaProject = read; binaryForms = decodeBinaryUserForms(read); }
    } catch (error) {
      diagnostics.push({ code: "VBA_EXTRACTION_FAILED", severity: "error", message: `Extraction des modules VBA impossible (${error instanceof Error ? error.message : String(error)}).` });
    }
  }
  if (wb.vbaraw && !vbaProject) diagnostics.push({ code: "VBA_BINARY_PRESENT", message: "Ce classeur contient un projet VBA binaire que le Studio n’a pas pu lire. Les macros ne sont pas exécutées dans le navigateur ; exportez les modules VBA (.bas/.cls/.frm) et fournissez-les avec le classeur." });
  const associated = await Promise.all(relatedFiles.map(async (related) => {
    const extension = related.name.toLowerCase().split(".").pop() || "";
    const textExtensions = new Set(["bas", "cls", "frm", "vba", "txt", "json", "xml", "md", "csv"]);
    const binary = !textExtensions.has(extension) || extension === "frx" || extension === "dll" || extension === "ocx";
    const bytes = new Uint8Array(await related.arrayBuffer());
    let content: string;
    if (binary) {
      let binaryString = "";
      for (let i = 0; i < bytes.length; i += 0x8000) binaryString += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      content = btoa(binaryString);
    } else content = new TextDecoder(["frm", "bas", "cls"].includes(extension) ? "windows-1252" : "utf-8", { fatal: false }).decode(bytes);
    return { name: related.name, extension, size: related.size, encoding: binary ? "base64" : "utf-8", content, role: ["bas", "cls", "frm", "vba"].includes(extension) ? "vba-source" : extension === "frx" ? "vba-form-resource" : ["dll", "ocx", "xla", "xlam"].includes(extension) ? "dependency" : "associated-resource", status: ["bas", "cls", "frm", "vba"].includes(extension) ? "preserved-needs-translation" : "preserved" };
  }));
  const macroFiles: Array<(typeof associated)[number] & { parsedUserForm?: ReturnType<typeof parseUserForm>; translation?: ReturnType<typeof translateVbaBrowser>; origin?: string; moduleName?: string; moduleKind?: string }> = associated.filter((f) => f.role === "vba-source").map((f) => {
    if (f.extension === "frm" && f.encoding === "utf-8") {
      const parsedUserForm = parseUserForm(f.content, f.name);
      diagnostics.push(...(parsedUserForm.diagnostics || []).map((d: Record<string, unknown>) => ({ ...d, sourceFile: f.name })));
      return { ...f, parsedUserForm, status: parsedUserForm.ok ? "userform-parsed" : "needs_review" };
    }
    if (["bas", "cls", "vba"].includes(f.extension) && f.encoding === "utf-8") {
      const translated = translateVbaBrowser(f.content, f.name);
      diagnostics.push(...translated.diagnostics.map((d) => ({ ...d, sourceFile: f.name })));
      return { ...f, translation: translated, status: translated.status };
    }
    return f;
  });
  // Modules et UserForms lus directement dans vbaProject.bin. Une source fournie explicitement (.bas/.cls/.frm) à côté du classeur prime.
  if (vbaProject) {
    const explicitNames = new Set(macroFiles.map((file) => file.name.replace(/\.[^.]+$/, "").toLowerCase()));
    for (const mod of vbaProject.modules) {
      if (explicitNames.has(mod.name.toLowerCase())) { diagnostics.push({ code: "VBA_MODULE_SUPERSEDED_BY_SOURCE", severity: "info", module: mod.name, message: `Module « ${mod.name} » : la source fournie explicitement remplace celle de vbaProject.bin.` }); continue; }
      let parsedUserForm: ParsedUserForm | undefined = binaryForms?.forms.get(mod.name.toLowerCase())?.parsed ?? undefined;
      if (mod.kind === "form" && !parsedUserForm) {
        // Designer illisible : l'interface est quand même créée (point d'entrée et code-behind retrouvés), contrôles à reconstruire.
        parsedUserForm = parseUserForm(`VERSION 5.00\nBegin {C62A69F0-16DC-11CE-9E98-00AA00574A4F} ${mod.name}\n   Caption         =   "${mod.name}"\nEnd\n${mod.source}`, `${mod.name}.frm`);
        parsedUserForm.diagnostics.push({ code: "USERFORM_DESIGNER_CONTROLS_PENDING", severity: "warning", form: mod.name, message: `Le UserForm « ${mod.name} » a été récupéré depuis vbaProject.bin mais son designer n’a pas pu être décodé : ses contrôles sont à reconstruire.` });
        diagnostics.push(...parsedUserForm.diagnostics);
      }
      if (!mod.hasCode && !parsedUserForm) continue;
      const translation = mod.hasCode ? translateVbaBrowser(mod.source, mod.fileName) : undefined;
      if (translation) diagnostics.push(...translation.diagnostics.map((d) => ({ ...d, sourceFile: mod.fileName })));
      macroFiles.push({ name: mod.fileName, extension: mod.fileName.split(".").pop() || "bas", size: mod.source.length, encoding: "utf-8", content: mod.source, role: "vba-source", status: parsedUserForm ? "userform-parsed" : translation?.status ?? "preserved-needs-translation", origin: "vbaProject.bin", moduleName: mod.name, moduleKind: mod.kind, parsedUserForm, translation });
    }
    diagnostics.push(...(binaryForms?.diagnostics ?? []).map((d) => ({ ...d })));
    const decodedForms = (binaryForms?.summary ?? []).filter((item) => item.decoded);
    if (decodedForms.length) diagnostics.push({ code: "VBA_USERFORM_DESIGNERS_DECODED", severity: "info", message: `${decodedForms.length} UserForm(s) décodé(s) directement depuis vbaProject.bin (${decodedForms.reduce((n, item) => n + item.controlsRebuilt, 0)} contrôle(s) reconstruit(s)) ; aucun export Excel nécessaire.` });
  }
  if (macroFiles.length) diagnostics.push({ code: "VBA_SOURCE_IMPORTED", message: `${macroFiles.length} fichier(s) source VBA importé(s) et conservé(s). Le code est conservé tel quel et sera exécuté par le runtime RunApp (aucune traduction en BERKIOS CODE).` });
  if (associated.length) diagnostics.push({ code: "ASSOCIATED_FILES_IMPORTED", message: `${associated.length} fichier(s) associé(s) conservé(s) dans le projet BERKIOS.` });
  const tables = sheets.map((sheet) => {
    const decoded = XLSX.utils.decode_range(sheet.range);
    const maxCol = Math.min(decoded.e.c + 1, 100);
    const maxRow = Math.min(decoded.e.r + 1, 10000);
    const columns = Array.from({ length: maxCol }, (_, i) => ({ key: `col${i + 1}`, label: columnName(i + 1) }));
    const rows = Array.from({ length: maxRow }, (_, i) => {
      const values: Record<string, unknown> = {};
      for (let c = 1; c <= maxCol; c++) { const cell = sheet.cells[`${columnName(c)}${i + 1}`]; if (cell) { const value = cell.value; values[`col${c}`] = value && typeof value === "object" ? ((value as Record<string, unknown>).calculatedValue ?? (value as Record<string, unknown>).value ?? null) : value; } }
      return { row: i + 1, values };
    });
    return { name: sheet.name, sourceRange: sheet.range, columns, rows, editable: true };
  });
  // Chaque feuille devient une interface ; les tableaux de données deviennent des modèles SQLite avec formulaire de saisie.
  const userForms = macroFiles.map((file) => file.parsedUserForm).filter((form) => form && form.ok);
  const navigation: ExcelNavigationChoice = normalizeNavigationMode(options.navigation, "auto");
  const layouts = prepareSheetLayouts(wb, sheets as Array<Record<string, any>>);
  const generated = generateInterfaces({ sheets, userForms, navigation, layouts });
  diagnostics.push(...generated.diagnostics);
  // Entrée du classeur (Workbook_Open, Auto_Open…) : l'interface de démarrage est proposée, à valider.
  let startupAnalysis: ReturnType<typeof detectWorkbookStartup> | null = null;
  if (vbaProject) {
    startupAnalysis = detectWorkbookStartup(vbaProject.modules, userForms.filter((form): form is ParsedUserForm => Boolean(form)));
    const wanted = startupAnalysis.target?.name.toLowerCase() ?? "";
    const startup = startupAnalysis.detected ? generated.sheetInterfaces.find((item) => startupAnalysis?.target?.kind === "userform" ? item.kind === "userform" && item.source.toLowerCase() === `userform ${wanted}` : item.source.replace(/^Feuille\s+/i, "").toLowerCase() === wanted) : undefined;
    if (startup) generated.mainInterfaceId = startup.interface;
    else if (startupAnalysis.detected) diagnostics.push({ code: "EXCEL_STARTUP_INTERFACE_NOT_MATERIALIZED", severity: "warning", message: `Le démarrage VBA ouvre « ${startupAnalysis.target?.name} », mais l’interface correspondante n’a pas été trouvée parmi les interfaces générées.` });
    diagnostics.push({ code: "EXCEL_WORKBOOK_STARTUP_ANALYZED", severity: "info", message: startupAnalysis.detected ? `Entrée de démarrage détectée (${startupAnalysis.entryPoint}) : ${startupAnalysis.target?.kind} « ${startupAnalysis.target?.name} ». Interface initiale proposée, à valider.` : "Les événements de démarrage ont été analysés statiquement ; aucune interface de lancement certaine n’a été identifiée." });
  }
  const procedureBodies = new Map<string, string>();
  for (const mod of vbaProject?.modules ?? []) for (const [name, body] of extractProcedureBodies(mod.source)) procedureBodies.set(name, body);
  const excelMediaRegistry = await importDrawingLabelsInBrowser(wb, generated, diagnostics, layouts, navigation, procedureBodies);
  diagnostics.push({ code: "EXCEL_NAVIGATION_MODE", severity: "info", message: navigation === "manual" ? "Navigation manuelle : aucune barre latérale injectée ; chaque feuille garde sa mise en page et la navigation vient des boutons dessinés dans le classeur." : "Navigation automatique : une barre latérale BERKIOS est ajoutée à chaque interface-feuille." });
  const project = createEmptyProject("standalone");
  project.name = file.name.replace(/\.(xlsx|xlsm|xls)$/i, "") || "Application Excel importée";
  project.description = "Application créée depuis un classeur Excel : une interface par feuille, un modèle de données par tableau et des interfaces BERKIOS pour les UserForms VBA exportés. Vérifiez les diagnostics et les événements avant distribution.";
  project.targets = ["web", "windows"];
  project.excelImport = { sourceFile: file.name, sourceFormat: ext, compatibility: "Excel 2013+ / Microsoft 365", calculationMode: wb.Workbook?.CalcPr?.calcMode || "auto", sheetNames: wb.SheetNames, importedIn: "browser", navigationMode: navigation, original: await embedOriginal(file.name, originalBuffer), ...(vbaProject ? { vbaProject: { origin: "vbaProject.bin", projectName: vbaProject.project?.name ?? null, encoding: vbaProject.project?.encoding ?? null, locked: vbaProject.project?.locked ?? false, userFormDecoding: binaryForms?.summary ?? [], modules: vbaProject.modules.map((m) => ({ name: m.name, kind: m.kind, fileName: m.fileName, hasCode: m.hasCode, designerPresent: m.designerPresent })) }, startupAnalysis } : {}) };
  project.excelWorkbook = { sheets, definedNames: (wb.Workbook?.Names || []).map((n) => ({ name: n.Name, formula: n.Ref, sheet: n.Sheet })) };
  project.excelTables = tables;
  // Les ListObjects sont des objets OOXML nommés, différents des simples plages de données par feuille.
  // Le runtime VBA a besoin du nom réel (ex. UTILISATEUR), de la feuille et de la plage d'en-tête.
  const structuredTableInventory = packageReader(wb).tableInventory();
  project.excelPackage = { inventory: { sheets: structuredTableInventory } };
  project.excelTranslation = { formulaDialect: "berkios-initial", macros: macroFiles.map((macro) => ({ ...macro, source: macro.content })), associatedFiles: associated, diagnostics, requiresReview: diagnostics.length > 0, vbaSourceAvailable: macroFiles.length > 0 || Boolean(wb.vbaraw), sheetInterfaces: generated.sheetInterfaces, kpiMappings: generated.kpiMappings, assumptions: generated.assumptions };
  const countCells = sheets.reduce((n, s) => n + Object.keys(s.cells).length, 0);
  const countFormulas = sheets.reduce((n, s) => n + Object.values(s.cells).filter((c) => c.value && typeof c.value === "object" && "formula" in c.value).length, 0);
  const main = generated.interfaces.find((i) => i.id === generated.mainInterfaceId) ?? generated.interfaces[0];
  if (main) {
    project.dataModels = generated.dataModels;
    if (generated.dataRelations.length) project.dataRelations = generated.dataRelations;
    project.interfaces = generated.interfaces;
    project.activeInterfaceId = main.id;
    project.mainInterfaceId = main.id;
    project.canvas = main.canvas;
    project.widgets = main.widgets;
  }
  if (Object.keys(excelMediaRegistry).length) project.excelMediaRegistry = excelMediaRegistry;
  // Même pipeline de liaison VBA que l’importeur desktop : les procédures, événements
  // UserForm_* et macros affectées aux dessins sont attachés aux composants BERKIOS.
  // Le contenu source reste conservé ; les diagnostics signalent toute instruction non traduite.
  const excelTranslation = project.excelTranslation as Record<string, any>;
  const importedMacros = Array.isArray(excelTranslation.macros) ? excelTranslation.macros : [];
  if (importedMacros.some((macro: Record<string, unknown>) => typeof macro.source === "string")) {
    // RunApp : aucune traduction. Les procédures restent du VBA d'origine, appelées par le runtime.
    const binding = bindRuntimeMacros(project);
    diagnostics.push({ code: "EXCEL_VBA_BOUND_TO_RUNAPP_RUNTIME", severity: binding.diagnostics.length ? "warning" : "info", message: `${binding.modules} module(s) VBA et ${binding.procedures} procédure(s) conservés sans traduction ; ${binding.bindings.length} liaison(s) de composants vers le runtime RunApp.` });
    diagnostics.push(...binding.diagnostics);
    project.excelTranslation.vbaExecution = "berkios-excel-runtime";
    project.excelTranslation.requiresReview = project.excelTranslation.requiresReview || binding.diagnostics.length > 0;
  }
  syncActiveInterface(project);
  return { project, summary: { sheets: sheets.length, cells: countCells, formulas: countFormulas, diagnostics: diagnostics.length, interfaces: project.interfaces.length, models: project.dataModels.length, relatedFiles: associated.length, vbaModules: macroFiles.length } };
}
