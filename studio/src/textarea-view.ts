// BERKIOS GRAPHIC Studio — rendu et comportement du composant « Zone de texte multiligne (TextArea) ».
//
// Le champ visible est un élément `contenteditable` (saisie enrichie) ; un <textarea> masqué
// `data-bound-control="input"` reste la « façade » lue par le reste du Studio (formulaires, liaisons,
// commandes BERKIOS CODE : `.value`, `focus()`, événement `input`) sans que ce code ait à connaître l'éditeur.
import "./textarea.css";
import {
  clampInsertion, defaultTextAreaConfig, frameResizeCss, htmlToPlainText, plainTextToHtml, sanitizeRichHtml, selectionEffectCss,
  tabInsertion, textAreaConfigOf, textAreaLayout, TA_LABELS, TA_TEXT_EFFECTS,
  type TaTextEffect, type TextAreaConfig,
} from "./model/textarea.ts";

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c] as string));

/** Contenu enrichi saisi pendant l'aperçu (les nouveaux rendus du canevas le restituent avec sa mise en forme). */
const richValues = new Map<string, { html: string; text: string }>();
export function forgetTextAreaValues(): void { richValues.clear(); }

const FONT_SIZES = [12, 14, 16, 18, 24, 32, 48];

function toolbarMarkup(cfg: TextAreaConfig, inert: boolean): string {
  const b = (cmd: string, label: string, title: string, extra = "") =>
    `<button type="button" class="ta-btn" data-ta-cmd="${cmd}" title="${esc(title)}" aria-label="${esc(title)}" aria-pressed="false" ${inert ? 'tabindex="-1"' : ""}${extra}>${label}</button>`;
  return `<div class="ta-toolbar" role="toolbar" aria-label="Mise en forme du texte"${inert ? ' aria-hidden="true"' : ""}>
    ${b("bold", "<b>G</b>", "Gras (Ctrl+B)")}${b("italic", "<i>I</i>", "Italique (Ctrl+I)")}${b("underline", "<u>S</u>", "Souligné (Ctrl+U)")}${b("strikeThrough", "<s>B</s>", "Barré")}
    <span class="ta-sep"></span>
    ${b("highlight", "<span class=\"ta-hl\">ab</span>", "Surligner la sélection")}<input type="color" class="ta-color" data-ta-hl value="${cfg.highlightColor}" title="Couleur de surlignage" aria-label="Couleur de surlignage"${inert ? ' tabindex="-1"' : ""}>
    ${b("foreColor", "<span class=\"ta-fc\">A</span>", "Appliquer la couleur de texte")}<input type="color" class="ta-color" data-ta-fc value="#dc2626" title="Couleur du texte" aria-label="Couleur du texte"${inert ? ' tabindex="-1"' : ""}>
    <span class="ta-sep"></span>
    <select class="ta-select" data-ta-size title="Taille du texte" aria-label="Taille du texte"${inert ? ' tabindex="-1"' : ""}><option value="">Taille</option>${FONT_SIZES.map((s) => `<option value="${s}">${s}</option>`).join("")}</select>
    <select class="ta-select" data-ta-effect title="Effet sur la sélection" aria-label="Effet sur la sélection"${inert ? ' tabindex="-1"' : ""}><option value="">Effet</option>${TA_TEXT_EFFECTS.map((e) => `<option value="${e}">${TA_LABELS.textEffect[e]}</option>`).join("")}</select>
    <span class="ta-sep"></span>
    ${b("justifyLeft", "⇤", "Aligner à gauche")}${b("justifyCenter", "↔", "Centrer")}${b("justifyRight", "⇥", "Aligner à droite")}${b("justifyFull", "☰", "Justifier")}
    <span class="ta-sep"></span>
    ${b("insertUnorderedList", "•", "Liste à puces")}${b("insertOrderedList", "1.", "Liste numérotée")}
    <span class="ta-sep"></span>
    ${b("undo", "↶", "Annuler (Ctrl+Z)")}${b("redo", "↷", "Rétablir (Ctrl+Y)")}${b("removeFormat", "✕", "Effacer la mise en forme")}
  </div>`;
}

