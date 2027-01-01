// Moteur « site » — génère un VRAI site web statique (HTML + CSS, sans JavaScript) à partir d'un projet BERKIOS.
//
// Différence avec la cible Web de Flutter : ici chaque interface de type « page » devient un fichier HTML avec son texte
// lisible par les moteurs de recherche (titres, paragraphes, liens), ses balises <title>/description/Open Graph, une
// navigation commune, un sitemap.xml, un robots.txt et une page 404. La mise en page absolue du canevas est convertie en
// flux (lignes qui se replient sur mobile) ; les panneaux deviennent des sections qui contiennent leurs composants.
//
// Aucune compilation, aucun outil externe : Node.js seul. Rien n'est exécuté depuis le projet : tout texte est échappé
// et toute valeur de style est filtrée avant d'être écrite.
import { ADAPT_CSS, isWideCell } from "../../adaptator/site.mjs";
import { embedProjectImages } from "../../project-assets.mjs";
import { normalizeRichText, richTextHtml } from "./richtext.generated.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { isSiteComponent, renderSiteComponent, SITE_COMPONENTS_CSS, SITE_COMPONENTS_JS } from "./site-components.mjs";
import { prepareIcons } from "../common/icon.mjs";
import { safeFileName } from "../common/player.mjs";
import { createUniqueDir } from "../../folder-picker.mjs";
import { DataTable, DataTableError, renderDataTable, DATATABLE_CLIENT_JS, DATATABLE_CSS } from "./datatable.generated.mjs";
import { datePickerFromProps, renderDatePicker, DATEPICKER_CLIENT_JS, DATEPICKER_CSS } from "./datepicker.generated.mjs";
import { isTextFieldComponent, textFieldConfigOf, textFieldMarkup, TEXTFIELD_CLIENT_JS, TEXTFIELD_CSS } from "./textfield.generated.mjs";
import { isTextAreaComponent, textAreaConfigOf, textAreaInitialHtml, textAreaLayout, frameResizeCss, htmlToPlainText, TEXTAREA_CLIENT_JS, TEXTAREA_CSS } from "./textarea.generated.mjs";

export const ENGINE_ID = "site";
export const ENGINE_VERSION = "0.1.0";
export const SUPPORTED_TARGETS = ["web"];

