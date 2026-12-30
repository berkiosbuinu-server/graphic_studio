/**
 * Lecteur OOXML (.xlsx/.xlsm) : inventorie TOUT ce que contient le package — projet VBA, graphiques,
 * dessins (formes, images, groupes), contrôles ActiveX et de formulaire, zones d'impression, mise en page,
 * formats conditionnels, validations, tableaux, tableaux croisés, graphiques sparkline, objets OLE, médias.
 *
 * SheetJS (Community) ne lit rien de cela. Ce module lit directement le package (ZIP de parties XML reliées
 * par des relations) avec le lecteur ZIP maison et l'analyseur XML léger : aucune dépendance, aucune exécution.
 *
 * Étape 1 : inventaire + diagnostics. Chaque famille d'éléments porte un statut de couverture
 * (`inventoried` → `imported` → `rendered`) que les étapes suivantes font évoluer ; tant qu'un élément n'est pas
 * reproduit, il reste intact dans l'archive d'origine conservée par le convertisseur.
 */
import crypto from 'node:crypto';
import { readZipEntries, listZipEntries } from './zip-reader.mjs';
import { parseXml, child, children, descendants, attr, numAttr, boolAttr } from './xml-lite.mjs';
import { parseSheetGeometry } from './sheet-layout.mjs';

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MAX_XML_PART_BYTES = 128 * 1024 * 1024;

/** Classes ActiveX courantes (Forms 2.0). Le GUID reste exposé tel quel ; le nom n'est qu'une aide de lecture. */
export const ACTIVEX_CLASSES = Object.freeze({
  '{D7053240-CE69-11CD-A777-00DD01143C57}': 'CommandButton',
  '{8BD21D10-EC42-11CE-9E0D-00AA006002F3}': 'TextBox',
  '{8BD21D20-EC42-11CE-9E0D-00AA006002F3}': 'ListBox',
  '{8BD21D30-EC42-11CE-9E0D-00AA006002F3}': 'ComboBox',
  '{8BD21D40-EC42-11CE-9E0D-00AA006002F3}': 'CheckBox',
  '{8BD21D50-EC42-11CE-9E0D-00AA006002F3}': 'OptionButton',
  '{8BD21D60-EC42-11CE-9E0D-00AA006002F3}': 'ToggleButton',
  '{978C9E23-D4B0-11CE-BF2D-00AA003F40D0}': 'Label',
  '{DFD181E0-5E2F-11CE-A449-00AA004A803D}': 'ScrollBar',
  '{79176FB0-B7F2-11CE-97EF-00AA006D2776}': 'SpinButton',
  '{4C599241-6926-101B-9992-00000B65C6F9}': 'Image',
});

const CHART_TYPE_NAMES = ['area3DChart', 'areaChart', 'bar3DChart', 'barChart', 'bubbleChart', 'doughnutChart', 'line3DChart', 'lineChart', 'ofPieChart', 'pie3DChart', 'pieChart', 'radarChart', 'scatterChart', 'stockChart', 'surface3DChart', 'surfaceChart'];

/** Résout une cible de relation par rapport à la partie qui la déclare (chemins relatifs, absolus, « .. »). */
export function resolvePartTarget(basePart, target) {
  if (!target) return null;
  const parts = target.startsWith('/') ? [] : basePart.split('/').slice(0, -1);
  for (const segment of target.replace(/^\//, '').split('/')) {
    if (segment === '..') parts.pop();
    else if (segment && segment !== '.') parts.push(segment);
  }
  return parts.join('/');
}
const relsPathOf = part => { const i = part.lastIndexOf('/'); return `${part.slice(0, i + 1)}_rels/${part.slice(i + 1)}.rels`; };

/** Découpe une référence de zone (`'Feuille 1'!$A$1:$F$40,Feuille2!$A:$B`) en zones normalisées. */
export function parseAreaList(text) {
  const out = [];
  const re = /(?:'((?:[^']|'')+)'|([^,'!]+))!(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|\$?[A-Z]{1,3}:\$?[A-Z]{1,3}|\$?\d+:\$?\d+)/g;
  for (const m of String(text ?? '').matchAll(re)) out.push({ sheet: (m[1] ?? m[2]).replace(/''/g, "'"), range: m[3].replace(/\$/g, '') });
  return out;
}

