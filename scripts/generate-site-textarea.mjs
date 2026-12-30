#!/usr/bin/env node
// Génère bridge/engines/site/textarea.generated.mjs à partir de studio/src/model/textarea.ts.
// Le Studio et le site web partagent ainsi le même code (configuration, nettoyage HTML, mise en page, effets) :
// aucune copie à maintenir à la main.
//   node scripts/generate-site-textarea.mjs          → écrit le fichier
//   node scripts/generate-site-textarea.mjs --check  → échoue si le fichier généré n'est pas à jour
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "studio/src/model/textarea.ts");
const CSS = path.join(root, "studio/src/textarea.css");
const OUT = path.join(root, "bridge/engines/site/textarea.generated.mjs");

// Barre d'outils et contenu initial : mêmes fonctions pour le serveur (tests) et le navigateur.
const EXTRA = `
const TA_FONT_SIZES = [12, 14, 16, 18, 24, 32, 48];
const taEsc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\\"": "&quot;" }[c]));

/** Barre d'outils de mise en forme (saisie enrichie) : construite par le navigateur, jamais écrite dans la page statique. */
export function textAreaToolbarMarkup(cfg) {
  const b = (cmd, label, title) => \`<button type="button" class="ta-btn" data-ta-cmd="\${cmd}" title="\${taEsc(title)}" aria-label="\${taEsc(title)}" aria-pressed="false">\${label}</button>\`;
  return \`<div class="ta-toolbar" role="toolbar" aria-label="Mise en forme du texte">
    \${b("bold", "<b>G</b>", "Gras (Ctrl+B)")}\${b("italic", "<i>I</i>", "Italique (Ctrl+I)")}\${b("underline", "<u>S</u>", "Souligné (Ctrl+U)")}\${b("strikeThrough", "<s>B</s>", "Barré")}
    <span class="ta-sep"></span>
    \${b("highlight", '<span class="ta-hl">ab</span>', "Surligner la sélection")}<input type="color" class="ta-color" data-ta-hl value="\${cfg.highlightColor}" title="Couleur de surlignage" aria-label="Couleur de surlignage">
    \${b("foreColor", '<span class="ta-fc">A</span>', "Appliquer la couleur de texte")}<input type="color" class="ta-color" data-ta-fc value="#dc2626" title="Couleur du texte" aria-label="Couleur du texte">
    <span class="ta-sep"></span>
    <select class="ta-select" data-ta-size title="Taille du texte" aria-label="Taille du texte"><option value="">Taille</option>\${TA_FONT_SIZES.map((s) => \`<option value="\${s}">\${s}</option>\`).join("")}</select>
    <select class="ta-select" data-ta-effect title="Effet sur la sélection" aria-label="Effet sur la sélection"><option value="">Effet</option>\${TA_TEXT_EFFECTS.map((e) => \`<option value="\${e}">\${TA_LABELS.textEffect[e]}</option>\`).join("")}</select>
    <span class="ta-sep"></span>
    \${b("justifyLeft", "⇤", "Aligner à gauche")}\${b("justifyCenter", "↔", "Centrer")}\${b("justifyRight", "⇥", "Aligner à droite")}\${b("justifyFull", "☰", "Justifier")}
    <span class="ta-sep"></span>
    \${b("insertUnorderedList", "•", "Liste à puces")}\${b("insertOrderedList", "1.", "Liste numérotée")}
    <span class="ta-sep"></span>
    \${b("undo", "↶", "Annuler (Ctrl+Z)")}\${b("redo", "↷", "Rétablir (Ctrl+Y)")}\${b("removeFormat", "✕", "Effacer la mise en forme")}
  </div>\`;
}

/** Contenu initial publié : HTML nettoyé (saisie enrichie) ou texte brut échappé. */
export function textAreaInitialHtml(cfg) {
  return cfg.rich ? sanitizeRichHtml(cfg.html) : plainTextToHtml(htmlToPlainText(cfg.html));
}
`;

