#!/usr/bin/env node
// Génère bridge/engines/site/datatable.generated.mjs à partir de studio/src/model/datatable.ts.
// Le moteur du Studio et celui du site web sont ainsi le même code (aucune copie à maintenir à la main).
//   node scripts/generate-site-datatable.mjs          → écrit le fichier
//   node scripts/generate-site-datatable.mjs --check  → échoue si le fichier généré n'est pas à jour
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "studio/src/model/datatable.ts");
const CSS = path.join(root, "studio/src/style.css");
const OUT = path.join(root, "bridge/engines/site/datatable.generated.mjs");

export function buildGenerated() {
  const originalWarn = process.emitWarning;
  process.emitWarning = () => {};
  let engine;
  try { engine = stripTypeScriptTypes(readFileSync(SRC, "utf8")); } finally { process.emitWarning = originalWarn; }

  // CSS : la section DataTable de style.css, sans les deux règles propres à l'éditeur du Studio.
  const css = readFileSync(CSS, "utf8");
  const start = css.indexOf("/* ───────── DataTable (v0.7.307)");
  if (start < 0) throw new Error("Section CSS DataTable introuvable dans style.css");
  const dtCss = css.slice(start).split("\n")
    .filter((l) => !l.startsWith(".canvas:not(.preview) .w-datatable") && !l.startsWith(".w-datatable {"))
    .join("\n").trim();

  // Script navigateur : le même moteur (sans « export ») + l'activation des tableaux de la page.
  const clientEngine = engine.replace(/^export\s+/gm, "");
  const boot = `
(function () {
  "use strict";
  function hydrate(host) {
    var cfgNode = host.querySelector("script[data-dt-config]");
    if (!cfgNode) return;
    var cfg; try { cfg = JSON.parse(cfgNode.textContent || "{}"); } catch (e) { return; }
    var view = host.querySelector(".dt-site-view");
    var t = new DataTable(cfg.options || {});
    try {
      if (cfg.columns) t.setColumns(cfg.columns);
      var data = (cfg.data || "").trim();
      if (data) { if (data.charAt(0) === "[") t.setRows(data); else t.setCsv(data); }
    } catch (e) { t.notice = e && e.message ? e.message : "Configuration du tableau invalide."; }
    var opts = { id: cfg.id, label: cfg.label, title: cfg.title };
    function paint(focus, caret) {
      view.innerHTML = renderDataTable(t, opts);
      if (!focus) return;
      var el = view.querySelector(focus);
      if (!el) return;
      el.focus();
      if (caret != null && el.setSelectionRange) { try { el.setSelectionRange(caret, caret); } catch (e) {} }
    }
    function guard(fn) { try { fn(); t.notice = ""; } catch (e) { t.notice = e && e.message ? e.message : "Action impossible."; } }
    function closest(el, sel) { return el && el.closest ? el.closest(sel) : null; }
    view.addEventListener("click", function (ev) {
      var tg = ev.target;
      var sort = closest(tg, "[data-dt-sort]");
      if (sort) { var k = sort.getAttribute("data-dt-sort"); guard(function () { t.setSort(k); }); paint('[data-dt-sort="' + k + '"]'); return; }
      var pg = closest(tg, "[data-dt-page]");
      if (pg) { var next = pg.getAttribute("data-dt-page") === "next"; t.goToPage(t.page + (next ? 1 : -1)); paint('[data-dt-page="' + (next ? "next" : "prev") + '"]:not([disabled])'); return; }
      if (closest(tg, "[data-dt-clear-filters]")) { t.clearFilters(); paint(); return; }
      var row = closest(tg, "[data-dt-row]");
      if (row && !closest(tg, "input, button, a, select, label") && t.options.selection !== "none") {
        var id = row.getAttribute("data-dt-row");
        t.select(id, t.options.selection === "multiple" ? undefined : true);
        paint('[data-dt-row="' + id + '"]');
      }
    });
    view.addEventListener("input", function (ev) {
      var s = closest(ev.target, "[data-dt-search]");
      if (!s) return;
      var caret = s.selectionStart;
      t.setQuery(s.value);
      paint("[data-dt-search]", caret);
    });
    view.addEventListener("change", function (ev) {
      var tg = ev.target;
      var size = closest(tg, "[data-dt-size]");
      if (size) { guard(function () { t.setPageSize(Number(size.value)); }); paint("[data-dt-size]"); return; }
      var chk = closest(tg, "[data-dt-check]");
      if (chk) { var cid = chk.getAttribute("data-dt-check"); t.select(cid, chk.checked); paint('[data-dt-check="' + cid + '"]'); return; }
      var all = closest(tg, "[data-dt-all]");
      if (all) { t.selectAll(all.checked); paint("[data-dt-all]"); }
    });
    paint();
  }
  function start() {
    var hosts = document.querySelectorAll("[data-dt-site]");
    for (var i = 0; i < hosts.length; i++) hydrate(hosts[i]);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
`;
  const header = "// FICHIER GÉNÉRÉ par scripts/generate-site-datatable.mjs depuis studio/src/model/datatable.ts — ne pas modifier à la main.\n";
  const text = `${header}${engine}\n\n/** Script à publier (datatable.js) : moteur + activation des tableaux de la page. */\nexport const DATATABLE_CLIENT_JS = ${JSON.stringify(clientWithBoot(clientEngine, boot))};\n/** Feuille de style du composant (ajoutée à site.css quand une page contient un DataTable). */\nexport const DATATABLE_CSS = ${JSON.stringify(dtCss)};\n`;
  return text;
}

function clientWithBoot(clientEngine, boot) {
  return `/* BERKIOS GRAPHIC — DataTable du site web (généré). */\n(function () {\n"use strict";\n${clientEngine}\n${boot}})();\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = buildGenerated();
  if (process.argv.includes("--check")) {
    const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
    if (current !== text) { console.error("bridge/engines/site/datatable.generated.mjs n'est pas à jour : lancez node scripts/generate-site-datatable.mjs"); process.exit(1); }
    console.log("datatable.generated.mjs à jour");
  } else {
    writeFileSync(OUT, text);
    console.log(`écrit : ${path.relative(root, OUT)} (${text.length} octets)`);
  }
}