class Package {
  constructor(buffer) {
    this.buffer = buffer;
    this.list = listZipEntries(buffer);
    this.sizes = new Map(this.list.map(e => [e.name, e.size]));
    const isXmlLike = name => /\.(xml|rels|vml)$/i.test(name);
    this.xmlBytes = readZipEntries(buffer, isXmlLike, { maxEntryBytes: MAX_XML_PART_BYTES });
    this.cache = new Map();
  }
  has(part) { return this.sizes.has(part); }
  names(prefix) { return this.list.map(e => e.name).filter(n => n.startsWith(prefix)); }
  xml(part, { stripSheetData = false } = {}) {
    const key = `${part}|${stripSheetData}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const bytes = this.xmlBytes.get(part);
    let node = null;
    if (bytes) {
      let text = bytes.toString('utf8');
      // sheetData peut peser des dizaines de Mo : l'inventaire n'en a pas besoin.
      if (stripSheetData) text = text.replace(/<(?:\w+:)?sheetData\b[\s\S]*?<\/(?:\w+:)?sheetData>/, '<sheetData/>');
      node = parseXml(text);
    }
    this.cache.set(key, node);
    return node;
  }
  raw(part) { return this.xmlBytes.get(part)?.toString('utf8') ?? ''; }
  rels(part) {
    const node = this.xml(relsPathOf(part));
    const byId = new Map();
    for (const rel of children(node, 'Relationship')) {
      const external = attr(rel, 'TargetMode') === 'External';
      byId.set(attr(rel, 'Id'), { id: attr(rel, 'Id'), type: attr(rel, 'Type') ?? '', external, target: external ? attr(rel, 'Target') : resolvePartTarget(part, attr(rel, 'Target')) });
    }
    return byId;
  }
}
const relTypeIs = (rel, suffix) => rel?.type.endsWith(`/${suffix}`);

function readColor(node) {
  if (!node) return null;
  return { rgb: attr(node, 'rgb'), theme: numAttr(node, 'theme'), indexed: numAttr(node, 'indexed'), tint: numAttr(node, 'tint') };
}

function readAnchorPoint(node) {
  if (!node) return null;
  const text = name => Number(child(node, name)?.text ?? 0) || 0;
  return { col: text('col'), colOff: text('colOff'), row: text('row'), rowOff: text('rowOff') };
}

/** Analyse un dessin (xl/drawings/drawingN.xml) : une entrée par objet ancré. */
function readDrawing(pkg, part, sheetName) {
  const doc = pkg.xml(part);
  const rels = pkg.rels(part);
  const objects = [];
  const classify = (node, anchor, inherited = {}) => {
    const kind = node.name;
    const cNvPr = descendants(node, 'cNvPr')[0];
    const xfrm = descendants(node, 'xfrm')[0] ?? descendants(node, 'grpSpPr').flatMap(group => descendants(group, 'xfrm'))[0] ?? null;
    const off = child(xfrm, 'off'), ext = child(xfrm, 'ext');
    const localTransform = xfrm ? {
      x: numAttr(off, 'x'), y: numAttr(off, 'y'),
      cx: numAttr(ext, 'cx'), cy: numAttr(ext, 'cy'),
      rotation: numAttr(xfrm, 'rot') || 0,
      flipH: boolAttr(xfrm, 'flipH'), flipV: boolAttr(xfrm, 'flipV'),
    } : null;
    const base = { sheet: sheetName, drawing: part, name: attr(cNvPr, 'name'), id: numAttr(cNvPr, 'id'), description: attr(cNvPr, 'descr'), hidden: boolAttr(cNvPr, 'hidden'), localTransform, zOrder: inherited.zOrder ?? 0, ...anchor, ...inherited };
    if (kind === 'sp') {
      const preset = attr(descendants(node, 'prstGeom')[0], 'prst');
      const text = descendants(node, 't').map(t => t.text).join('');
      const run = descendants(node, 'rPr')[0] ?? descendants(node, 'endParaRPr')[0] ?? descendants(node, 'defRPr')[0];
      const fill = run ? child(run, 'solidFill') : null;
      const fontRef = descendants(node, 'fontRef')[0];
      const clr = fill ? (child(fill, 'srgbClr') ?? child(fill, 'schemeClr')) : (fontRef ? child(fontRef, 'schemeClr') ?? child(fontRef, 'srgbClr') : null);
      const underline = run ? attr(run, 'u') : null;
      const textStyle = run || clr ? { sz: run ? numAttr(run, 'sz') : null, bold: run ? boolAttr(run, 'b') : false, italic: run ? boolAttr(run, 'i') : false, underline: Boolean(underline && underline !== 'none'), rgb: clr?.name === 'srgbClr' ? attr(clr, 'val') : null, scheme: clr?.name === 'schemeClr' ? attr(clr, 'val') : null, font: run && child(run, 'latin') ? attr(child(run, 'latin'), 'typeface') : null, align: attr(descendants(node, 'pPr')[0], 'algn') } : null;
      return { ...base, textStyle, kind: 'shape', preset, hasCustomGeometry: descendants(node, 'custGeom').length > 0, text: text || null, isTextBox: boolAttr(descendants(node, 'cNvSpPr')[0], 'txBox'), macro: attr(node, 'macro') || null };
    }
    if (kind === 'cxnSp') return { ...base, kind: 'connector', preset: attr(descendants(node, 'prstGeom')[0], 'prst') };
    if (kind === 'pic') {
      const blip = descendants(node, 'blip')[0];
      const rel = rels.get(attr(blip, 'r:embed') ?? attr(blip, 'r:link'));
      return { ...base, kind: 'picture', media: rel?.target ?? null, mediaBytes: rel?.target ? pkg.sizes.get(rel.target) ?? null : null, macro: attr(node, 'macro') || null };
    }
    if (kind === 'graphicFrame') {
      const data = descendants(node, 'graphicData')[0];
      const uri = attr(data, 'uri') ?? '';
      if (uri.endsWith('/chart')) {
        const rel = rels.get(attr(descendants(data, 'chart')[0], 'r:id'));
        return { ...base, kind: 'chart', chartPart: rel?.target ?? null };
      }
      if (uri.endsWith('/diagram')) return { ...base, kind: 'smartart' };
      if (uri.endsWith('/table')) return { ...base, kind: 'table-frame' };
      return { ...base, kind: 'graphic-frame', uri };
    }
    if (kind === 'grpSp') {
      const members = [];
      let memberZ = 0;
      for (const member of node.children.filter(c => ['sp', 'pic', 'graphicFrame', 'grpSp', 'cxnSp', 'AlternateContent'].includes(c.name))) {
        const r = member.name === 'AlternateContent' ? unwrapAlternate(member) : member;
        if (r) members.push(classify(r, anchor, { group: base.name, zOrder: memberZ++ }));
      }
      const grpXfrm = descendants(node, 'grpSpPr').flatMap(group => descendants(group, 'xfrm'))[0] ?? null;
      const chOff = child(grpXfrm, 'chOff'), chExt = child(grpXfrm, 'chExt');
      return { ...base, kind: 'group', macro: attr(node, 'macro') || null, groupTransform: grpXfrm ? {
        childX: numAttr(chOff, 'x'), childY: numAttr(chOff, 'y'),
        childCx: numAttr(chExt, 'cx'), childCy: numAttr(chExt, 'cy'),
      } : null, text: members.map(member => member.text).filter(Boolean).join(' ').trim() || null, members };
    }
    return null;
  };
  const unwrapAlternate = node => {
    const choice = child(node, 'Choice') ?? child(node, 'Fallback');
    return choice?.children.find(c => ['sp', 'pic', 'graphicFrame', 'grpSp', 'cxnSp'].includes(c.name)) ?? null;
  };
  for (const anchorNode of children(doc)) {
    const anchorType = anchorNode.name;
    if (!['twoCellAnchor', 'oneCellAnchor', 'absoluteAnchor'].includes(anchorType)) continue;
    const anchor = {
      anchorType, editAs: attr(anchorNode, 'editAs'),
      from: readAnchorPoint(child(anchorNode, 'from')), to: readAnchorPoint(child(anchorNode, 'to')),
      position: anchorType === 'absoluteAnchor' ? { x: numAttr(child(anchorNode, 'pos'), 'x'), y: numAttr(child(anchorNode, 'pos'), 'y') } : null,
      extent: child(anchorNode, 'ext') ? { cx: numAttr(child(anchorNode, 'ext'), 'cx'), cy: numAttr(child(anchorNode, 'ext'), 'cy') } : null,
    };
    let anchorZOrder = 0;
    for (const content of anchorNode.children) {
      let target = content;
      if (content.name === 'AlternateContent') target = unwrapAlternate(content);
      if (!target || !['sp', 'pic', 'graphicFrame', 'grpSp', 'cxnSp'].includes(target.name)) continue;
      const object = classify(target, anchor, { zOrder: anchorZOrder++, ...(content.name === 'AlternateContent' ? { alternateContent: true } : {}) });
      if (object) objects.push(object);
    }
  }
  return objects;
}

function readChart(pkg, part) {
  const doc = pkg.xml(part);
  if (!doc) return { part, types: [], seriesCount: 0, series: [], title: null, externalData: false };
  const plotArea = descendants(doc, 'plotArea')[0];
  const types = (plotArea?.children ?? []).map(c => c.name).filter(n => CHART_TYPE_NAMES.includes(n));
  const series = descendants(plotArea, 'ser').map(ser => ({
    name: descendants(child(ser, 'tx'), 'v')[0]?.text ?? descendants(child(ser, 'tx'), 'f')[0]?.text ?? null,
    categories: descendants(child(ser, 'cat'), 'f')[0]?.text ?? null,
    values: descendants(child(ser, 'val') ?? child(ser, 'yVal'), 'f')[0]?.text ?? null,
  }));
  const title = descendants(child(descendants(doc, 'chart')[0], 'title'), 't').map(t => t.text).join('') || null;
  return { part, types, seriesCount: series.length, series, title, externalData: descendants(doc, 'externalData').length > 0, style: pkg.names(`${part.replace(/[^/]*$/, '')}style`).length > 0 };
}

function readSheet(pkg, entry, workbookRels, definedNames) {
  const sheetRel = workbookRels.get(entry.rId);
  const part = sheetRel?.target ?? null;
  const base = { name: entry.name, sheetId: entry.sheetId, state: entry.state, part, kind: sheetRel?.type.split('/').pop() ?? 'worksheet' };
  if (!part || !pkg.has(part)) return { ...base, missing: true };
  if (base.kind === 'chartsheet' || base.kind === 'dialogsheet' || base.kind === 'macrosheet') {
    const rels = pkg.rels(part);
    const drawing = [...rels.values()].find(r => relTypeIs(r, 'drawing'));
    const objects = drawing?.target && pkg.has(drawing.target) ? readDrawing(pkg, drawing.target, entry.name) : [];
    return { ...base, drawings: drawing?.target ? [drawing.target] : [], objects, charts: [], activeX: [], formControls: [], print: {}, features: {} };
  }
  const doc = pkg.xml(part, { stripSheetData: true });
  const rels = pkg.rels(part);
  const raw = pkg.raw(part);
  const byType = suffix => [...rels.values()].filter(r => relTypeIs(r, suffix) && !r.external && r.target && pkg.has(r.target));

  // --- dessins et graphiques
  const drawingParts = byType('drawing').map(r => r.target);
  const objects = drawingParts.flatMap(p => readDrawing(pkg, p, entry.name));
  const flat = list => list.flatMap(o => o.kind === 'group' ? [o, ...flat(o.members)] : [o]);
  const everyObject = flat(objects);
  const chartParts = [...new Set(everyObject.filter(o => o.kind === 'chart' && o.chartPart && pkg.has(o.chartPart)).map(o => o.chartPart))];
  const charts = chartParts.map(p => readChart(pkg, p));

  // --- contrôles : ActiveX (via <controls>) et contrôles de formulaire (ctrlProps)
  const activeX = [];
  const formControls = [];
  for (const control of descendants(doc, 'control')) {
    const rel = rels.get(attr(control, 'r:id'));
    if (!rel?.target) continue;
    const common = { sheet: entry.name, name: attr(control, 'name'), shapeId: numAttr(control, 'shapeId'), part: rel.target };
    if (rel.target.startsWith('xl/activeX/')) {
      const ocx = pkg.xml(rel.target);
      const classId = attr(ocx, 'ocx:classid') ?? attr(ocx, 'classid');
      const axRels = pkg.rels(rel.target);
      const binary = [...axRels.values()].find(r => relTypeIs(r, 'activeXControlBinary'));
      activeX.push({ ...common, classId, className: ACTIVEX_CLASSES[String(classId).toUpperCase()] ?? 'Inconnu', persistence: attr(ocx, 'ocx:persistence') ?? attr(ocx, 'persistence'), binary: binary?.target ?? null, binaryBytes: binary?.target ? pkg.sizes.get(binary.target) ?? null : null, properties: Object.fromEntries(children(ocx, 'ocxPr').map(p => [attr(p, 'ocx:name') ?? attr(p, 'name'), attr(p, 'ocx:value') ?? attr(p, 'value')])) });
    } else if (rel.target.startsWith('xl/ctrlProps/')) {
      const pr = pkg.xml(rel.target);
      formControls.push({ ...common, objectType: attr(pr, 'objectType'), linkedCell: attr(pr, 'fmlaLink'), inputRange: attr(pr, 'fmlaRange'), value: numAttr(pr, 'val'), min: numAttr(pr, 'min'), max: numAttr(pr, 'max'), increment: numAttr(pr, 'inc'), checked: attr(pr, 'checked'), macro: attr(pr, 'fmlaMacro') });
    }
  }
  // Contrôles de formulaire anciens (sans <controls>) : repérés dans le VML hérité.
  const legacy = byType('vmlDrawing').map(r => r.target);
  let legacyControls = 0; // formes VML qui sont des contrôles (hors notes/commentaires)
  for (const v of legacy) legacyControls += [...pkg.raw(v).matchAll(/ObjectType="([^"]+)"/g)].filter(m => m[1] !== 'Note').length;

  // --- mise en page et impression
  const pageSetup = child(doc, 'pageSetup');
  const margins = child(doc, 'pageMargins');
  const sheetPr = child(doc, 'sheetPr');
  const headerFooter = child(doc, 'headerFooter');
  const sheetIndex = definedNames.sheetOrder.indexOf(entry.name);
  const namesFor = reserved => definedNames.items.filter(n => n.name === reserved && n.localSheetId === sheetIndex);
  const areas = namesFor('_xlnm.Print_Area').flatMap(n => parseAreaList(n.text));
  const titles = namesFor('_xlnm.Print_Titles').flatMap(n => parseAreaList(n.text));
  const print = {
    areas: areas.map(a => a.range), titles: titles.map(a => a.range),
    ...(pageSetup ? { pageSetup: { orientation: attr(pageSetup, 'orientation'), paperSize: numAttr(pageSetup, 'paperSize'), scale: numAttr(pageSetup, 'scale'), fitToWidth: numAttr(pageSetup, 'fitToWidth'), fitToHeight: numAttr(pageSetup, 'fitToHeight'), firstPageNumber: numAttr(pageSetup, 'firstPageNumber'), blackAndWhite: boolAttr(pageSetup, 'blackAndWhite'), draft: boolAttr(pageSetup, 'draft'), horizontalDpi: numAttr(pageSetup, 'horizontalDpi'), verticalDpi: numAttr(pageSetup, 'verticalDpi') } } : {}),
    ...(attr(child(sheetPr, 'pageSetUpPr'), 'fitToPage') ? { fitToPage: boolAttr(child(sheetPr, 'pageSetUpPr'), 'fitToPage') } : {}),
    ...(margins ? { margins: Object.fromEntries(['left', 'right', 'top', 'bottom', 'header', 'footer'].map(k => [k, numAttr(margins, k)])) } : {}),
    ...(child(doc, 'printOptions') ? { options: { ...child(doc, 'printOptions').attrs } } : {}),
    ...(headerFooter ? { headerFooter: Object.fromEntries(children(headerFooter).map(h => [h.name, h.text])) } : {}),
    rowBreaks: children(child(doc, 'rowBreaks'), 'brk').map(b => numAttr(b, 'id')),
    colBreaks: children(child(doc, 'colBreaks'), 'brk').map(b => numAttr(b, 'id')),
  };

  // --- structure de la feuille
  const view = child(child(doc, 'sheetViews'), 'sheetView');
  const pane = child(view, 'pane');
  const cols = children(child(doc, 'cols'), 'col').map(c => ({ min: numAttr(c, 'min'), max: numAttr(c, 'max'), width: numAttr(c, 'width'), hidden: boolAttr(c, 'hidden'), customWidth: boolAttr(c, 'customWidth'), style: numAttr(c, 'style') }));
  const format = child(doc, 'sheetFormatPr');
  const conditional = children(doc, 'conditionalFormatting');
  const validations = children(child(doc, 'dataValidations'), 'dataValidation');
  const tables = byType('table').map(r => { const t = pkg.xml(r.target); return { part: r.target, name: attr(t, 'name'), displayName: attr(t, 'displayName'), ref: attr(t, 'ref') }; });
  const comments = byType('comments').map(r => ({ part: r.target, count: descendants(pkg.xml(r.target), 'comment').length }));
  const threaded = [...rels.values()].filter(r => r.type.endsWith('/threadedComment') && r.target && pkg.has(r.target)).map(r => ({ part: r.target, count: descendants(pkg.xml(r.target), 'threadedComment').length }));
  const features = {
    dimension: attr(child(doc, 'dimension'), 'ref'),
    tabColor: readColor(child(sheetPr, 'tabColor')),
    view: view ? { zoomScale: numAttr(view, 'zoomScale', 100), showGridLines: attr(view, 'showGridLines') !== '0', showHeaders: attr(view, 'showRowColHeaders') !== '0', rightToLeft: boolAttr(view, 'rightToLeft'), tabSelected: boolAttr(view, 'tabSelected'), viewMode: attr(view, 'view') } : null,
    freezePanes: pane ? { xSplit: numAttr(pane, 'xSplit', 0), ySplit: numAttr(pane, 'ySplit', 0), topLeftCell: attr(pane, 'topLeftCell'), state: attr(pane, 'state') } : null,
    defaults: format ? { defaultRowHeight: numAttr(format, 'defaultRowHeight'), defaultColWidth: numAttr(format, 'defaultColWidth'), baseColWidth: numAttr(format, 'baseColWidth'), customHeight: boolAttr(format, 'customHeight') } : null,
    columns: cols,
    conditionalFormatting: { ranges: conditional.length, rules: conditional.reduce((n, c) => n + children(c, 'cfRule').length, 0) + (raw.match(/<x14:cfRule\b/g) || []).length },
    dataValidations: validations.length + (raw.match(/<x14:dataValidation\b/g) || []).length,
    sparklineGroups: (raw.match(/<x14:sparklineGroup\b/g) || []).length,
    hyperlinks: children(child(doc, 'hyperlinks'), 'hyperlink').length,
    mergeCells: children(child(doc, 'mergeCells'), 'mergeCell').length,
    autoFilter: attr(child(doc, 'autoFilter'), 'ref'),
    sheetProtection: child(doc, 'sheetProtection') ? true : false,
    pivotTables: byType('pivotTable').map(r => r.target),
    slicers: [...rels.values()].filter(r => r.type.endsWith('/slicer') || r.type.includes('slicer')).length,
    oleObjects: descendants(doc, 'oleObject').length,
    legacyControls,
    comments, threadedComments: threaded, tables,
  };
  // Dimensions réelles (colonnes, lignes) : nécessaires pour placer chaque dessin à sa place (sheet-layout.mjs).
  return { ...base, drawings: drawingParts, objects, charts, activeX, formControls, print, features, layout: parseSheetGeometry(raw) };
}

/** Lecture complète d'un package xlsx/xlsm. Lève une erreur si l'archive n'est pas un ZIP lisible. */
export function readOoxmlPackage(buffer) {
  const pkg = new Package(buffer);
  // Les relations racine sont dans _rels/.rels
  const rootRelNode = pkg.xml('_rels/.rels');
  const officeDoc = children(rootRelNode, 'Relationship').find(r => (attr(r, 'Type') ?? '').endsWith('/officeDocument'));
  const workbookPart = officeDoc ? resolvePartTarget('', attr(officeDoc, 'Target')) : 'xl/workbook.xml';
  if (!pkg.has(workbookPart)) throw new Error(`Package OOXML invalide : ${workbookPart} introuvable.`);
  const workbook = pkg.xml(workbookPart);
  const workbookRels = pkg.rels(workbookPart);

  const sheetEntries = children(child(workbook, 'sheets'), 'sheet').map(s => ({ name: attr(s, 'name'), sheetId: numAttr(s, 'sheetId'), rId: attr(s, 'r:id'), state: attr(s, 'state') ?? 'visible' }));
  const definedNames = { sheetOrder: sheetEntries.map(s => s.name), items: children(child(workbook, 'definedNames'), 'definedName').map(n => ({ name: attr(n, 'name'), localSheetId: numAttr(n, 'localSheetId'), hidden: boolAttr(n, 'hidden'), text: n.text.trim() })) };

  const sheets = sheetEntries.map(entry => readSheet(pkg, entry, workbookRels, definedNames));

  // --- VBA
  const vbaPart = [...workbookRels.values()].find(r => r.type.endsWith('/vbaProject'))?.target ?? (pkg.has('xl/vbaProject.bin') ? 'xl/vbaProject.bin' : null);
  let vbaProject = null;
  if (vbaPart && pkg.has(vbaPart)) {
    const bytes = readZipEntries(buffer, n => n === vbaPart, { maxEntryBytes: MAX_XML_PART_BYTES }).get(vbaPart);
    vbaProject = { part: vbaPart, bytes: pkg.sizes.get(vbaPart), sha256: bytes ? crypto.createHash('sha256').update(bytes).digest('hex') : null, signed: pkg.has('xl/vbaProjectSignature.bin') || pkg.names('xl/vbaProjectSignature').length > 0 };
  }
  const contentTypes = pkg.xml('[Content_Types].xml');
  const macroEnabled = children(contentTypes, 'Override').some(o => (attr(o, 'ContentType') ?? '').includes('macroEnabled'));

  const flatObjects = sheets.flatMap(s => s.objects ?? []);
  const everyObject = list => list.flatMap(o => o.kind === 'group' ? [o, ...everyObject(o.members)] : [o]);
  const objects = everyObject(flatObjects);
  const sum = fn => sheets.reduce((n, s) => n + fn(s), 0);

  const media = pkg.names('xl/media/').map(name => ({ part: name, bytes: pkg.sizes.get(name) }));
  const embeddings = pkg.names('xl/embeddings/').map(name => ({ part: name, bytes: pkg.sizes.get(name) }));
  const theme = pkg.has('xl/theme/theme1.xml');
  const styles = pkg.xml('xl/styles.xml');

  const totals = {
    sheets: sheets.length,
    charts: sum(s => s.charts?.length ?? 0),
    chartObjects: objects.filter(o => o.kind === 'chart').length,
    shapes: objects.filter(o => o.kind === 'shape' || o.kind === 'connector').length,
    groups: objects.filter(o => o.kind === 'group').length,
    pictures: objects.filter(o => o.kind === 'picture').length,
    smartArt: objects.filter(o => o.kind === 'smartart').length,
    activeX: sum(s => s.activeX?.length ?? 0),
    formControls: sum(s => Math.max(s.formControls?.length ?? 0, (s.features?.legacyControls ?? 0) - (s.activeX?.length ?? 0))),
    printAreas: sum(s => s.print?.areas?.length ?? 0),
    printTitles: sum(s => s.print?.titles?.length ?? 0),
    pageSetups: sum(s => (s.print?.pageSetup ? 1 : 0)),
    conditionalFormatRules: sum(s => s.features?.conditionalFormatting?.rules ?? 0),
    dataValidations: sum(s => s.features?.dataValidations ?? 0),
    sparklineGroups: sum(s => s.features?.sparklineGroups ?? 0),
    pivotTables: sum(s => s.features?.pivotTables?.length ?? 0),
    tables: sum(s => s.features?.tables?.length ?? 0),
    oleObjects: sum(s => s.features?.oleObjects ?? 0) + embeddings.length,
    freezePanes: sum(s => (s.features?.freezePanes ? 1 : 0)),
    media: media.length,
  };

  return {
    schemaVersion: 1,
    workbookPart,
    macroEnabled,
    vbaProject,
    calculation: { date1904: boolAttr(child(workbook, 'workbookPr'), 'date1904'), calcMode: attr(child(workbook, 'calcPr'), 'calcMode') },
    workbookView: { activeTab: numAttr(child(child(workbook, 'bookViews'), 'workbookView'), 'activeTab', 0) },
    hasTheme: theme, hasStyles: Boolean(styles),
    chartsheets: sheets.filter(s => s.kind === 'chartsheet').map(s => s.name),
    dialogSheets: sheets.filter(s => s.kind === 'dialogsheet').map(s => s.name),
    macroSheets: sheets.filter(s => s.kind === 'macrosheet').map(s => s.name),
    sheets, media, embeddings, totals,
  };
}

/**
 * Matrice de couverture : pour chaque famille détectée, combien d'éléments existent et leur statut.
 * `inventoried` = détecté et conservé uniquement dans l'archive d'origine ; les étapes suivantes
 * passent les familles à `imported` (modèle BERKIOS) puis `rendered` (reproduites à l'écran).
 */
export function buildCoverage(inventory, status = {}) {
  const t = inventory.totals;
  const families = [
    ['vba', inventory.vbaProject ? 1 : 0, 'Projet VBA (vbaProject.bin)'],
    ['charts', t.chartObjects, 'Graphiques'],
    ['shapes', t.shapes + t.groups, 'Formes, connecteurs, groupes'],
    ['pictures', t.pictures, 'Images'],
    ['smartArt', t.smartArt, 'SmartArt'],
    ['activeX', t.activeX, 'Contrôles ActiveX'],
    ['formControls', t.formControls, 'Contrôles de formulaire'],
    ['printAreas', t.printAreas + t.printTitles, 'Zones d’impression et titres'],
    ['pageSetup', t.pageSetups, 'Mise en page (orientation, papier, échelle)'],
    ['conditionalFormatting', t.conditionalFormatRules, 'Formats conditionnels'],
    ['dataValidations', t.dataValidations, 'Validations de données'],
    ['sparklines', t.sparklineGroups, 'Graphiques sparkline'],
    ['pivotTables', t.pivotTables, 'Tableaux croisés dynamiques'],
    ['oleObjects', t.oleObjects, 'Objets OLE incorporés'],
    ['freezePanes', t.freezePanes, 'Volets figés'],
  ];
  const coverage = {};
  for (const [key, found, label] of families) if (found > 0) coverage[key] = { label, found, status: status[key] ?? 'inventoried' };
  return coverage;
}

/** Diagnostics honnêtes : une ligne par famille encore non reproduite (aucun silence). */
export function coverageDiagnostics(coverage) {
  return Object.entries(coverage).filter(([, v]) => v.status === 'inventoried').map(([key, v]) => ({
    severity: 'warning', code: `OOXML_${key.replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase().replace('ACTIVE_X', 'ACTIVEX').replace('SMART_ART', 'SMARTART')}_NOT_REPRODUCED`, family: key,
    message: `${v.label} : ${v.found} élément(s) détecté(s) ; conservés intacts dans le classeur d’origine, pas encore reproduits dans le projet BERKIOS.`,
  }));
}