// Activation dans le navigateur (port du comportement de studio/src/textarea-view.ts, sans dépendance au Studio).
const BOOT = `
(function () {
  var live = [];
  var listening = false;
  function hexToRgb(h) { var n = parseInt(h.slice(1), 16); return "rgb(" + ((n >> 16) & 255) + ", " + ((n >> 8) & 255) + ", " + (n & 255) + ")"; }
  function listen() {
    if (listening) return;
    listening = true;
    document.addEventListener("selectionchange", function () { for (var i = 0; i < live.length; i++) live[i].refresh(); });
  }
  function hydrate(root) {
    if (root.getAttribute("data-ta-bound") === "1") return;
    root.setAttribute("data-ta-bound", "1");
    var editor = root.querySelector(".ta-editor");
    var frame = root.querySelector(".ta-frame");
    var scroll = root.querySelector(".ta-scroll");
    var shadow = root.querySelector("textarea.ta-shadow");
    var fallback = root.querySelector(".ta-fallback");
    var status = root.querySelector(".ta-status");
    if (!editor || !frame || !scroll) return;
    var raw = null; try { raw = JSON.parse(root.getAttribute("data-ta-config") || "null"); } catch (e) { raw = null; }
    var cfg = textAreaConfigOf({ textArea: raw });
    root.classList.add("ta-js");
    if (fallback) fallback.parentNode.removeChild(fallback);
    var state = { text: htmlToPlainText(editor.innerHTML) };
    function length() { return Array.from(state.text).length; }
    function notify(message) {
      if (!status) return;
      status.textContent = message;
      setTimeout(function () { if (status.textContent === message) status.textContent = ""; }, 3500);
    }
    if (cfg.readOnly) return;

    // L'étiquette visait le <textarea> de repli, supprimé à l'activation : un clic dessus place le curseur dans la zone.
    var label = root.querySelector(".ta-label");
    if (label) { label.removeAttribute("for"); label.addEventListener("click", function () { editor.focus(); }); }

    editor.setAttribute("contenteditable", cfg.rich ? "true" : "plaintext-only");
    if (!cfg.rich && editor.contentEditable !== "plaintext-only") editor.contentEditable = "true";
    editor.removeAttribute("aria-readonly");

    function update() {
      var html = editor.innerHTML;
      state.text = htmlToPlainText(html);
      editor.classList.toggle("is-empty", state.text === "" && !editor.querySelector("li"));
      if (shadow) shadow.value = state.text;
      root.setAttribute("data-value", state.text);
      try { root.dispatchEvent(new CustomEvent("berkios:textinput", { bubbles: true, detail: { id: root.getAttribute("data-ta-site"), value: state.text, html: cfg.rich ? sanitizeRichHtml(html) : "" } })); } catch (e) {}
    }

    scroll.addEventListener("mousedown", function (e) {
      if (e.target === scroll || e.target === frame) {
        e.preventDefault();
        editor.focus();
        var r = document.createRange(); r.selectNodeContents(editor); r.collapse(false);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      }
    });
    editor.addEventListener("input", update);
    editor.addEventListener("beforeinput", function (e) {
      if (!cfg.maxLength || !e.inputType || e.inputType.indexOf("insert") !== 0) return;
      var data = e.data || (e.dataTransfer && e.dataTransfer.getData("text/plain")) || (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak" ? "\\n" : "");
      if (!data) return;
      var selected = String(window.getSelection()).length;
      if (length() + Array.from(data).length - selected > cfg.maxLength) e.preventDefault();
    });

    function insertText(text) {
      var selected = Array.from(String(window.getSelection())).length;
      var clamped = clampInsertion(length(), text, selected, cfg.maxLength);
      if (!clamped) return;
      if (cfg.rich && clamped.indexOf("\\n") >= 0) {
        clamped.split("\\n").forEach(function (part, i) {
          if (i > 0) document.execCommand("insertLineBreak");
          if (part) document.execCommand("insertText", false, part);
        });
      } else document.execCommand("insertText", false, clamped);
      update();
    }
    editor.addEventListener("paste", function (e) {
      e.preventDefault();
      var data = e.clipboardData;
      if (!data) return;
      var text = data.getData("text/plain");
      var html = cfg.rich ? data.getData("text/html") : "";
      if (html) {
        var clean = sanitizeRichHtml(html).replace(/[\\r\\n]+\\s*/g, " ");
        var selected = Array.from(String(window.getSelection())).length;
        if (!cfg.maxLength || length() - selected + Array.from(htmlToPlainText(clean)).length <= cfg.maxLength) { document.execCommand("insertHTML", false, clean); update(); return; }
      }
      insertText(text.replace(/\\r\\n?/g, "\\n"));
    });
    editor.addEventListener("drop", function (e) { e.preventDefault(); });

    function inList() { var n = window.getSelection().anchorNode; var el = n && n.nodeType === 1 ? n : n && n.parentElement; return Boolean(el && el.closest("li")); }
    function outdent() {
      var sel = window.getSelection();
      if (!sel.isCollapsed || !sel.anchorNode || sel.anchorNode.nodeType !== 3) return;
      var before = sel.anchorNode.data.slice(0, sel.anchorOffset);
      var unit = tabInsertion(cfg);
      var n = unit === "\\t" ? (before.slice(-1) === "\\t" ? 1 : 0) : unit && before.slice(-unit.length) === unit ? unit.length : 0;
      for (var i = 0; i < n; i++) document.execCommand("delete");
      update();
    }
    editor.addEventListener("keydown", function (e) {
      if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
        var unit = tabInsertion(cfg);
        if (unit === null) return;
        e.preventDefault();
        if (e.shiftKey) outdent(); else insertText(unit);
      } else if (e.key === "Enter" && !e.ctrlKey && !e.altKey && !e.metaKey && cfg.rich && !inList()) {
        e.preventDefault();
        insertText("\\n");
      }
    });

    if (!cfg.rich || !cfg.toolbar) return;
    frame.insertAdjacentHTML("beforebegin", textAreaToolbarMarkup(cfg));
    var toolbar = root.querySelector(".ta-toolbar");
    var saved = null;
    function within(n) { return Boolean(n && editor.contains(n)); }
    var entry = {
      refresh: function () {
        var sel = window.getSelection();
        if (sel && sel.rangeCount && within(sel.anchorNode) && within(sel.focusNode)) saved = sel.getRangeAt(0).cloneRange(); else return;
        var states = ["bold", "italic", "underline", "strikeThrough", "insertUnorderedList", "insertOrderedList", "justifyLeft", "justifyCenter", "justifyRight", "justifyFull"];
        var buttons = toolbar.querySelectorAll("button[data-ta-cmd]");
        for (var i = 0; i < buttons.length; i++) {
          var btn = buttons[i]; var cmd = btn.getAttribute("data-ta-cmd") || "";
          if (states.indexOf(cmd) >= 0) { var on = false; try { on = document.queryCommandState(cmd); } catch (e) {} btn.setAttribute("aria-pressed", String(on)); }
          else if (cmd === "highlight") {
            var v = ""; try { v = document.queryCommandValue("hiliteColor"); } catch (e) {}
            var hl = toolbar.querySelector("[data-ta-hl]"); var color = (hl && hl.value) || cfg.highlightColor;
            btn.setAttribute("aria-pressed", String(v.replace(/\\s/g, "") === hexToRgb(color).replace(/\\s/g, "")));
          }
        }
      },
    };
    live.push(entry); listen();

    function restore() {
      editor.focus();
      if (saved) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(saved); }
    }
    function run(cmd, value) {
      restore();
      try { document.execCommand("styleWithCSS", false, "true"); } catch (e) {}
      document.execCommand(cmd, false, value);
      update(); entry.refresh();
    }
    function wrapSelection(css) {
      restore();
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) { notify("Sélectionnez d’abord le texte à mettre en forme."); return; }
      var holder = document.createElement("div");
      holder.appendChild(sel.getRangeAt(0).cloneContents());
      document.execCommand("insertHTML", false, '<span data-ta-tmp="1" style="' + css + '">' + holder.innerHTML + "</span>");
      var span = editor.querySelector("[data-ta-tmp]");
      if (span) {
        span.removeAttribute("data-ta-tmp");
        var r = document.createRange(); r.selectNodeContents(span);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        saved = r.cloneRange();
      }
      update();
    }
    toolbar.addEventListener("mousedown", function (e) { if (e.target.closest("button")) e.preventDefault(); });
    toolbar.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-ta-cmd]");
      if (!btn || btn.disabled) return;
      var cmd = btn.getAttribute("data-ta-cmd") || "";
      if (cmd === "highlight") {
        var hl = toolbar.querySelector("[data-ta-hl]"); var color = (hl && hl.value) || cfg.highlightColor;
        var current = ""; try { restore(); current = document.queryCommandValue("hiliteColor"); } catch (err) {}
        if (!String(window.getSelection()) && !saved) { notify("Sélectionnez d’abord le texte à surligner."); return; }
        run("hiliteColor", current.replace(/\\s/g, "") === hexToRgb(color).replace(/\\s/g, "") ? "transparent" : color);
      } else if (cmd === "foreColor") {
        var fc = toolbar.querySelector("[data-ta-fc]"); run("foreColor", (fc && fc.value) || "#dc2626");
      } else run(cmd);
    });
    toolbar.addEventListener("change", function (e) {
      var t = e.target;
      if (t.matches("[data-ta-hl]")) { if (String(window.getSelection()) || saved) run("hiliteColor", t.value); return; }
      if (t.matches("[data-ta-fc]")) { run("foreColor", t.value); return; }
      if (t.matches("[data-ta-size]")) { var v = Number(t.value); if (v) wrapSelection("font-size:" + v + "px"); t.value = ""; return; }
      if (t.matches("[data-ta-effect]")) { if (t.value) wrapSelection(selectionEffectCss(t.value, cfg.effectColor)); t.value = ""; }
    });
  }
  function start() {
    var roots = document.querySelectorAll("[data-ta-site]");
    for (var i = 0; i < roots.length; i++) hydrate(roots[i]);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
`;