export interface TextAreaMarkupOptions {
  mode: "edit" | "preview";
  /** Style du corps du composant (couleurs, police…) déjà calculé par le Studio. */
  bodyStyle: string;
  iconHtml: string;
  /** Libellé déjà échappé. */
  label: string;
  /** Libellé visible (retours à la ligne conservés) ; `label` reste utilisé pour les attributs. */
  labelHtml?: string;
  /** Valeur saisie pendant l'aperçu ; undefined = contenu initial du composant. */
  value: string | undefined;
  bindingAttr: string;
  /** Éditeur autonome (inspecteur) : pas de libellé ni de textarea masqué. */
  designer?: boolean;
}

function initialContent(id: string, cfg: TextAreaConfig, value: string | undefined): string {
  if (value !== undefined) {
    const entry = richValues.get(id);
    if (cfg.rich && entry && entry.text === value) return sanitizeRichHtml(entry.html);
    return plainTextToHtml(value);
  }
  return cfg.rich ? sanitizeRichHtml(cfg.html) : plainTextToHtml(htmlToPlainText(cfg.html));
}

export function textAreaMarkup(w: { id: string; textArea?: unknown }, o: TextAreaMarkupOptions): string {
  const cfg = textAreaConfigOf(w);
  const layout = textAreaLayout(cfg);
  const content = initialContent(w.id, cfg, o.value);
  const editable = o.mode === "preview" && !cfg.readOnly;
  const plain = htmlToPlainText(content);
  const placeholder = cfg.placeholder || "";
  const frameStyle = `${layout.frame};${frameResizeCss(cfg)}`;
  const showToolbar = cfg.rich && cfg.toolbar && !cfg.readOnly;
  const editorAttrs = editable
    ? `contenteditable="${cfg.rich ? "true" : "plaintext-only"}" spellcheck="${cfg.spellcheck}"`
    : `contenteditable="false"`;
  const label = o.label ? `<label class="w-text">${o.iconHtml}${o.labelHtml ?? o.label}</label>` : "";
  return `<div class="w-body w-form-special w-textarea-body ta-root" data-textarea-root data-ta-config="${esc(JSON.stringify({ ...cfg, html: "" }))}" style="${o.bodyStyle};align-items:stretch;flex-direction:column;--ta-accent:${cfg.effectColor}">
    ${o.designer ? "" : label}${showToolbar ? toolbarMarkup(cfg, !editable) : ""}
    <div class="ta-frame ${layout.classes.join(" ")}" style="${frameStyle}"><div class="ta-scroll" style="${layout.scroll}"><div class="ta-editor${plain === "" ? " is-empty" : ""}" ${editorAttrs} role="textbox" aria-multiline="true" aria-label="${o.label || "Zone de texte"}" data-placeholder="${esc(placeholder)}" style="${layout.editor}">${content}</div></div></div>
    ${o.designer ? "" : `<textarea class="w-native ta-shadow" hidden tabindex="-1" aria-hidden="true" data-bound-control="input"${o.bindingAttr}>${esc(plain)}</textarea><small class="validation-message" data-validation-message aria-live="polite"></small>`}
  </div>`;
}

// ───────────────────────── Comportement ─────────────────────────

export interface TextAreaHooks {
  /** Le texte brut a changé (saisie, outil de la barre) : permet de mettre à jour les valeurs du formulaire. */
  onValue?(id: string, text: string): void;
  /** Information à l'utilisateur (ex. « Sélectionnez du texte »). */
  notify?(message: string): void;
}

interface Live { editor: HTMLElement; refresh(): void }
const live = new Set<Live>();
let selectionListener = false;
function ensureSelectionListener() {
  if (selectionListener) return;
  selectionListener = true;
  document.addEventListener("selectionchange", () => {
    for (const l of live) { if (!l.editor.isConnected) live.delete(l); else l.refresh(); }
  });
}

