#!/usr/bin/env node
// Génère bridge/engines/site/datepicker.generated.mjs à partir de studio/src/model/datepicker.ts.
// Le moteur du Studio et celui du site web sont ainsi le même code (aucune copie à maintenir à la main).
//   node scripts/generate-site-datepicker.mjs          → écrit le fichier
//   node scripts/generate-site-datepicker.mjs --check  → échoue si le fichier généré n'est pas à jour
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "studio/src/model/datepicker.ts");
const CSS = path.join(root, "studio/src/style.css");
const OUT = path.join(root, "bridge/engines/site/datepicker.generated.mjs");

export function buildGenerated() {
  const originalWarn = process.emitWarning;
  process.emitWarning = () => {};
  let engine;
  try { engine = stripTypeScriptTypes(readFileSync(SRC, "utf8")); } finally { process.emitWarning = originalWarn; }

  // CSS : la section DatePicker de style.css (jusqu'à la section DataTable), sans les règles propres à l'éditeur du Studio.
  const css = readFileSync(CSS, "utf8");
  const start = css.indexOf("/* ───────── DatePicker (v0.7.309)");
  const stop = css.indexOf("/* ───────── DataTable (v0.7.307)");
  if (start < 0 || stop < start) throw new Error("Section CSS DatePicker introuvable dans style.css");
  const dpCss = css.slice(start, stop).split("\n")
    .filter((l) => !l.startsWith(".canvas:not(.preview) .w-datepicker") && !l.startsWith(".w-datepicker {") && !l.startsWith(".widget:has(.dp2-pop)"))
    .join("\n").trim();

  // Script navigateur : le même moteur (sans « export ») + l'activation des sélecteurs de la page.
  const clientEngine = engine.replace(/^export\s+/gm, "");
  const boot = `
(function () {
  "use strict";
  var registry = [];
  function closest(el, sel) { return el && el.closest ? el.closest(sel) : null; }
  function hydrate(host) {
    var cfgNode = host.querySelector("script[data-dp-config]");
    if (!cfgNode) return;
    var cfg; try { cfg = JSON.parse(cfgNode.textContent || "{}"); } catch (e) { return; }
    var view = host.querySelector(".dp-site-view");
    var p = datePickerFromProps(cfg.props || {});
    var opts = { id: cfg.id, title: cfg.title || "", label: cfg.label || "" };
    var entry = { id: cfg.id, p: p, host: host, view: view, paint: null };
    function announce() {
      host.setAttribute("data-value", p.valueText());
      try { host.dispatchEvent(new CustomEvent("berkios:datechange", { bubbles: true, detail: { id: cfg.id, value: p.valueText(), start: p.start, end: p.end } })); } catch (e) {}
    }
    function paint(focus) {
      view.innerHTML = renderDatePicker(p, opts);
      var pop = view.querySelector(".dp2-pop");
      if (pop) dpPlacePopover(pop, window.innerWidth, window.innerHeight);
      if (!focus) return;
      var el = view.querySelector(focus);
      if (!el) return;
      el.focus();
      if (el.tagName === "INPUT" && el.type === "text" && el.setSelectionRange) { try { var n = el.value.length; el.setSelectionRange(n, n); } catch (e) {} }
    }
    entry.paint = paint;
    function run(kind, ev) {
      var other = false;
      if (kind === "click") { for (var i = 0; i < registry.length; i++) { var o = registry[i]; if (o !== entry && o.p.open) { o.p.open = false; o.p.viewMode = "days"; o.paint(); other = true; } } }
      var r = dpDispatch(p, kind, ev.target, { key: ev.key, shiftKey: ev.shiftKey, deltaY: ev.deltaY });
      if (r.preventDefault) ev.preventDefault();
      if (r.handled && r.repaint) paint(r.focus);
      if (r.changed) announce();
      return other || r.handled;
    }
    view.addEventListener("click", function (ev) { run("click", ev); });
    view.addEventListener("change", function (ev) { run("change", ev); });
    view.addEventListener("keydown", function (ev) { run("keydown", ev); });
    view.addEventListener("wheel", function (ev) { run("wheel", ev); }, { passive: false });
    registry.push(entry);
    host.setAttribute("data-value", p.valueText());
    paint();
  }
  document.addEventListener("click", function (ev) {
    var inside = closest(ev.target, "[data-dp]");
    var id = inside ? inside.getAttribute("data-dp") : "";
    for (var i = 0; i < registry.length; i++) { var o = registry[i]; if (o.id !== id && o.p.open) { o.p.open = false; o.p.viewMode = "days"; o.paint(); } }
  });
  window.addEventListener("resize", function () { for (var i = 0; i < registry.length; i++) { var pop = registry[i].view.querySelector(".dp2-pop"); if (pop) dpPlacePopover(pop, window.innerWidth, window.innerHeight); } });
  function start() {
    var hosts = document.querySelectorAll("[data-dp-site]");
    for (var i = 0; i < hosts.length; i++) hydrate(hosts[i]);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
`;
  const header = "// FICHIER GÉNÉRÉ par scripts/generate-site-datepicker.mjs depuis studio/src/model/datepicker.ts — ne pas modifier à la main.\n";
  // Le moteur et le script d'activation partagent la même fermeture : le script reprend les fonctions du moteur sous le même nom.
  const clientJs = `/* BERKIOS GRAPHIC — sélecteurs de date du site web (généré). */\n(function () {\n"use strict";\n${clientEngine}\n${boot}})();\n`;
  return `${header}${engine}\n\n/** Script à publier (datepicker.js) : moteur + activation des sélecteurs de la page. */\nexport const DATEPICKER_CLIENT_JS = ${JSON.stringify(clientJs)};\n/** Feuille de style des sélecteurs (à ajouter à site.css). */\nexport const DATEPICKER_CSS = ${JSON.stringify(dpCss)};\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = buildGenerated();
  if (process.argv.includes("--check")) {
    const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
    if (current !== text) { console.error("bridge/engines/site/datepicker.generated.mjs n'est pas à jour : lancez node scripts/generate-site-datepicker.mjs"); process.exit(1); }
    console.log("datepicker.generated.mjs à jour");
  } else {
    writeFileSync(OUT, text);
    console.log(`écrit : ${path.relative(root, OUT)} (${text.length} octets)`);
  }
}