// ───────────────────────── Utilitaires de sûreté ─────────────────────────
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const COLOR_RE = /^(#[0-9a-fA-F]{3,8}|transparent|rgba?\(\s*[\d.]+%?\s*(,\s*[\d.]+%?\s*){2,3}\)|[a-zA-Z]{3,24})$/;
const cssColor = (v, fallback = "") => (typeof v === "string" && COLOR_RE.test(v.trim()) ? v.trim() : fallback);
const cssFont = (v) => (typeof v === "string" ? v.replace(/[^\p{L}\p{N} ,'"_-]/gu, "").slice(0, 120).trim() : "");
const lines = (v) => esc(v).split(/\r?\n/).join("<br>");

export function slugify(value, fallback = "page") {
  const s = String(value || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return s || fallback;
}

/** URL externe autorisée dans un lien : http(s), mailto, tel uniquement. */
export function safeLink(url) {
  const u = String(url ?? "").trim();
  return /^(https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+|tel:[+\d\s().-]{3,30})$/i.test(u) ? u : "";
}

function siteBase(raw) {
  const u = String(raw ?? "").trim();
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(u)) return "";
  try { const x = new URL(u); return `${x.origin}${x.pathname.replace(/\/+$/, "")}`; } catch { return ""; }
}

// ───────────────────────── Pages et adresses ─────────────────────────
/** Interfaces de type « page » ; l'interface principale devient index.html, les autres <slug>/index.html. */
export function planPages(project) {
  const interfaces = Array.isArray(project.interfaces) ? project.interfaces : [];
  let pages = interfaces.filter((i) => i && (i.kind === undefined || i.kind === "page"));
  if (!pages.length && Array.isArray(project.widgets)) {
    pages = [{ id: "main", name: project.name || "Accueil", kind: "page", canvas: project.canvas || {}, widgets: project.widgets }];
  }
  const mainIndex = Math.max(0, pages.findIndex((p) => p.id === project.mainInterfaceId));
  const ordered = pages.length ? [pages[mainIndex], ...pages.filter((_, i) => i !== mainIndex)] : [];
  const used = new Set(["assets"]);
  return ordered.map((page, i) => {
    let slug = i === 0 ? "" : slugify(page.seo?.slug || page.name, `page-${i + 1}`);
    if (i > 0) { let base = slug, n = 2; while (used.has(slug)) slug = `${base}-${n++}`; used.add(slug); }
    return { page, slug, file: i === 0 ? "index.html" : `${slug}/index.html`, prefix: i === 0 ? "" : "../" };
  });
}

// ───────────────────────── Mise en page : arbre de panneaux + lignes ─────────────────────────
const rect = (w) => ({ x: num(w.x), y: num(w.y), w: Math.max(1, num(w.width, 1)), h: Math.max(1, num(w.height, 1)) });
const contains = (outer, inner) => inner.x >= outer.x - 2 && inner.y >= outer.y - 2 && inner.x + inner.w <= outer.x + outer.w + 2 && inner.y + inner.h <= outer.y + outer.h + 2;

/** Un composant est contenu par le plus petit panneau, strictement plus grand que lui, qui l'enveloppe. */
function buildTree(widgets) {
  const nodes = widgets.map((w) => ({ w, r: rect(w), children: [] }));
  const roots = [];
  for (const node of nodes) {
    let best = null;
    for (const cand of nodes) {
      if (cand === node || cand.w.type !== "panel" || isNavComponent(cand.w) || isSiteComponent(cand.w) || isTextAreaComponent(cand.w)) continue;
      if (cand.r.w * cand.r.h <= node.r.w * node.r.h) continue;
      if (!contains(cand.r, node.r)) continue;
      if (!best || cand.r.w * cand.r.h < best.r.w * best.r.h) best = cand;
    }
    (best ? best.children : roots).push(node);
  }
  return roots;
}

/** Regroupe en lignes les composants qui se recouvrent verticalement ; chaque ligne est triée de gauche à droite. */
function toRows(nodes) {
  const sorted = [...nodes].sort((a, b) => a.r.y - b.r.y || a.r.x - b.r.x);
  const rows = [];
  for (const n of sorted) {
    const row = rows[rows.length - 1];
    if (row && n.r.y < row.bottom - 4) { row.items.push(n); row.bottom = Math.max(row.bottom, n.r.y + n.r.h); }
    else rows.push({ items: [n], top: n.r.y, bottom: n.r.y + n.r.h });
  }
  for (const row of rows) row.items.sort((a, b) => a.r.x - b.r.x);
  return rows;
}

// ───────────────────────── Rendu des composants ─────────────────────────
function textStyle(w, extra = "") {
  const s = w.style || {};
  const parts = [];
  const color = cssColor(s.color); if (color) parts.push(`color:${color}`);
  const bg = cssColor(s.background); if (bg && bg !== "transparent") parts.push(`background:${bg}`);
  if (num(s.fontSize) > 0) parts.push(`font-size:${clamp(num(s.fontSize), 8, 96)}px`);
  if (s.fontWeight === "bold") parts.push("font-weight:700");
  if (["left", "center", "right"].includes(s.align)) parts.push(`text-align:${s.align}`);
  if (num(s.radius) > 0) parts.push(`border-radius:${clamp(num(s.radius), 0, 999)}px`);
  const bc = cssColor(s.borderColor);
  if (num(s.borderWidth) > 0 && bc) parts.push(`border:${clamp(num(s.borderWidth), 0, 12)}px ${["dashed", "dotted", "double"].includes(s.borderStyle) ? s.borderStyle : "solid"} ${bc}`);
  const ff = cssFont(s.fontFamily); if (ff) parts.push(`font-family:${ff}`);
  if (s.fontStyle === "italic") parts.push("font-style:italic");
  if (s.textDecoration === "underline") parts.push("text-decoration:underline");
  if (extra) parts.push(extra);
  return parts.length ? ` style="${esc(parts.join(";"))}"` : "";
}

function parseRows(text) {
  return String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.split(";").map((c) => c.trim()));
}

function renderTable(w, warn) {
  const rows = parseRows(w.tableRowsText);
  const cols = Array.isArray(w.tableColumns) && w.tableColumns.length ? w.tableColumns : (rows.length ? rows.shift().map((c, i) => c || `Colonne ${i + 1}`) : []);
  if (w.binding?.modelId && !rows.length) warn("table-bound");
  if (!cols.length && !rows.length) return "";
  const head = cols.length ? `<thead><tr>${cols.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>` : "";
  const body = `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
  return `<div class="table-wrap" data-widget="${esc(w.id)}"${textStyle(w, "")}><table>${w.text ? `<caption>${esc(w.text)}</caption>` : ""}${head}${body}</table></div>`;
}

/** DataTable : tableau complet dans le HTML (lisible sans JavaScript et indexable), puis activé dans le navigateur (tri, recherche, pages, sélection). */
function renderDataTableSite(w, ctx) {
  const options = {
    selection: w.dtSelection ?? "none", density: w.dtDensity ?? "normal", striped: w.dtStriped !== false, searchable: w.dtSearchable !== false,
    pageSize: Number.isInteger(w.dtPageSize) ? w.dtPageSize : 10, stickyHeader: w.dtStickyHeader !== false, rowNumbers: w.dtRowNumbers === true,
    editable: false, resizable: false, ...(w.dtEmptyText ? { emptyText: w.dtEmptyText } : {}),
  };
  const build = (opts) => {
    const t = new DataTable(opts);
    try {
      if (String(w.dtColumns || "").trim()) t.setColumns(w.dtColumns);
      const data = String(w.dtData || "").trim();
      if (data) { if (data.startsWith("[")) t.setRows(data); else t.setCsv(data); }
    } catch (error) { if (!(error instanceof DataTableError)) throw error; ctx.warn("datatable-invalid"); t.notice = error.message; }
    return t;
  };
  if (!String(w.dtColumns || "").trim() && !String(w.dtData || "").trim()) ctx.warn("datatable-empty");
  const id = `dt-${slugify(w.id || w.name, "tableau")}`;
  const label = String(w.text || w.name || "Tableau de données");
  // Version sans JavaScript : toutes les lignes, sans pagination ni sélection.
  const staticTable = build({ ...options, pageSize: 0, selection: "none", searchable: false });
  const html = renderDataTable(staticTable, { id, label, title: w.text ? String(w.text) : undefined });
  const config = JSON.stringify({ id, label, title: w.text ? String(w.text) : "", columns: String(w.dtColumns || ""), data: String(w.dtData || ""), options }).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  ctx.state.dataTable = true;
  return `<div class="dt-site" data-dt-site="${esc(id)}"><div class="dt-site-view">${html}</div><script type="application/json" data-dt-config>${config}</script></div>`;
}

/** DatePicker : version sans JavaScript (champ ou calendrier lisible) puis activation dans le navigateur (calendrier, molettes, listes, clavier). */
const DP_PROP_KEYS = ["dpStyle", "dpMode", "dpValue", "dpEnd", "dpMin", "dpMax", "dpFormat", "dpLocale", "dpFirstDay", "dpWeekNumbers", "dpTodayButton", "dpClearButton", "dpShortcuts", "dpReadOnly", "dpPlaceholder", "dpAccent", "dpDensity", "dpDisabledDays", "dpDisabledDates", "dpMarks", "dpYearMin", "dpYearMax", "dpStripDays"];
function renderDatePickerSite(w, ctx) {
  const props = {};
  for (const k of DP_PROP_KEYS) if (w[k] !== undefined) props[k] = w[k];
  const picker = datePickerFromProps(props);
  if (picker.notice) ctx.warn("datepicker-invalid");
  const id = `dp-${slugify(w.id || w.name, "date")}`;
  const title = w.text ? String(w.text) : "";
  const label = String(w.text || w.name || "Date");
  const html = renderDatePicker(picker, { id, title, label });
  const config = JSON.stringify({ id, title, label, props }).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  ctx.state.datePicker = true;
  const width = Number.isFinite(Number(w.width)) && Number(w.width) > 0 ? Math.round(Number(w.width)) : 320;
  return `<div class="dp-site" data-dp-site="${esc(id)}" style="max-width:min(100%,${width}px)"><div class="dp-site-view">${html}</div><script type="application/json" data-dp-config>${config}</script></div>`;
}

/**
 * TextArea (zone de texte multiligne, saisie enrichie) : le contenu initial est écrit dans la page (lisible et indexable),
 * puis activé dans le navigateur (saisie, barre d'outils, raccourcis). Sans JavaScript, une zone modifiable se replie sur
 * un <textarea> natif ; une zone en lecture seule reste un simple bloc de texte mis en forme.
 * La mise en page (alignements, orientation, bordures, effets) vient du même code que le Studio (textarea.generated.mjs).
 */
function renderTextAreaSite(w, ctx) {
  const cfg = textAreaConfigOf(w);
  const layout = textAreaLayout(cfg);
  const id = `ta-${slugify(w.id || w.name, "zone-de-texte")}`;
  const label = String(w.text || "").trim();
  const content = textAreaInitialHtml(cfg);
  const plain = htmlToPlainText(content);
  const editable = !cfg.readOnly;
  const s = w.style || {};
  const font = [];
  const color = cssColor(s.color); if (color) font.push(`color:${color}`);
  if (num(s.fontSize) > 0) font.push(`font-size:${clamp(num(s.fontSize), 8, 96)}px`);
  const ff = cssFont(s.fontFamily); if (ff) font.push(`font-family:${ff}`);
  if (s.fontWeight === "bold") font.push("font-weight:700");
  if (s.fontStyle === "italic") font.push("font-style:italic");
  const height = clamp(Math.round(num(w.height, 120)), 64, 1200);
  const rootStyle = [`--ta-accent:${cfg.effectColor}`, `min-height:${height}px`, ...font].join(";");
  const frameStyle = `${layout.frame};${frameResizeCss(cfg)}`;
  const field = slugify(w.name || w.id, "zone-de-texte");
  if (editable) ctx.warn("form");
  ctx.state.textArea = true;
  const config = JSON.stringify({ ...cfg, html: "" });
  const placeholder = cfg.placeholder || "";
  return `<div class="ta-site ta-root" data-textarea-root data-ta-site="${esc(id)}"${editable ? " data-ta-editable" : ""} data-ta-config="${esc(config)}" style="${esc(rootStyle)}">`
    + (label ? `<label class="ta-label" id="${esc(id)}-label"${editable ? ` for="${esc(id)}-fallback"` : ""}>${esc(label)}</label>` : "")
    + `<div class="ta-frame ${layout.classes.join(" ")}" style="${esc(frameStyle)}"><div class="ta-scroll" style="${esc(layout.scroll)}"><div class="ta-editor${plain === "" ? " is-empty" : ""}" contenteditable="false" role="textbox" aria-multiline="true"${editable ? "" : ' aria-readonly="true"'} ${label ? `aria-labelledby="${esc(id)}-label"` : 'aria-label="Zone de texte"'} data-placeholder="${esc(placeholder)}" style="${esc(layout.editor)}">${content}</div></div></div>`
    + (editable ? `<textarea class="ta-fallback" id="${esc(id)}-fallback" name="${esc(field)}" rows="5"${cfg.maxLength ? ` maxlength="${cfg.maxLength}"` : ""} placeholder="${esc(placeholder)}" spellcheck="${cfg.spellcheck}">${esc(plain)}</textarea><textarea class="ta-shadow" hidden tabindex="-1" aria-hidden="true" name="${esc(field)}-valeur">${esc(plain)}</textarea>` : "")
    + `<small class="ta-status" role="status" aria-live="polite"></small></div>`;
}

/**
 * Champ de texte simple (TextField) : même HTML et même CSS que le Studio (textfield.generated.mjs).
 * Sans JavaScript : libellé flottant, bouton d'effacement, décoration et mise en page fonctionnent (CSS seul) ;
 * les suggestions se replient sur une <datalist> native. Avec JavaScript (textfield.js) : casse, espaces, compteur, suggestions.
 */
const rich = (w, text) => w.richText ? richTextHtml(text, normalizeRichText(w.richText)) : lines(text);

function renderTextFieldSite(w, ctx) {
  const cfg = textFieldConfigOf(w);
  const id = `tf-${slugify(w.id || w.name, "champ-de-texte")}`;
  const s = w.style || {};
  const v = w.validation || {};
  const kind = ["email", "tel", "url"].includes(w.inputKind) ? w.inputKind : "text";
  const rootStyle = [];
  const ff = cssFont(s.fontFamily); if (ff) rootStyle.push(`font-family:${ff}`);
  if (s.fontStyle === "italic") rootStyle.push("font-style:italic");
  const maxLength = num(v.maxLength) > 0 ? Math.min(100000, Math.round(num(v.maxLength))) : 0;
  const controlAttrs = [
    num(v.minLength) > 0 ? `minlength="${Math.min(100000, Math.round(num(v.minLength)))}"` : "",
    typeof v.pattern === "string" && v.pattern && v.pattern.length <= 200 ? `pattern="${esc(v.pattern)}"` : "",
    cfg.suggestions.length ? `list="${esc(id)}-dl"` : "",
  ].filter(Boolean).join(" ");
  ctx.warn("form");
  ctx.state.textField = true;
  const html = textFieldMarkup({
    id, cfg, label: String(w.text ?? ""), labelHtml: w.richText ? rich(w, String(w.text ?? "")) : undefined, value: "", type: kind, interactive: true, name: slugify(w.name || w.id, "champ-de-texte"),
    style: { background: cssColor(s.background) || undefined, color: cssColor(s.color) || undefined, fontSize: num(s.fontSize) > 0 ? clamp(num(s.fontSize), 8, 96) : undefined, fontWeight: s.fontWeight, borderColor: cssColor(s.borderColor) || undefined, borderWidth: num(s.borderWidth, 1), radius: num(s.radius, 8) },
    maxLength, required: v.required === true, controlAttrs, rootClass: "tf-site", rootStyle: esc(rootStyle.join(";")),
  });
  const datalist = cfg.suggestions.length ? `<datalist id="${esc(id)}-dl">${cfg.suggestions.map((o) => `<option value="${esc(o)}"></option>`).join("")}</datalist>` : "";
  return html + datalist;
}

function renderChart(w) {
  const labels = Array.isArray(w.chartLabels) ? w.chartLabels : []; const values = Array.isArray(w.chartValues) ? w.chartValues : [];
  if (!labels.length) return "";
  return `<figure class="chart"><figcaption>${esc(w.text || "Graphique")}</figcaption><table><thead><tr><th scope="col">Catégorie</th><th scope="col">Valeur</th></tr></thead><tbody>${labels.map((l, i) => `<tr><td>${esc(l)}</td><td>${esc(values[i] ?? "")}</td></tr>`).join("")}</tbody></table></figure>`;
}

/**
 * @param {object} ctx { warn(key), pageById: Map<id, plannedPage>, prefix, state: { h1Used:boolean } }
 * @returns {string} HTML de l'élément (sans conteneur de ligne)
 */
function renderLeaf(w, ctx) {
  const text = String(w.text ?? "");
  if (isTextAreaComponent(w)) return renderTextAreaSite(w, ctx);
  if (w.type === "input" && isTextFieldComponent(w)) return renderTextFieldSite(w, ctx);
  switch (w.type) {
    case "image": {
      const asset = ctx.assets.add(w.imageSrc);
      if (!asset) { ctx.warn("image-empty"); return ""; }
      const fit = ["cover", "fill", "contain"].includes(w.imageFit) ? w.imageFit : "contain";
      const width = Math.max(1, Math.round(num(w.width, 1))); const height = Math.max(1, Math.round(num(w.height, 1)));
      // width/height = dimensions d'origine du cadre : le navigateur réserve la place avant le chargement (pas de saut de page).
      const img = `<img src="${esc(ctx.prefix + asset)}" alt="${esc(w.imageAlt || "")}" width="${width}" height="${height}" loading="lazy" decoding="async" style="object-fit:${fit}">`;
      const a = w.buttonAction || {};
      if (a.type === "open-interface" && a.targetInterfaceId && ctx.pageById.has(a.targetInterfaceId)) {
        const t = ctx.pageById.get(a.targetInterfaceId);
        return `<a href="${esc(t.slug ? `${ctx.prefix}${t.slug}/` : (ctx.prefix || "./"))}">${img}</a>`;
      }
      if (a.type === "open-link" && safeLink(a.linkUrl)) {
        const url = safeLink(a.linkUrl);
        return `<a href="${esc(url)}"${/^https?:/i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : ""}>${img}</a>`;
      }
      return img;
    }
    case "video": {
      // v0.7.290 : lecteur vidéo. Un site statique n'exécute pas BERKIOS CODE : la barre de contrôle du navigateur est toujours affichée.
      const embedded = ctx.assets.addVideo(w.videoSrc);
      const online = !embedded && isHttpVideoUrl(w.videoSrc) ? String(w.videoSrc) : "";
      if (!embedded && !online) { ctx.warn("video-empty"); return ""; }
      const poster = ctx.assets.add(w.videoPoster);
      const fit = ["cover", "fill", "contain"].includes(w.videoFit) ? w.videoFit : "contain";
      const width = Math.max(1, Math.round(num(w.width, 1))); const height = Math.max(1, Math.round(num(w.height, 1)));
      const autoplay = w.videoAutoplay === true;
      const attrs = [`controls`, `preload="metadata"`, `playsinline`, w.videoLoop ? "loop" : "", w.videoMuted || autoplay ? "muted" : "", autoplay ? "autoplay" : "",
        poster ? `poster="${esc(ctx.prefix + poster)}"` : ""].filter(Boolean).join(" ");
      return `<video src="${esc(embedded ? ctx.prefix + embedded : online)}" ${attrs} width="${width}" height="${height}" aria-label="${esc(text)}" style="object-fit:${fit}">${esc(text || "Votre navigateur ne sait pas lire cette vidéo.")}</video>`;
    }
    case "label": {
      if (!text.trim()) return ctx.setTargets?.has(w.id) ? `<p class="live" aria-live="polite"${textStyle(w)}></p>` : "";
      const size = num(w.style?.fontSize, 14); const bold = w.style?.fontWeight === "bold";
      let tag = "p";
      if (size >= 24 && !ctx.state.h1Used) { tag = "h1"; ctx.state.h1Used = true; }
      else if (size >= 20) tag = "h2";
      else if (size >= 16 && bold) tag = "h3";
      return `<${tag}${textStyle(w)}>${(w.richText ? richTextHtml(text, normalizeRichText(w.richText)) : lines(text))}</${tag}>`;
    }
    case "button": {
      const a = w.buttonAction || {};
      const label = text.trim() ? (w.richText ? richTextHtml(text, normalizeRichText(w.richText)) : lines(text)) : "Lien";
      if (w.componentId === "navigation.back" || w.componentId === "navigation.forward") {
        // Historique du navigateur : le bouton n'apparaît que si JavaScript est disponible (nav.js le révèle).
        ctx.state.navJs = true;
        const back = w.componentId === "navigation.back";
        return `<button type="button" class="btn" data-nav-history="${back ? -1 : 1}" hidden${textStyle(w)}>${text.trim() ? label : back ? "Retour" : "Suivant"}</button>`;
      }
      if (a.type === "open-interface" && a.targetInterfaceId && ctx.pageById.has(a.targetInterfaceId)) {
        const t = ctx.pageById.get(a.targetInterfaceId);
        return `<a class="btn" href="${esc(t.slug ? `${ctx.prefix}${t.slug}/` : (ctx.prefix || "./"))}"${textStyle(w)}>${label}</a>`;
      }
      if (a.type === "open-link" && safeLink(a.linkUrl)) {
        const url = safeLink(a.linkUrl);
        return `<a class="btn" href="${esc(url)}"${/^https?:/i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : ""}${textStyle(w)}>${label}</a>`;
      }
      const rt = ctx.runtime ? (w.runtimeAction?.entry || (Array.isArray(w.runtimeEvents) ? w.runtimeEvents.find((e) => e.trigger === "ui.click")?.entry : "")) : "";
      if (rt) { ctx.state.runtime = true; return `<button type="button" class="btn" data-runtime-action="${esc(rt)}"${textStyle(w)}>${label}</button>`; }
      const exported = siteActions(w, ctx);
      if (exported.skipped) ctx.warn("script-partial");
      if (exported.actions.length) {
        const only = exported.actions.length === 1 && exported.actions[0].t === "go" ? exported.actions[0] : null;
        if (only) return `<a class="btn" href="${esc(only.href)}"${textStyle(w)}>${label}</a>`;
        ctx.state.navJs = true;
        return `<button type="button" class="btn" data-actions="${esc(JSON.stringify(exported.actions))}"${textStyle(w)}>${label}</button>`;
      }
      ctx.warn("button-dead");
      return "";
    }
    case "input": {
      ctx.warn("form");
      const catalog = String(w.catalogType || "").toLowerCase();
      const type = /date/.test(catalog) ? "date" : /password|mot de passe/.test(catalog) ? "password" : /time|heure/.test(catalog) ? "time" : /e-?mail|courriel/.test(catalog) ? "email" : "text";
      return `<label class="field"><span class="sr-only">${esc(text)}</span><input type="${type}" placeholder="${esc(text)}"></label>`;
    }
    case "checkbox": case "switch":
      ctx.warn("form");
      return `<label class="check"><input type="checkbox"${w.type === "switch" ? ' role="switch"' : ""}> <span>${rich(w, text)}</span></label>`;
    case "dropdown": case "select": {
      ctx.warn("form");
      const opts = Array.isArray(w.options) && w.options.length ? w.options : [];
      return `<label class="field"><span class="sr-only">${esc(text)}</span><select>${text ? `<option value="">${esc(text)}</option>` : ""}${opts.map((o) => `<option>${esc(o)}</option>`).join("")}</select></label>`;
    }
    case "radio": {
      ctx.warn("form");
      const opts = Array.isArray(w.options) ? w.options : [];
      const name = `r-${slugify(w.id || w.name, "radio")}`;
      return `<fieldset class="radios">${text ? `<legend>${rich(w, text)}</legend>` : ""}${opts.map((o) => `<label><input type="radio" name="${esc(name)}"> ${esc(o)}</label>`).join("")}</fieldset>`;
    }
    case "slider":
      ctx.warn("form");
      return `<label class="field"><span>${rich(w, text)}</span><input type="range" min="${num(w.min, 0)}" max="${num(w.max, 100)}" step="${num(w.step, 1) || 1}"></label>`;
    case "table": return renderTable(w, ctx.warn);
    case "chart": return renderChart(w);
    case "datatable": return renderDataTableSite(w, ctx);
    case "datepicker": return renderDatePickerSite(w, ctx);
    case "kpi": {
      const value = w.kpiValue !== undefined ? `${w.kpiValue}${w.kpiUnit ? ` ${w.kpiUnit}` : ""}` : "";
      return `<div class="kpi"${textStyle(w)}>${value ? `<strong>${esc(value)}</strong>` : ""}${text ? `<span>${rich(w, text)}</span>` : ""}</div>`;
    }
    default:
      ctx.warn(`unsupported:${w.type}`);
      return "";
  }
}

// ───────────────────────── Actions exportées (boutons, menus) ─────────────────────────
const idxCache = new WeakMap();
/** Index des composants de la page courante : référence (id ou nom, sans casse) → id. */
function pageRefs(ctx) {
  const m = new Map();
  for (const w of ctx.pageWidgets || []) { if (w?.id) { m.set(String(w.id).toLocaleLowerCase("fr"), w.id); if (w.name && !m.has(String(w.name).toLocaleLowerCase("fr"))) m.set(String(w.name).toLocaleLowerCase("fr"), w.id); } }
  return m;
}
function findPage(ref, ctx) {
  const key = String(ref).trim().replace(/^@/, "").toLocaleLowerCase("fr");
  return [...ctx.pageById.values()].find((p) => String(p.page.id).toLocaleLowerCase("fr") === key || String(p.page.name || "").toLocaleLowerCase("fr") === key);
}
/** Arguments entre guillemets d'une ligne de script (null si la ligne n'est pas de la forme « commande "a" "b" »). */
function scriptArgs(rest) {
  const args = []; const re = /\s*"((?:[^"\\]|\\.)*)"/y; let pos = 0;
  while (pos < rest.length) { re.lastIndex = pos; const m = re.exec(rest); if (!m) return rest.slice(pos).trim() === "" ? args : null; args.push(m[1].replace(/\\(.)/g, "$1")); pos = re.lastIndex; }
  return args;
}
const SCRIPT_CMD = { set: "set", valeur: "set", definir: "set", "définir": "set", show: "show", afficher: "show", hide: "hide", masquer: "hide", toggle: "toggle", basculer: "toggle", goto: "go", aller: "go", go: "go", naviguer: "go" };
/**
 * Actions d'un composant exportables en JavaScript : action du bouton (afficher / masquer / basculer / retour) et corps de
 * « quand clic » du script (set, afficher, masquer, basculer, aller) avec des valeurs littérales. Le reste est compté dans `skipped`.
 */
function siteActions(w, ctx) {
  const refs = pageRefs(ctx); const actions = []; let skipped = 0;
  const push = (t, ref, extra = {}) => { const id = refs.get(String(ref).trim().toLocaleLowerCase("fr")); if (!id) { skipped++; return; } actions.push({ t, id, ...extra }); };
  const a = w.buttonAction || {};
  if (["show-widget", "hide-widget", "toggle-widget"].includes(a.type) && a.targetWidgetId) push(a.type.split("-")[0], a.targetWidgetId);
  if (a.type === "close-interface") { ctx.state.navJs = true; actions.push({ t: "back" }); }
  const source = typeof w.script?.source === "string" ? w.script.source : "";
  let inClick = false;
  for (const raw of source.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) { inClick = /^(quand|when|on)\s+(clic|click)\s*$/i.test(raw.trim()); continue; }
    if (!inClick) continue;
    const m = /^\s*([\p{L}_-]+)\s*(.*)$/u.exec(raw); if (!m) { skipped++; continue; }
    const cmd = SCRIPT_CMD[m[1].toLocaleLowerCase("fr")]; const args = scriptArgs(m[2]);
    if (!cmd || !args || args.some((x) => /\$|\{/.test(x))) { skipped++; continue; }
    if (cmd === "set" && args.length === 2 && !args[0].startsWith("$")) push("set", args[0], { v: args[1] });
    else if (["show", "hide", "toggle"].includes(cmd) && args.length === 1) push(cmd, args[0]);
    else if (cmd === "go" && args.length === 1) { const p = findPage(args[0], ctx); if (p) actions.push({ t: "go", href: pageHref(p, ctx) }); else skipped++; }
    else skipped++;
  }
  return { actions, skipped };
}

// ───────────────────────── Navigation & menus ─────────────────────────
const NAV_COMPONENTS = new Set(["navigation.tabbar", "layout.sidebar.navigation", "navigation.breadcrumb.trail", "navigation.contextmenu", "navigation.pagination"]);
const isNavComponent = (w) => Boolean(w) && w.type === "panel" && NAV_COMPONENTS.has(w.componentId);
const TABLE_PAGE_SIZE = 8; // identique à l'aperçu du Studio

const pageHref = (page, ctx) => (page.slug ? `${ctx.prefix}${page.slug}/` : (ctx.prefix || "./"));

/** Pages ciblées par les options « Libellé|@interface » ; à défaut, toutes les pages du site. */
function navTargets(w, ctx) {
  const pages = [...ctx.pageById.values()];
  const out = [];
  for (const option of Array.isArray(w.options) ? w.options : []) {
    const [rawLabel, rawTarget = ""] = String(option).split("|");
    const ref = rawTarget.trim().replace(/^@/, "").toLocaleLowerCase("fr");
    const page = pages.find((p) => String(p.page.id).toLocaleLowerCase("fr") === ref || String(p.page.name || "").toLocaleLowerCase("fr") === ref);
    if (page) out.push({ page, label: rawLabel.trim() || String(page.page.name || "Page") });
  }
  return out.length ? out : pages.map((page) => ({ page, label: String(page.page.name || "Page") }));
}

function pageWindow(page, count) {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const keep = new Set([1, count, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => keep.add(n));
  if (page >= count - 2) [count - 1, count - 2, count - 3].forEach((n) => keep.add(n));
  const sorted = [...keep].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
  const out = [];
  sorted.forEach((n, i) => { if (i && n - sorted[i - 1] > 1) out.push("…"); out.push(n); });
  return out;
}

function renderNavComponent(w, ctx) {
  const text = String(w.text ?? "").trim();
  const current = ctx.current;
  const link = (t, cur) => `<a href="${esc(pageHref(t.page, ctx))}"${cur ? ' aria-current="page"' : ""}>${esc(t.label)}</a>`;
  switch (w.componentId) {
    case "navigation.tabbar": {
      const items = navTargets(w, ctx).map((t) => `<li>${link(t, t.page === current)}</li>`).join("");
      return `<nav class="nav-tabs" aria-label="${esc(text || "Onglets")}"${textStyle(w)}><ul>${items}</ul></nav>`;
    }
    case "layout.sidebar.navigation": {
      const items = navTargets(w, ctx).map((t) => `<li>${link(t, t.page === current)}</li>`).join("");
      return `<nav class="nav-side" aria-label="${esc(text || "Navigation")}"${textStyle(w)}>${text ? `<strong class="nav-title">${esc(text)}</strong>` : ""}<ul>${items}</ul></nav>`;
    }
    case "navigation.breadcrumb.trail": {
      // Un site statique n'a pas d'historique de visite : le chemin est « page d'accueil › page courante ».
      const home = [...ctx.pageById.values()][0];
      const trail = [];
      if (home && home !== current) trail.push(`<li>${link({ page: home, label: String(home.page.name || "Accueil") }, false)}</li>`);
      if (current) trail.push(`<li><span aria-current="page">${esc(String(current.page.name || "Page"))}</span></li>`);
      // Progressif : nav.js remplace ce chemin par les pages réellement visitées (mémorisées dans le navigateur).
      const pages = [...ctx.pageById.values()].map((p) => ({ id: p.page.id, name: String(p.page.name || "Page"), href: pageHref(p, ctx) }));
      return `<nav class="nav-crumb" aria-label="Fil d’Ariane" data-crumb data-pages="${esc(JSON.stringify(pages))}"${textStyle(w)}><ol>${trail.join("")}</ol></nav>`;
    }
    case "navigation.contextmenu": {
      const items = [];
      for (const option of Array.isArray(w.options) ? w.options : []) {
        const [rawLabel, rawTarget = ""] = String(option).split("|");
        const label = rawLabel.trim(); const target = rawTarget.trim();
        if (!label) continue;
        if (target.startsWith("@")) {
          const ref = target.slice(1).toLocaleLowerCase("fr");
          const page = [...ctx.pageById.values()].find((p) => String(p.page.id).toLocaleLowerCase("fr") === ref || String(p.page.name || "").toLocaleLowerCase("fr") === ref);
          if (page) { items.push(`<li role="none"><a role="menuitem" href="${esc(pageHref(page, ctx))}">${esc(label)}</a></li>`); continue; }
        } else if (target.startsWith("#")) {
          const ref = pageRefs(ctx).get(target.slice(1).trim().toLocaleLowerCase("fr"));
          if (ref) { items.push(`<li role="none"><button type="button" role="menuitem" data-actions="${esc(JSON.stringify([{ t: "toggle", id: ref }]))}">${esc(label)}</button></li>`); continue; }
        } else if (safeLink(target)) {
          const url = safeLink(target);
          items.push(`<li role="none"><a role="menuitem" href="${esc(url)}"${/^https?:/i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : ""}>${esc(label)}</a></li>`);
          continue;
        }
        ctx.warn("menu-action");
      }
      if (!items.length) { ctx.warn("button-dead"); return ""; }
      ctx.state.navJs = true;
      return `<details class="nav-context" data-contextmenu${textStyle(w)}><summary>${esc(text || "Menu")}</summary><ul role="menu">${items.join("")}</ul></details>`;
    }
    case "navigation.pagination": {
      ctx.state.navJs = true;
      const count = clamp(Math.round(num(w.pageCount, 10)), 1, 9999);
      const page = clamp(Math.round(num(w.pageCurrent, 1)), 1, count);
      const target = typeof w.pageTargetId === "string" ? w.pageTargetId : "";
      return `<nav class="nav-pages" aria-label="${esc(text || "Pagination")}" data-pagination data-count="${count}" data-page="${page}"${target ? ` data-target="${esc(target)}" data-size="${TABLE_PAGE_SIZE}"` : ""}${textStyle(w)}><span class="nav-pages-status">Page ${page} / ${count}</span></nav>`;
    }
    default: return "";
  }
}

/** Script du site (progressif) : historique, pagination, menu contextuel. Sans lui, la page reste lisible. */
export const NAV_JS = `/* BERKIOS GRAPHIC — Navigation & menus du site (généré). */
(function () {
"use strict";
var me = document.currentScript && document.currentScript.getAttribute("data-page");
var trail = [];
try { trail = JSON.parse(sessionStorage.getItem("berkios-trail") || "[]"); if (!Array.isArray(trail)) trail = []; } catch (_) { trail = []; }
if (me) {
  var at = trail.lastIndexOf(me);
  if (at >= 0) trail = trail.slice(0, at + 1); else trail.push(me);
  try { sessionStorage.setItem("berkios-trail", JSON.stringify(trail)); } catch (_) {}
}
document.querySelectorAll("[data-crumb]").forEach(function (nav) {
  var pages = []; try { pages = JSON.parse(nav.getAttribute("data-pages") || "[]"); } catch (_) { return; }
  if (!me) return;
  var byId = {}; pages.forEach(function (p) { byId[p.id] = p; });
  var ol = document.createElement("ol");
  trail.filter(function (id) { return byId[id]; }).forEach(function (id, i, all) {
    var li = document.createElement("li"); var p = byId[id];
    if (i === all.length - 1) { var s = document.createElement("span"); s.setAttribute("aria-current", "page"); s.textContent = p.name; li.appendChild(s); }
    else { var a = document.createElement("a"); a.href = p.href; a.textContent = p.name; li.appendChild(a); }
    ol.appendChild(li);
  });
  if (ol.children.length) { nav.textContent = ""; nav.appendChild(ol); }
});
function cellOf(id) { return document.querySelector('[data-wid="' + String(id).replace(/"/g, "") + '"]'); }
function runActions(list) {
  var next = null;
  list.forEach(function (a) {
    var cell = a.id ? cellOf(a.id) : null;
    if (a.t === "show" && cell) cell.hidden = false;
    else if (a.t === "hide" && cell) cell.hidden = true;
    else if (a.t === "toggle" && cell) cell.hidden = !cell.hidden;
    else if (a.t === "set" && cell && cell.firstElementChild) cell.firstElementChild.textContent = a.v;
    else if (a.t === "back") history.back();
    else if (a.t === "go") next = a.href;
  });
  if (next) location.href = next;
}
document.addEventListener("click", function (e) {
  var el = e.target.closest("[data-actions]"); if (!el) return;
  var list; try { list = JSON.parse(el.getAttribute("data-actions") || "[]"); } catch (_) { return; }
  e.preventDefault(); runActions(list);
  var menu = el.closest("[data-contextmenu]"); if (menu) menu.open = false;
});
document.querySelectorAll("[data-nav-history]").forEach(function (b) {
  b.hidden = false;
  b.addEventListener("click", function () { history.go(Number(b.getAttribute("data-nav-history")) || 0); });
});
function windowOf(page, count) {
  if (count <= 7) { var all = []; for (var i = 1; i <= count; i++) all.push(i); return all; }
  var keep = {}; [1, count, page - 1, page, page + 1].forEach(function (n) { keep[n] = 1; });
  if (page <= 3) [2, 3, 4].forEach(function (n) { keep[n] = 1; });
  if (page >= count - 2) [count - 1, count - 2, count - 3].forEach(function (n) { keep[n] = 1; });
  var nums = Object.keys(keep).map(Number).filter(function (n) { return n >= 1 && n <= count; }).sort(function (a, b) { return a - b; });
  var out = []; nums.forEach(function (n, i) { if (i && n - nums[i - 1] > 1) out.push("…"); out.push(n); });
  return out;
}
document.querySelectorAll("[data-pagination]").forEach(function (nav) {
  var count = Number(nav.getAttribute("data-count")) || 1;
  var page = Math.min(count, Math.max(1, Number(nav.getAttribute("data-page")) || 1));
  var size = Number(nav.getAttribute("data-size")) || 8;
  var target = nav.getAttribute("data-target");
  function table() { return target ? document.querySelector('[data-widget="' + target.replace(/"/g, "") + '"] tbody') : null; }
  function mark(el, n) { el.setAttribute("data-page-go", String(n)); return el; }
  function button(label, go, opts) {
    var b = document.createElement("button"); b.type = "button"; b.className = "nav-page-btn" + (opts && opts.active ? " is-active" : "");
    b.textContent = label; mark(b, go); if (opts && opts.aria) b.setAttribute("aria-label", opts.aria);
    if (opts && opts.active) b.setAttribute("aria-current", "page"); if (opts && opts.disabled) b.disabled = true; return b;
  }
  function draw(focus) {
    nav.textContent = "";
    nav.appendChild(button("‹", "prev", { aria: "Page précédente", disabled: page <= 1 }));
    windowOf(page, count).forEach(function (n) {
      if (n === "…") { var g = document.createElement("span"); g.className = "nav-page-gap"; g.textContent = "…"; nav.appendChild(g); }
      else nav.appendChild(button(String(n), n, { active: n === page, aria: "Page " + n }));
    });
    nav.appendChild(button("›", "next", { aria: "Page suivante", disabled: page >= count }));
    var s = document.createElement("span"); s.className = "nav-pages-status"; s.setAttribute("aria-live", "polite"); s.textContent = "Page " + page + " / " + count; nav.appendChild(s);
    var body = table();
    if (body) { Array.prototype.forEach.call(body.rows, function (row, i) { row.hidden = i < (page - 1) * size || i >= page * size; }); }
    if (focus) { var active = nav.querySelector(".is-active"); if (active) active.focus(); }
  }
  nav.addEventListener("click", function (e) {
    var b = e.target.closest("[data-page-go]"); if (!b || b.disabled) return;
    var go = b.getAttribute("data-page-go"); var next = go === "prev" ? page - 1 : go === "next" ? page + 1 : Number(go);
    next = Math.min(count, Math.max(1, next)); if (next === page) return; page = next; draw(true);
    nav.dispatchEvent(new CustomEvent("berkios:pagechange", { bubbles: true, detail: { page: page, count: count } }));
  });
  var body0 = table();
  if (body0) count = Math.max(1, Math.ceil(body0.rows.length / size));
  draw(false);
});
document.querySelectorAll("[data-contextmenu]").forEach(function (menu) {
  var zone = menu.parentElement;
  if (zone) zone.addEventListener("contextmenu", function (e) { e.preventDefault(); menu.open = true; var first = menu.querySelector("a"); if (first) first.focus(); });
  menu.addEventListener("keydown", function (e) { if (e.key === "Escape") { menu.open = false; var s = menu.querySelector("summary"); if (s) s.focus(); } });
});
document.addEventListener("click", function (e) {
  document.querySelectorAll("[data-contextmenu][open]").forEach(function (m) { if (!m.contains(e.target)) m.open = false; });
});
})();
`;

const SITE_HELPERS = { esc, lines, safeLink, findPage: (ref, ctx) => findPage(ref, ctx), pageHref: (page, ctx) => pageHref(page, ctx), textStyle: (w) => textStyle(w) };
function renderNodes(nodes, container, ctx) {
  let prevBottom = container.y; let out = "";
  for (const row of toRows(nodes)) {
    const items = row.items.map((n) => {
      const inner = isSiteComponent(n.w) ? renderSiteComponent(n.w, ctx, SITE_HELPERS) : isNavComponent(n.w) ? renderNavComponent(n.w, ctx) : n.w.type === "panel" && !isTextAreaComponent(n.w) ? renderPanel(n, ctx) : renderLeaf(n.w, ctx);
      if (!inner) return "";
      const growing = n.w.type === "panel" || isTextAreaComponent(n.w) || ["table", "chart"].includes(n.w.type);
      const width = Math.round(n.r.w);
      const startHidden = ctx.hiddenAtStart?.has(n.w.id) ? " hidden" : "";
      return `<div class="cell${isWideCell(width, growing) ? " wide" : ""}" data-wid="${esc(n.w.id)}" style="flex:${growing ? "1 1" : "0 1"} ${width}px;max-width:100%"${startHidden}>${inner}</div>`;
    }).filter(Boolean);
    if (!items.length) { prevBottom = Math.max(prevBottom, row.bottom); continue; }
    const first = row.items[0].r; const last = row.items[row.items.length - 1].r;
    const left = first.x - container.x; const right = container.x + container.w - (last.x + last.w);
    const justify = items.length === 1 && Math.abs(left - right) < 24 && left > 24 ? "center" : "flex-start";
    const gap = clamp(Math.round(row.top - prevBottom), 0, 40);
    out += `<div class="row" style="margin-top:${gap}px;justify-content:${justify}">${items.join("")}</div>`;
    prevBottom = row.bottom;
  }
  return out;
}

function renderPanel(node, ctx) {
  const w = node.w;
  const inner = renderNodes(node.children, node.r, ctx);
  const text = String(w.text ?? "").trim();
  if (!inner && !text) return "";
  const heading = text && node.children.length ? `<h2 class="panel-title">${lines(text)}</h2>` : text ? `<p>${lines(text)}</p>` : "";
  return `<section class="panel"${textStyle(w)}>${heading}${inner}</section>`;
}

// ───────────────────────── Pages complètes ─────────────────────────
function firstText(widgets) {
  for (const w of [...widgets].sort((a, b) => num(a.y) - num(b.y))) {
    if (w.type === "label" && num(w.style?.fontSize, 14) < 20 && String(w.text || "").trim().length > 25) return String(w.text).replace(/\s+/g, " ").trim();
  }
  return "";
}
const trimDesc = (s) => (s.length > 160 ? `${s.slice(0, 157).replace(/\s+\S*$/, "")}…` : s);

export function renderPage({ project, planned, plan, siteUrl, warn, assets }) {
  const pwa = pwaSettings(project);
  const { page } = planned;
  const pageById = new Map(plan.map((p) => [p.page.id, p]));
  const pageWidgets = (Array.isArray(page.widgets) ? page.widgets : []).filter(Boolean);
  const ownRefs = new Map(pageWidgets.map((x) => [String(x.id).toLocaleLowerCase("fr"), x.id]));
  const revealed = new Set(); const setTargets = new Set();
  const noteTarget = (ref, kind) => { const id = ownRefs.get(String(ref).trim().toLocaleLowerCase("fr")) ?? pageWidgets.find((x) => String(x.name || "").toLocaleLowerCase("fr") === String(ref).trim().toLocaleLowerCase("fr"))?.id; if (id) (kind === "set" ? setTargets : revealed).add(id); };
  for (const x of pageWidgets) {
    const act = x.buttonAction || {};
    if (["show-widget", "toggle-widget"].includes(act.type) && act.targetWidgetId) noteTarget(act.targetWidgetId, "show");
    for (const line of String(x.script?.source || "").split(/\r?\n/)) { const m = /^\s+(?:set|valeur|definir|définir)\s+"([^"$]+)"/iu.exec(line); if (m) noteTarget(m[1], "set"); const s = /^\s+(?:show|afficher|toggle|basculer)\s+"([^"$]+)"/iu.exec(line); if (s) noteTarget(s[1], "show"); }
    for (const option of Array.isArray(x.options) && x.componentId === "navigation.contextmenu" ? x.options : []) { const t = String(option).split("|")[1]?.trim() ?? ""; if (t.startsWith("#")) noteTarget(t.slice(1), "show"); }
  }
  const hiddenAtStart = new Set();
  const usable = pageWidgets.filter((w) => {
    if (w.visible === false) { if (!revealed.has(w.id)) return false; hiddenAtStart.add(w.id); }
    if (w.hostId) { warn("hosted"); return false; }
    return true;
  });
  const canvas = page.canvas || project.canvas || {};
  const width = clamp(num(canvas.width, 1024), 320, 1600);
  const ctx = { runtime: Boolean(project.runApp), warn, pageById, assets, prefix: planned.prefix, current: planned, pageWidgets, setTargets, hiddenAtStart, state: { h1Used: false, dataTable: false, datePicker: false, textArea: false, textField: false, navJs: false, siteJs: false } };
  // Un fil d'Ariane réel suit les pages visitées : toutes les pages enregistrent leur passage (nav.js).
  const hasCrumb = (Array.isArray(project.interfaces) ? project.interfaces : []).some((i) => (Array.isArray(i?.widgets) ? i.widgets : []).some((x) => x && x.visible !== false && x.componentId === "navigation.breadcrumb.trail"));
  if (hasCrumb) ctx.state.navJs = true;
  const tree = buildTree(usable);
  const body = renderNodes(tree, { x: 0, y: 0, w: width, h: num(canvas.height, 768) }, ctx);

  const siteName = String(project.name || "Site BERKIOS");
  const seo = page.seo || {};
  const isHome = planned.file === "index.html";
  const pageName = String(page.name || siteName);
  const title = String(seo.title || (isHome ? siteName : `${pageName} — ${siteName}`)).slice(0, 70);
  const description = trimDesc(String(seo.description || firstText(usable) || project.description || "").replace(/\s+/g, " ").trim());
  const lang = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(String(project.primaryLanguage || "")) ? project.primaryLanguage : "fr";
  const canonical = siteUrl ? `${siteUrl}/${planned.slug ? `${planned.slug}/` : ""}` : "";
  const nav = plan.length > 1
    ? `<nav class="site-nav" aria-label="Navigation principale">${plan.map((p) => `<a href="${esc(p.slug ? `${planned.prefix}${p.slug}/` : (planned.prefix || "./"))}"${p === planned ? ' aria-current="page"' : ""}>${esc(p.page.name || siteName)}</a>`).join("")}</nav>`
    : "";
  const h1Fallback = ctx.state.h1Used ? "" : `<h1 class="sr-only">${esc(isHome ? siteName : pageName)}</h1>`;
  const firstImage = usable.map((x) => (x.type === "image" ? assets.add(x.imageSrc) : "")).find(Boolean);
  const ogImage = siteUrl && firstImage ? `${siteUrl}/${firstImage}` : "";
  const bg = cssColor(canvas.background, "#ffffff");
  // Image d'arrière-plan de l'interface : calque fixe derrière le contenu (taille, alignement, mosaïque et opacité réglables).
  const bgAsset = canvas.backgroundImage ? assets.add(canvas.backgroundImage) : "";
  let bgLayer = "";
  if (bgAsset) {
    const size = { stretch: "100% 100%", zoom: "contain", cover: "cover" }[canvas.backgroundSize] || "auto";
    const pos = /^(top|bottom|center)( (left|right|center))?$/.test(canvas.backgroundPosition || "") ? canvas.backgroundPosition : "center";
    const opacity = Number.isFinite(Number(canvas.backgroundOpacity)) && canvas.backgroundOpacity !== undefined ? Math.min(100, Math.max(0, Number(canvas.backgroundOpacity))) / 100 : 1;
    bgLayer = `<div class="site-bg" aria-hidden="true" style="background-image:url(${esc(planned.prefix + bgAsset)});background-size:${size};background-position:${pos};background-repeat:${canvas.backgroundRepeat === "repeat" ? "repeat" : "no-repeat"};opacity:${opacity}"></div>\n`;
  }
  const ld = isHome ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: siteName, ...(description ? { description } : {}), ...(siteUrl ? { url: `${siteUrl}/` } : {}) }).replace(/</g, "\\u003c")}</script>` : "";
  const year = new Date().getFullYear();
  const html = `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">\n` : ""}${seo.noindex ? '<meta name="robots" content="noindex">\n' : ""}${canonical ? `<link rel="canonical" href="${esc(canonical)}">\n<meta property="og:url" content="${esc(canonical)}">\n` : ""}<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(siteName)}">
<meta property="og:title" content="${esc(title)}">
${description ? `<meta property="og:description" content="${esc(description)}">\n` : ""}${ogImage ? `<meta property="og:image" content="${esc(ogImage)}">\n<meta name="twitter:card" content="summary_large_image">\n` : `<meta name="twitter:card" content="summary">\n`}
<link rel="icon" href="${esc(planned.prefix)}favicon.png">
${pwa ? `<link rel="manifest" href="${esc(planned.prefix)}manifest.webmanifest">\n<meta name="theme-color" content="${esc(pwa.themeColor)}">\n<link rel="apple-touch-icon" href="${esc(planned.prefix)}favicon.png">\n` : ""}<link rel="stylesheet" href="${esc(planned.prefix)}site.css">
${ld}
</head>
<body style="background:${esc(bg)}">
${bgLayer}<a class="skip" href="#contenu">Aller au contenu</a>
<header class="site-header"><a class="brand" href="${esc(planned.prefix || "./")}">${esc(siteName)}</a>${nav}</header>
<main id="contenu" class="page" style="max-width:${width}px">
${h1Fallback}${body}
</main>
<footer class="site-footer">© ${year} ${esc(project.author || siteName)}</footer>
${pwa ? `<script src="${esc(planned.prefix)}pwa-register.js" data-sw="${esc(planned.prefix)}sw.js" defer></script>\n` : ""}${ctx.state.dataTable ? `<script src="${esc(planned.prefix)}datatable.js" defer></script>\n` : ""}${ctx.state.datePicker ? `<script src="${esc(planned.prefix)}datepicker.js" defer></script>\n` : ""}${ctx.state.textArea ? `<script src="${esc(planned.prefix)}textarea.js" defer></script>\n` : ""}${ctx.state.textField ? `<script src="${esc(planned.prefix)}textfield.js" defer></script>\n` : ""}${ctx.state.siteJs ? `<script src="${esc(planned.prefix)}site.js" defer></script>\n` : ""}${ctx.state.runtime ? `<script src="${esc(planned.prefix)}runtime.js" defer></script>\n` : ""}${ctx.state.navJs ? `<script src="${esc(planned.prefix)}nav.js" data-page="${esc(page.id)}" defer></script>\n` : ""}</body>
</html>
`;
  return { html, title, description, usesDataTable: ctx.state.dataTable, usesDatePicker: ctx.state.datePicker, usesTextArea: ctx.state.textArea, usesTextField: ctx.state.textField, usesNavJs: ctx.state.navJs, usesSiteJs: ctx.state.siteJs, usesRuntime: ctx.state.runtime };
}

const SITE_DATEPICKER_CSS = `${DATEPICKER_CSS}
.dp-site{position:relative;margin:8px 0}
.dp-site .dp2{height:auto;border:1px solid #d0d5dd;border-radius:12px;background:#fff;padding:8px 12px}
`;

const SITE_TEXTAREA_CSS = TEXTAREA_CSS;
const SITE_TEXTFIELD_CSS = TEXTFIELD_CSS;

const SITE_DATATABLE_CSS = `${DATATABLE_CSS}
.dt-site .dt2{height:auto;border:1px solid #e4e7ec;border-radius:12px;overflow:hidden}
.dt-site .dt2-scroll{max-height:70vh}
`;

export const SITE_CSS = `*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;line-height:1.5;color:#111827}
.site-bg{position:fixed;inset:0;z-index:-1;pointer-events:none}
.sr-only{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;padding:0}
.skip{position:absolute;left:-999px;top:0;background:#111827;color:#fff;padding:8px 12px;z-index:10}
.skip:focus{left:8px;top:8px}
.site-header{display:flex;flex-wrap:wrap;align-items:center;gap:8px 24px;padding:12px 20px;border-bottom:1px solid rgba(127,127,127,.25)}
.brand{font-weight:700;font-size:18px;color:inherit;text-decoration:none}
.site-nav{display:flex;flex-wrap:wrap;gap:4px 16px}
.site-nav a{color:inherit;text-decoration:none;padding:4px 2px;border-bottom:2px solid transparent}
.site-nav a:hover,.site-nav a[aria-current=page]{border-bottom-color:currentColor}
.page{margin:0 auto;padding:24px 20px 48px}
.row{display:flex;flex-wrap:wrap;gap:12px}
.cell{min-width:0}
.cell>*{margin:0}
.cell img{display:block;max-width:100%;height:auto;width:100%}
.cell video{display:block;max-width:100%;height:auto;width:100%;background:#000;border-radius:8px}
h1,h2,h3,p{margin:0;overflow-wrap:anywhere}
.panel{padding:16px;border-radius:8px}
.panel-title{margin-bottom:8px}
.btn{display:inline-block;padding:10px 18px;border-radius:8px;background:#2563eb;color:#fff;text-decoration:none;font-weight:600;text-align:center}
.btn:hover{filter:brightness(1.1)}
.btn:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}
.field{display:block}
.field input,.field select{width:100%;padding:10px 12px;border:1px solid #9ca3af;border-radius:8px;font:inherit}
.check{display:flex;align-items:center;gap:8px}
.radios{border:0;padding:0;margin:0}
.table-wrap{overflow-x:auto}
table:not(.dt2-table){border-collapse:collapse;width:100%}
table:not(.dt2-table) th,table:not(.dt2-table) td{border:1px solid rgba(127,127,127,.35);padding:8px 10px;text-align:left}
table:not(.dt2-table) th{background:rgba(127,127,127,.12)}
caption{text-align:left;font-weight:600;padding-bottom:6px}
.kpi{display:flex;flex-direction:column;padding:12px 16px;border-radius:8px}
.kpi strong{font-size:1.8em;line-height:1.2}
.chart figcaption{font-weight:600;margin-bottom:6px}
.site-footer{padding:20px;text-align:center;font-size:14px;color:#6b7280;border-top:1px solid rgba(127,127,127,.25)}
.nav-tabs ul,.nav-side ul,.nav-crumb ol,.nav-context ul{list-style:none;margin:0;padding:0}
.nav-tabs ul{display:flex;flex-wrap:wrap;gap:4px;border-bottom:1px solid rgba(127,127,127,.35)}
.nav-tabs a{display:block;padding:8px 14px;color:inherit;text-decoration:none;border:1px solid transparent;border-bottom:0;border-radius:7px 7px 0 0}
.nav-tabs a:hover{background:rgba(127,127,127,.12)}
.nav-tabs a[aria-current=page]{font-weight:650;border-color:rgba(127,127,127,.35);box-shadow:inset 0 -3px 0 #2563eb}
.nav-side{display:flex;flex-direction:column;gap:6px}
.nav-side a{display:block;padding:8px 12px;color:inherit;text-decoration:none;border-radius:7px}
.nav-side a:hover{background:rgba(127,127,127,.12)}
.nav-side a[aria-current=page]{background:rgba(37,99,235,.14);font-weight:650;box-shadow:inset 3px 0 0 #2563eb}
.nav-crumb ol{display:flex;flex-wrap:wrap;gap:6px}
.nav-crumb li+li::before{content:"›";margin-right:6px;opacity:.65}
.nav-crumb a{color:inherit}
.nav-crumb [aria-current=page]{font-weight:700}
.nav-context{position:relative;display:inline-block}
.nav-context summary{cursor:pointer;padding:8px 14px;border:1px solid rgba(127,127,127,.4);border-radius:7px;list-style:none}
.nav-context ul{position:absolute;z-index:5;min-width:190px;margin-top:4px;padding:5px;background:#fff;color:#111827;border:1px solid #cbd5e1;border-radius:8px;box-shadow:0 8px 24px rgba(15,23,42,.18)}
.nav-context a,.nav-context button{display:block;width:100%;box-sizing:border-box;padding:8px 10px;color:inherit;text-decoration:none;text-align:left;font:inherit;background:none;border:0;border-radius:5px;cursor:pointer}
.nav-context a:hover,.nav-context a:focus-visible,.nav-context button:hover,.nav-context button:focus-visible{background:#eaf1ff}
.cell[hidden]{display:none!important}
.nav-pages{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px}
.nav-page-btn{min-width:36px;min-height:36px;padding:0 8px;border:1px solid rgba(127,127,127,.45);border-radius:7px;background:transparent;color:inherit;font:inherit;cursor:pointer}
.nav-page-btn:hover:not(:disabled):not(.is-active){background:rgba(127,127,127,.12)}
.nav-page-btn.is-active{background:#2563eb;border-color:#2563eb;color:#fff;font-weight:650;cursor:default}
.nav-page-btn:disabled{opacity:.4;cursor:not-allowed}
.nav-page-btn:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}
.nav-page-gap{opacity:.6}
.nav-pages-status{flex-basis:100%;text-align:center;font-size:.85em;opacity:.75}
@media (max-width:640px){.nav-page-btn{min-width:42px;min-height:42px}}${ADAPT_CSS}
`;

const WARNINGS = {
  "datatable-empty": "Des tableaux de données (DataTable) sont remplis par programmation : un site statique n'exécute pas le code, ils sont publiés vides.",
  "datepicker-invalid": "Un sélecteur de date a une configuration invalide (date, format, limites…) : il est publié avec son message d'erreur.",
  "datatable-invalid": "Un tableau de données (DataTable) a une configuration invalide : il est publié avec son message d'erreur",
  "button-dead": "Des boutons sans navigation ni lien externe ont été ignorés (un site statique n'exécute pas d'actions).",
  form: "Des champs de saisie sont affichés tels quels mais ne sont reliés à aucun traitement (pas de serveur).",
  "table-bound": "Des tableaux liés à un modèle de données n'ont pas de contenu statique et sont vides.",
  "image-empty": "Des composants image sans fichier choisi ont été ignorés.",
  "video-empty": "Des lecteurs vidéo sans fichier ni adresse web ont été ignorés.",
  "script-partial": "Certaines lignes de script de bouton n'ont pas pu être exportées (seuls set / afficher / masquer / basculer / aller avec des valeurs littérales le sont) ; les autres ont été ignorées.",
  "menu-action": "Des options de menu contextuel sans page ni lien comme cible ont été ignorées (un site statique n'exécute pas d'actions).",
  "site-whatsapp-invalid": "Un composant WhatsApp a un numéro invalide (6 à 15 chiffres, indicatif inclus) : il n'est pas publié.",
  "site-call-invalid": "Un bouton « Appeler » a un numéro invalide : il n'est pas publié.",
  "site-map-invalid": "Une carte a des coordonnées invalides (attendu « latitude,longitude », ex. -4.3276,15.3136) : elle n'est pas publiée.",
  hosted: "Des composants placés dans des onglets ou des fenêtres ne sont pas publiés.",
};
const UNSUPPORTED = { pdfreader: "lecteur PDF", networkstatus: "état du réseau", qrscanner: "lecteur de QR code", camera: "caméra", audiorecorder: "enregistreur audio", gamecanvas: "zone de jeu" };

function describeWarnings(counts) {
  const out = [];
  for (const [key, n] of counts) {
    if (WARNINGS[key]) out.push(`${WARNINGS[key]} (${n})`);
    else if (key.startsWith("unsupported:")) { const t = key.slice(12); out.push(`Composant « ${UNSUPPORTED[t] || t} » non publié : il demande une application (${n}).`); }
  }
  return out;
}

function sitemapXml(base, pages) {
  const urls = pages.filter((p) => !p.noindex).map((p) => `  <url><loc>${esc(`${base}/${p.slug ? `${p.slug}/` : ""}`)}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

const IMAGE_EXT = { png: "png", jpeg: "jpg", gif: "gif", webp: "webp", bmp: "bmp" };
const VIDEO_EXT = { mp4: "mp4", webm: "webm", ogg: "ogv", quicktime: "mov" };

/** Adresse http(s) sans identifiants (mêmes règles que studio/src/model/video.ts : isVideoUrl). */
function isHttpVideoUrl(v) {
  if (typeof v !== "string" || v.length > 2048 || /[\s\u0000-\u001f]/.test(v)) return false;
  try { const u = new URL(v); return (u.protocol === "https:" || u.protocol === "http:") && Boolean(u.hostname) && !u.username && !u.password; } catch { return false; }
}

/** Collecte les images (data URI) en fichiers assets/img-N.ext ; la même image n'est écrite qu'une fois. */
export function createAssetCollector() {
  const files = new Map(); const byData = new Map();
  return {
    files,
    /** @returns {string} chemin relatif à la racine du site (« assets/img-1.png »), ou "" si l'image est absente/invalide */
    add(dataUri) {
      const m = /^data:image\/(png|jpeg|gif|webp|bmp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(typeof dataUri === "string" ? dataUri : "");
      if (!m) return "";
      const key = m[2];
      if (byData.has(key)) return byData.get(key);
      const name = `assets/img-${files.size + 1}.${IMAGE_EXT[m[1].toLowerCase()]}`;
      files.set(name, Buffer.from(key, "base64"));
      byData.set(key, name);
      return name;
    },
    /** Vidéo intégrée (data URI mp4/webm/ogg/quicktime) → « assets/video-N.ext », ou "" si absente/invalide. */
    addVideo(dataUri) {
      const m = /^data:video\/(mp4|webm|ogg|quicktime);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(typeof dataUri === "string" ? dataUri : "");
      if (!m) return "";
      const key = `v:${m[2]}`;
      if (byData.has(key)) return byData.get(key);
      const name = `assets/video-${files.size + 1}.${VIDEO_EXT[m[1].toLowerCase()]}`;
      files.set(name, Buffer.from(m[2], "base64"));
      byData.set(key, name);
      return name;
    },
  };
}

/** Génère les fichiers du site en mémoire : Map chemin → contenu (string | Buffer). Testable sans disque. */

// ───────────────────────── PWA (application web progressive) ─────────────────────────
/** Réglages PWA d'un projet « site web » ; null si la PWA n'est pas activée. */
export function pwaSettings(project) {
  const p = project?.website?.pwa;
  if (!p || p.enabled !== true) return null;
  const hex = (v, d) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
  return {
    shortName: String(p.shortName || "").trim().slice(0, 24) || String(project.name || "Site").slice(0, 12),
    display: ["standalone", "fullscreen", "minimal-ui", "browser"].includes(p.display) ? p.display : "standalone",
    orientation: ["any", "portrait", "landscape"].includes(p.orientation) ? p.orientation : "any",
    themeColor: hex(p.themeColor, "#1f6feb"),
    backgroundColor: hex(p.backgroundColor, "#ffffff"),
    offline: p.offline !== false,
  };
}
function pngDimensions(bytes) {
  if (!bytes || bytes.length < 24 || bytes.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}
export function manifestJson(project, pwa, iconBytes) {
  const dim = pngDimensions(iconBytes);
  const size = dim ? `${dim.width}x${dim.height}` : "192x192";
  return JSON.stringify({
    name: String(project.name || "Site BERKIOS"),
    short_name: pwa.shortName,
    ...(project.description ? { description: String(project.description).slice(0, 300) } : {}),
    lang: String(project.primaryLanguage || "fr"),
    start_url: "./",
    scope: "./",
    id: "./",
    display: pwa.display,
    orientation: pwa.orientation,
    theme_color: pwa.themeColor,
    background_color: pwa.backgroundColor,
    icons: [{ src: "favicon.png", sizes: size, type: "image/png", purpose: "any" }],
  }, null, 2) + "\n";
}
const PWA_REGISTER_JS = `(function () {
  if (!("serviceWorker" in navigator)) return;
  var me = document.currentScript;
  var sw = me && me.getAttribute("data-sw");
  if (!sw) return;
  window.addEventListener("load", function () { navigator.serviceWorker.register(sw).catch(function () {}); });
})();
`;
export function serviceWorkerJs(version, urls, offline) {
  return `// Service worker généré par BERKIOS GRAPHIC (PWA).
var CACHE = ${JSON.stringify(`berkios-site-${version}`)};
var PRECACHE = ${JSON.stringify(urls)};
var OFFLINE = ${offline ? "true" : "false"};
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(PRECACHE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k.indexOf("berkios-site-") === 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  if (!OFFLINE) return;
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) { return hit || (req.mode === "navigate" ? caches.match("404.html") : undefined); });
  }));
});
`;
}


/** Client RunApp du site : les boutons liés à une macro VBA l'exécutent sur le service ExcelPro (aucune traduction). */
export const RUNTIME_JS = `/* BERKIOS GRAPHIC — RunApp (généré) : exécute le VBA d'origine sur le service ExcelPro. */
(function () {
  var SRC = document.currentScript && document.currentScript.src;
  var cfg = null, session = null, token = null, opening = null;
  function config() {
    if (cfg) return Promise.resolve(cfg);
    return fetch(new URL("runtime-config.json", SRC || location.href)).then(function (r) { return r.json(); }).then(function (c) { cfg = c; return c; });
  }
  function fail(r) { return r.json().catch(function () { return {}; }).then(function (d) { throw new Error(d.detail || ("Erreur " + r.status)); }); }
  function open() {
    if (session) return Promise.resolve(session);
    if (!opening) opening = config().then(function (c) {
      if (!c.appId) throw new Error("Application non publiée sur le service ExcelPro.");
      return fetch(c.cloudUrl + "/api/v1/runtime/apps/" + encodeURIComponent(c.appId) + "/sessions", { method: "POST" });
    }).then(function (r) { return r.ok ? r.json() : fail(r); }).then(function (j) { session = j.session_id; token = j.session_token; return session; }).finally(function () { opening = null; });
    return opening;
  }
  function call(path, body, retry) {
    return Promise.all([config(), open()]).then(function (v) {
      return fetch(v[0].cloudUrl + "/api/v1/runtime/public/sessions/" + v[1] + "/" + path, { method: "POST", headers: { "content-type": "application/json", "x-session-token": token }, body: JSON.stringify(body) });
    }).then(function (r) {
      if (r.status === 404 && retry !== false) { session = null; return call(path, body, false); }
      return r.ok ? r.json() : fail(r);
    });
  }
  function toast(text) {
    var t = document.createElement("div"); t.setAttribute("role", "status"); t.textContent = text;
    t.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1f2937;color:#fff;padding:10px 16px;border-radius:8px;z-index:99999;max-width:90vw";
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 5000);
  }
  function apply(changes) {
    (changes || []).forEach(function (ch) {
      var key = ch.sheet + "!" + String(ch.cell).toUpperCase();
      document.querySelectorAll("[data-cell]").forEach(function (el) {
        if (el.getAttribute("data-cell").toUpperCase() !== key.toUpperCase()) return;
        if ("value" in el) el.value = ch.after; else el.textContent = ch.after;
      });
    });
    document.dispatchEvent(new CustomEvent("berkios:runtime-changes", { detail: changes || [] }));
  }
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest && ev.target.closest("[data-runtime-action]");
    if (!el) return;
    ev.preventDefault();
    var entry = el.getAttribute("data-runtime-action");
    el.disabled = true;
    call("macros/execute", { macro: entry }).then(function (rep) {
      (rep.messages || []).forEach(toast);
      apply(rep.changes);
      var skipped = (rep.ignored || []).length + (rep.parse_errors || []).length;
      if (skipped) toast(skipped + " instruction(s) VBA non prises en charge (macro " + entry + ").");
      if (rep.status !== "ok") toast("Macro " + entry + " : " + (rep.error || rep.status));
    }).catch(function (e) { toast("Macro " + entry + " impossible : " + e.message); }).finally(function () { el.disabled = false; });
  });
})();
`;

export function generateSiteFiles({ project, siteUrl: rawUrl, runtime = null }) {
  const siteUrl = siteBase(rawUrl || project.website?.siteUrl || project.siteUrl);
  const plan = planPages(project);
  if (!plan.length) return { ok: false, error: "no_page", message: "Le projet ne contient aucune interface de type « page » à publier." };
  const counts = new Map();
  const warn = (key) => counts.set(key, (counts.get(key) || 0) + 1);
  const files = new Map();
  const assets = createAssetCollector();
  const pages = [];
  let anyDataTable = false;
  let anyDatePicker = false;
  let anyTextArea = false;
  let anyTextField = false;
  let anyNavJs = false;
  let anySiteJs = false;
  let anyRuntime = false;
  for (const planned of plan) {
    const { html, title, description, usesDataTable, usesDatePicker, usesTextArea, usesTextField, usesNavJs, usesSiteJs, usesRuntime } = renderPage({ project, planned, plan, siteUrl, warn, assets });
    files.set(planned.file, html);
    if (usesDataTable) anyDataTable = true;
    if (usesDatePicker) anyDatePicker = true;
    if (usesTextArea) anyTextArea = true;
    if (usesTextField) anyTextField = true;
    if (usesNavJs) anyNavJs = true;
    if (usesSiteJs) anySiteJs = true;
    if (usesRuntime) anyRuntime = true;
    pages.push({ name: String(planned.page.name || ""), title, description, path: planned.file, slug: planned.slug, noindex: Boolean(planned.page.seo?.noindex) });
  }
  for (const [name, bytes] of assets.files) files.set(name, bytes);
  files.set("site.css", `${SITE_CSS}${anyDataTable ? SITE_DATATABLE_CSS : ""}${anyDatePicker ? SITE_DATEPICKER_CSS : ""}${anyTextArea ? SITE_TEXTAREA_CSS : ""}${anyTextField ? SITE_TEXTFIELD_CSS : ""}${SITE_COMPONENTS_CSS}`);
  if (anyDataTable) files.set("datatable.js", DATATABLE_CLIENT_JS);
  if (anyDatePicker) files.set("datepicker.js", DATEPICKER_CLIENT_JS);
  if (anyTextArea) files.set("textarea.js", TEXTAREA_CLIENT_JS);
  if (anyTextField) files.set("textfield.js", TEXTFIELD_CLIENT_JS);
  if (anyNavJs) files.set("nav.js", NAV_JS);
  if (anySiteJs) files.set("site.js", SITE_COMPONENTS_JS);
  const runtimeWarnings = [];
  if (anyRuntime) {
    files.set("runtime.js", RUNTIME_JS);
    files.set("runtime-config.json", JSON.stringify({ cloudUrl: runtime?.cloudUrl || "https://excelpro-api.berkios.online", appId: runtime?.appId || "" }, null, 2));
    if (!runtime?.appId) runtimeWarnings.push(runtime?.warning || "Projet RunApp : application non publiée sur le service ExcelPro ; les boutons liés au VBA ne fonctionneront pas.");
  }
  const icons = prepareIcons(project.icon);
  files.set("favicon.png", icons.png || Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64"));
  const siteName = String(project.name || "Site BERKIOS");
  const pwa = pwaSettings(project);
  const pwaWarnings = [];
  if (pwa) {
    const dim = pngDimensions(icons.png);
    if (!icons.png) pwaWarnings.push("PWA : aucune icône PNG dans le projet — le site ne sera pas installable. Importez un PNG carré d'au moins 512 × 512 px dans les propriétés du projet.");
    else if (dim.width !== dim.height || dim.width < 512) pwaWarnings.push(`PWA : l'icône fait ${dim.width} × ${dim.height} px ; utilisez un PNG carré d'au moins 512 × 512 px pour que le site soit installable.`);
    if (!siteUrl) pwaWarnings.push("PWA : renseignez l'adresse publique (https) du site ; une PWA n'est installable que sur HTTPS (ou localhost).");
    files.set("manifest.webmanifest", manifestJson(project, pwa, icons.png));
    files.set("pwa-register.js", PWA_REGISTER_JS);
    const precache = ["./", "favicon.png", "site.css", "404.html", "manifest.webmanifest", ...pages.map((p) => p.path.replace(/index\.html$/, "")).filter(Boolean)];
    files.set("sw.js", serviceWorkerJs(`${project.appVersion || "1"}-${createHash("sha1").update([...files].map(([k, v]) => k + (typeof v === "string" ? v : v.length)).join("|")).digest("hex").slice(0, 8)}`, [...new Set(precache)], pwa.offline));
  }
  files.set("404.html", `<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Page introuvable — ${esc(siteName)}</title><link rel="stylesheet" href="/site.css"></head><body><main class="page" style="max-width:640px"><h1>Page introuvable</h1><p>Cette page n'existe pas.</p><p><a class="btn" href="/">Retour à l'accueil</a></p></main></body></html>\n`);
  files.set("robots.txt", `User-agent: *\nAllow: /\n${siteUrl ? `Sitemap: ${siteUrl}/sitemap.xml\n` : ""}`);
  if (siteUrl) files.set("sitemap.xml", sitemapXml(siteUrl, pages));
  return { ok: true, files, pages, warnings: [...describeWarnings(counts), ...pwaWarnings, ...runtimeWarnings], siteUrl, pwa: Boolean(pwa) };
}

export async function buildWithSiteEngine({ project, envelope, outputDir, target, siteUrl, runtime = null }) {
  project = await embedProjectImages(project);
  if (!SUPPORTED_TARGETS.includes(target)) {
    return { ok: false, status: 400, error: "engine_target_not_supported", message: "Le moteur Site génère uniquement un site web (cible « web »)." };
  }
  const gen = generateSiteFiles({ project, siteUrl, runtime });
  if (!gen.ok) return { ok: false, status: 422, error: gen.error, message: gen.message };
  const root = await createUniqueDir(outputDir, `${safeFileName(project.name)}-site`);
  const webDir = path.join(root, "site");
  for (const [rel, content] of gen.files) {
    const file = path.join(webDir, ...rel.split("/"));
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  await writeFile(path.join(root, "source.berkios"), JSON.stringify(envelope, null, 2), { mode: 0o600 });
  const extra = gen.siteUrl ? [] : ["Aucune adresse de site (siteUrl) : sitemap.xml et liens canoniques non générés. Renseignez l'adresse publique pour les obtenir."];
  return {
    ok: true, status: 201, engine: ENGINE_ID, engineVersion: ENGINE_VERSION, target,
    outputDirectory: root, webDirectory: webDir, pages: gen.pages.map(({ name, title, path: p }) => ({ name, title, path: p })),
    fileCount: gen.files.size, warnings: [...gen.warnings, ...extra],
    message: `Site web généré : ${gen.pages.length} page(s), prêt à être déposé sur n'importe quel hébergement de fichiers.`,
  };
}