const hexToRgb = (h: string): string => { const n = parseInt(h.slice(1), 16); return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`; };

/** Active tous les éditeurs de zone de texte présents sous `root` (idempotent). */
export function initTextAreas(root: ParentNode, hooks: TextAreaHooks = {}, widgetIdOf: (el: HTMLElement) => string | null = (el) => el.closest<HTMLElement>("[data-widget]")?.dataset.widget ?? null): void {
  root.querySelectorAll<HTMLElement>("[data-textarea-root]").forEach((el) => {
    if (el.dataset.taBound === "1") return;
    el.dataset.taBound = "1";
    const id = widgetIdOf(el);
    bindEditor(el, id, hooks);
  });
}

/** Branche un éditeur autonome (aperçu du contenu initial dans l'inspecteur). */
export function bindTextAreaDesigner(root: HTMLElement, cfg: TextAreaConfig, onChange: (html: string, text: string) => void, hooks: TextAreaHooks = {}): void {
  if (root.dataset.taBound === "1") return;
  root.dataset.taBound = "1";
  bindEditor(root, null, hooks, cfg, onChange);
}

function bindEditor(root: HTMLElement, id: string | null, hooks: TextAreaHooks, cfgOverride?: TextAreaConfig, onChange?: (html: string, text: string) => void): void {
  const editor = root.querySelector<HTMLElement>(".ta-editor");
  const frame = root.querySelector<HTMLElement>(".ta-frame");
  const scroll = root.querySelector<HTMLElement>(".ta-scroll");
  const toolbar = root.querySelector<HTMLElement>(".ta-toolbar");
  const shadow = root.querySelector<HTMLTextAreaElement>("textarea.ta-shadow");
  if (!editor || !frame || !scroll) return;
  const cfg: TextAreaConfig = cfgOverride ?? textAreaConfigOf({ textArea: readConfig(root) });
  const editable = editor.getAttribute("contenteditable") !== "false";
  const state = { text: htmlToPlainText(editor.innerHTML) };
  const length = () => [...state.text].length;

  // « plaintext-only » n'existe pas partout : repli sur un éditeur riche dont on neutralise les collages.
  if (editable && !cfg.rich && editor.contentEditable !== "plaintext-only") editor.contentEditable = "true";

  const update = () => {
    const html = editor.innerHTML;
    state.text = htmlToPlainText(html);
    editor.classList.toggle("is-empty", state.text === "" && !editor.querySelector("li"));
    if (id) richValues.set(id, { html: cfg.rich ? html : plainTextToHtml(state.text), text: state.text });
    onChange?.(sanitizeRichHtml(html), state.text);
    if (shadow) shadow.dispatchEvent(new Event("input", { bubbles: true }));
    if (id) hooks.onValue?.(id, state.text);
  };

  // Valeur initiale visible des autres parties du Studio (formulaires, lecture directe des valeurs).
  if (id && state.text !== "") { richValues.set(id, { html: editor.innerHTML, text: state.text }); hooks.onValue?.(id, state.text); }

  // Façade <textarea> : `.value`, `focus()`, `select()` agissent sur l'éditeur.
  if (shadow) {
    Object.defineProperty(shadow, "value", {
      configurable: true,
      get: () => state.text,
      set: (v: unknown) => {
        const text = String(v ?? "").replace(/\r\n?/g, "\n");
        state.text = text;
        editor.innerHTML = plainTextToHtml(text);
        editor.classList.toggle("is-empty", text === "");
        if (id) richValues.set(id, { html: editor.innerHTML, text });
      },
    });
    shadow.focus = (options?: FocusOptions) => editor.focus(options);
    shadow.select = () => { const r = document.createRange(); r.selectNodeContents(editor); const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(r); };
    new MutationObserver(() => {
      frame.classList.toggle("is-invalid", shadow.getAttribute("aria-invalid") === "true");
      const locked = shadow.disabled || shadow.readOnly || cfg.readOnly;
      editor.contentEditable = locked ? "false" : cfg.rich || editor.contentEditable === "true" ? "true" : "plaintext-only";
      toolbar?.querySelectorAll<HTMLButtonElement | HTMLSelectElement | HTMLInputElement>("button,select,input").forEach((c) => { c.disabled = locked; });
    }).observe(shadow, { attributes: true, attributeFilter: ["aria-invalid", "disabled", "readonly"] });
  }
  if (!editable) return;

  // Clic dans la zone vide : le curseur va à la fin du texte.
  scroll.addEventListener("mousedown", (e) => {
    if (e.target === scroll || e.target === frame) {
      e.preventDefault();
      editor.focus();
      const r = document.createRange(); r.selectNodeContents(editor); r.collapse(false);
      const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(r);
    }
  });

  editor.addEventListener("input", update);

  // Longueur maximale.
  editor.addEventListener("beforeinput", (e) => {
    if (!cfg.maxLength) return;
    const ev = e as InputEvent;
    if (!ev.inputType.startsWith("insert")) return;
    const data = ev.data ?? ev.dataTransfer?.getData("text/plain") ?? (ev.inputType === "insertParagraph" || ev.inputType === "insertLineBreak" ? "\n" : "");
    if (!data) return;
    const selected = window.getSelection()?.toString().length ?? 0;
    if (length() + [...data].length - selected > cfg.maxLength) ev.preventDefault();
  });

  const insertText = (text: string) => {
    const selected = window.getSelection()?.toString() ?? "";
    const clamped = clampInsertion(length(), text, [...selected].length, cfg.maxLength);
    if (!clamped) return;
    if (cfg.rich && clamped.includes("\n")) {
      // Un saut de ligne = <br> (insertLineBreak place correctement le curseur après le saut).
      clamped.split("\n").forEach((part, i) => {
        if (i > 0) document.execCommand("insertLineBreak");
        if (part) document.execCommand("insertText", false, part);
      });
    } else document.execCommand("insertText", false, clamped);
    update();
  };

  // Collage : jamais de HTML brut (liste blanche) ; texte seul en saisie simple.
  editor.addEventListener("paste", (e) => {
    e.preventDefault();
    const data = e.clipboardData;
    if (!data) return;
    const text = data.getData("text/plain");
    const html = cfg.rich ? data.getData("text/html") : "";
    if (html) {
      const clean = sanitizeRichHtml(html).replace(/[\r\n]+\s*/g, " ");
      const selected = [...(window.getSelection()?.toString() ?? "")].length;
      if (!cfg.maxLength || length() - selected + [...htmlToPlainText(clean)].length <= cfg.maxLength) { document.execCommand("insertHTML", false, clean); update(); return; }
    }
    insertText(text.replace(/\r\n?/g, "\n"));
  });
  editor.addEventListener("drop", (e) => e.preventDefault());

  const inList = () => { const n = window.getSelection()?.anchorNode; const el = n instanceof Element ? n : n?.parentElement; return Boolean(el?.closest("li")); };
  const outdent = () => {
    const sel = window.getSelection();
    if (!sel?.isCollapsed || sel.anchorNode?.nodeType !== 3) return;
    const before = (sel.anchorNode as Text).data.slice(0, sel.anchorOffset);
    const unit = tabInsertion(cfg);
    const n = unit === "\t" ? (before.endsWith("\t") ? 1 : 0) : unit && before.endsWith(unit) ? unit.length : 0;
    for (let i = 0; i < n; i++) document.execCommand("delete");
    update();
  };

  editor.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const unit = tabInsertion(cfg);
      if (unit === null) return; // « Passe au champ suivant » : comportement normal du navigateur
      e.preventDefault();
      if (e.shiftKey) outdent(); else insertText(unit);
    } else if (e.key === "Enter" && !e.ctrlKey && !e.altKey && !e.metaKey && cfg.rich && !inList()) {
      e.preventDefault(); // un seul modèle de ligne : <br> (au lieu de <div> selon le navigateur)
      insertText("\n");
    }
  });

  // ── Barre d'outils ──
  if (!toolbar) return;
  let saved: Range | null = null;
  const within = (n: Node | null) => Boolean(n && editor.contains(n));
  const entry: Live = {
    editor,
    refresh() {
      const sel = window.getSelection();
      if (sel && sel.rangeCount && within(sel.anchorNode) && within(sel.focusNode)) saved = sel.getRangeAt(0).cloneRange();
      else return;
      toolbar.querySelectorAll<HTMLButtonElement>("button[data-ta-cmd]").forEach((btn) => {
        const cmd = btn.dataset.taCmd || "";
        if (["bold", "italic", "underline", "strikeThrough", "insertUnorderedList", "insertOrderedList", "justifyLeft", "justifyCenter", "justifyRight", "justifyFull"].includes(cmd)) {
          let on = false; try { on = document.queryCommandState(cmd); } catch { /* commande non prise en charge */ }
          btn.setAttribute("aria-pressed", String(on));
        } else if (cmd === "highlight") {
          let v = ""; try { v = document.queryCommandValue("hiliteColor"); } catch { /* ignoré */ }
          const color = toolbar.querySelector<HTMLInputElement>("[data-ta-hl]")?.value || cfg.highlightColor;
          btn.setAttribute("aria-pressed", String(v.replace(/\s/g, "") === hexToRgb(color).replace(/\s/g, "")));
        }
      });
    },
  };
  live.add(entry); ensureSelectionListener();

  const restore = () => {
    editor.focus();
    if (saved) { const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(saved); }
  };
  const selectionText = () => window.getSelection()?.toString() ?? "";
  const run = (cmd: string, value?: string) => {
    restore();
    try { document.execCommand("styleWithCSS", false, "true"); } catch { /* ignoré */ }
    document.execCommand(cmd, false, value);
    update(); entry.refresh();
  };
  const wrapSelection = (css: string) => {
    restore();
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) { hooks.notify?.("Sélectionnez d’abord le texte à mettre en forme."); return; }
    const holder = document.createElement("div");
    holder.appendChild(sel.getRangeAt(0).cloneContents());
    document.execCommand("insertHTML", false, `<span data-ta-tmp="1" style="${css}">${holder.innerHTML}</span>`);
    // La sélection reste sur le texte mis en forme : on peut enchaîner gras, couleur, taille, effet…
    const span = editor.querySelector<HTMLElement>("[data-ta-tmp]");
    if (span) {
      span.removeAttribute("data-ta-tmp");
      const r = document.createRange(); r.selectNodeContents(span);
      const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(r);
      saved = r.cloneRange();
    }
    update();
  };

  toolbar.addEventListener("mousedown", (e) => { if ((e.target as HTMLElement).closest("button")) e.preventDefault(); });
  toolbar.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-ta-cmd]");
    if (!btn || btn.disabled) return;
    const cmd = btn.dataset.taCmd || "";
    if (cmd === "highlight") {
      const color = toolbar.querySelector<HTMLInputElement>("[data-ta-hl]")?.value || cfg.highlightColor;
      let current = ""; try { restore(); current = document.queryCommandValue("hiliteColor"); } catch { /* ignoré */ }
      if (!selectionText() && !saved) { hooks.notify?.("Sélectionnez d’abord le texte à surligner."); return; }
      run("hiliteColor", current.replace(/\s/g, "") === hexToRgb(color).replace(/\s/g, "") ? "transparent" : color);
    } else if (cmd === "foreColor") {
      run("foreColor", toolbar.querySelector<HTMLInputElement>("[data-ta-fc]")?.value || "#dc2626");
    } else run(cmd);
  });
  toolbar.addEventListener("change", (e) => {
    const t = e.target as HTMLElement;
    if (t.matches("[data-ta-hl]")) { if (selectionText() || saved) run("hiliteColor", (t as HTMLInputElement).value); return; }
    if (t.matches("[data-ta-fc]")) { run("foreColor", (t as HTMLInputElement).value); return; }
    if (t.matches("[data-ta-size]")) { const v = Number((t as HTMLSelectElement).value); if (v) wrapSelection(`font-size:${v}px`); (t as HTMLSelectElement).value = ""; return; }
    if (t.matches("[data-ta-effect]")) {
      const v = (t as HTMLSelectElement).value as TaTextEffect;
      if (v) wrapSelection(selectionEffectCss(v, cfg.effectColor));
      (t as HTMLSelectElement).value = "";
    }
  });
}

/** Configuration relue depuis le DOM de rendu (l'attribut data-ta-config est posé par le Studio). */
function readConfig(root: HTMLElement): unknown {
  try { return JSON.parse(root.dataset.taConfig || "null") ?? defaultTextAreaConfig(); } catch { return defaultTextAreaConfig(); }
}