export function buildGenerated() {
  const originalWarn = process.emitWarning;
  process.emitWarning = () => {};
  let engine;
  try { engine = stripTypeScriptTypes(readFileSync(SRC, "utf8")); } finally { process.emitWarning = originalWarn; }

  // CSS : celui du Studio, sans l'éditeur autonome de l'inspecteur (.ta-designer) ni les règles de la façade du Studio.
  const css = readFileSync(CSS, "utf8").split("\n")
    .filter((l) => !l.startsWith(".ta-designer") && !l.startsWith("/* Éditeur autonome") && !l.startsWith("/* La façade") && !l.startsWith(".ta-root > textarea.ta-shadow"))
    .join("\n").trim();
  const siteCss = `${css}
.ta-site { display: flex; flex-direction: column; width: 100%; box-sizing: border-box; margin: 6px 0; }
.ta-site .ta-label { font-weight: 600; }
.ta-site .ta-status { min-height: 1em; font-size: .8em; opacity: .8; }
.ta-site > textarea.ta-shadow { display: none !important; }
.ta-site .ta-fallback { width: 100%; box-sizing: border-box; font: inherit; padding: 8px; border: 1px solid #98a2b3; border-radius: 6px; resize: vertical; }
.ta-site.ta-js .ta-fallback { display: none; }
.ta-site[data-ta-editable]:not(.ta-js) .ta-frame { display: none; }
.ta-site .ta-frame { min-height: 96px; }
.ta-site .ta-editor { min-height: 1.5em; }
`;

  const shared = `${engine}\n${EXTRA}`;
  const clientShared = shared.replace(/^export\s+/gm, "");
  const header = "// FICHIER GÉNÉRÉ par scripts/generate-site-textarea.mjs depuis studio/src/model/textarea.ts — ne pas modifier à la main.\n";
  const clientJs = `/* BERKIOS GRAPHIC — zones de texte multiligne (TextArea) du site web (généré). */\n(function () {\n"use strict";\n${clientShared}\n${BOOT}})();\n`;
  return `${header}${shared}\n\n/** Script à publier (textarea.js) : le même code que le Studio + l'activation des zones de texte de la page. */\nexport const TEXTAREA_CLIENT_JS = ${JSON.stringify(clientJs)};\n/** Feuille de style des zones de texte (à ajouter à site.css). */\nexport const TEXTAREA_CSS = ${JSON.stringify(siteCss)};\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = buildGenerated();
  if (process.argv.includes("--check")) {
    const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
    if (current !== text) { console.error("bridge/engines/site/textarea.generated.mjs n'est pas à jour : lancez node scripts/generate-site-textarea.mjs"); process.exit(1); }
    console.log("textarea.generated.mjs à jour");
  } else {
    writeFileSync(OUT, text);
    console.log(`écrit : ${path.relative(root, OUT)} (${text.length} octets)`);
  }
}
