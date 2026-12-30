// Éditeur de code : <textarea> transparent superposé à un calque coloré. Numéros de ligne, points d'arrêt, erreurs, ligne d'exécution,
// complétion, indentation par 2 espaces (BERKIOS refuse les tabulations), commentaire Ctrl+/, annulation native conservée.
import { h, escapeHtml } from "./dom.js";
import { highlightLine } from "../core/highlight.js";
import { complete, wordBefore } from "../core/completions.js";
import { onEnter, onTab, onBackspace, toggleComment, positionOf, offsetOf } from "../core/text-edit.js";

const LH = 20;          // hauteur de ligne (px) : doit rester égale à --ce-lh dans editor.css
const PAD = 8;          // marge intérieure gauche du texte
const BIG_FILE = 6000;  // au-delà, pas de coloration (réactivité)

export class CodeEditor {
  constructor({ onChange = () => {}, onCursor = () => {}, onToggleBreakpoint = () => {}, onSave = () => {}, onShortcut = () => {} } = {}) {
    this.cb = { onChange, onCursor, onToggleBreakpoint, onSave, onShortcut };
    this.engine = "code"; this.language = "fr"; this.path = null;
    this.markers = { errors: [], breakpoints: new Set(), current: null };
    this.view = new Map(); // état par fichier : sélection et défilement
    this.charW = 0; this.raf = 0; this.completion = null;

    this.gutter = h("div", { class: "ce-gutter", onMousedown: (e) => this.#gutterClick(e) });
    this.pre = h("pre", { class: "ce-hl", "aria-hidden": "true" });
    this.input = h("textarea", { class: "ce-input", spellcheck: false, wrap: "off", autocapitalize: "off", autocomplete: "off", "aria-label": "Éditeur de code" });
    this.overlay = h("div", { class: "ce-overlay" });
    this.popup = h("div", { class: "ce-complete", hidden: true, role: "listbox" });
    this.body = h("div", { class: "ce-body" }, this.overlay, this.pre, this.input, this.popup);
    this.scroll = h("div", { class: "ce-scroll" }, this.gutter, this.body);
    this.el = h("div", { class: "ce" }, this.scroll);

    this.input.addEventListener("input", () => { this.#schedule(); this.cb.onChange(this.input.value); this.#updateCompletion(); });
    this.input.addEventListener("keydown", (e) => this.#keydown(e));
    for (const ev of ["keyup", "click", "select"]) this.input.addEventListener(ev, () => this.#cursor());
    this.input.addEventListener("blur", () => setTimeout(() => this.#closeCompletion(), 120));
    this.input.addEventListener("scroll", () => { /* le défilement est celui de .ce-scroll */ });
  }

  // ---- API publique ----
  getValue() { return this.input.value; }
  hasDocument() { return this.path !== null; }
  setDocument({ path, value, engine, language }) {
    this.#saveView();
    this.path = path; this.engine = engine; this.language = language;
    this.input.value = value;
    this.#renderAll();
    const v = this.view.get(path);
    this.input.setSelectionRange(v?.start ?? 0, v?.end ?? 0);
    this.scroll.scrollTop = v?.top ?? 0; this.scroll.scrollLeft = v?.left ?? 0;
    this.#cursor();
  }
  clearDocument() { this.#saveView(); this.path = null; this.input.value = ""; this.#renderAll(); }
  setReadOnly(flag) { this.input.readOnly = flag; this.el.classList.toggle("ce-readonly", flag); }
  setLanguage(engine, language) { this.engine = engine; this.language = language; this.#renderAll(); }
  setMarkers(markers) { this.markers = { errors: markers.errors ?? [], breakpoints: markers.breakpoints ?? new Set(), current: markers.current ?? null }; this.#renderMarkers(); }
  focus() { this.input.focus(); }
  reveal(line, col = 1) {
    const off = offsetOf(this.input.value, line, col);
    this.input.setSelectionRange(off, off);
    const top = Math.max(0, (line - 1) * LH - this.scroll.clientHeight / 2 + LH);
    this.scroll.scrollTop = top;
    this.#cursor();
  }
  /** Remplace tout le texte en conservant l'annulation si possible (ex. traduction automatique). */
  replaceAll(text) { this.input.focus(); this.input.select(); this.#insert(text); }

  // ---- rendu ----
  #schedule() { if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.#renderAll(); }); }
  #measure() {
    if (this.charW > 0) return;
    const probe = h("span", { class: "ce-probe", text: "M".repeat(100) });
    this.pre.append(probe);
    const w = probe.getBoundingClientRect().width / 100;
    probe.remove();
    if (w > 0) this.charW = w;
  }
  #renderAll() {
    this.#measure();
    const value = this.input.value, lines = value.split("\n");
    const html = lines.length > BIG_FILE ? escapeHtml(value) : lines.map((l) => highlightLine(l, this.engine, this.language).map((t) => (t.c ? `<span class="t-${t.c}">${escapeHtml(t.t)}</span>` : escapeHtml(t.t))).join("")).join("\n");
    this.pre.innerHTML = html + "\n";
    const maxLen = lines.reduce((m, l) => Math.max(m, l.length), 0);
    const width = Math.max(40, maxLen + 6) * (this.charW || 8) + PAD * 2;
    this.body.style.minWidth = `${width}px`;
    this.body.style.height = `${(lines.length + 1) * LH}px`;
    this.input.style.height = this.pre.style.height = `${(lines.length + 1) * LH}px`;
    if (this.gutter.childElementCount !== lines.length) {
      this.gutter.replaceChildren(...lines.map((_, i) => h("div", { class: "ln", dataset: { line: i + 1 } }, h("span", { class: "bp" }), h("span", { class: "num", text: String(i + 1) }))));
    }
    this.#renderMarkers();
  }
  #renderMarkers() {
    const { errors, breakpoints, current } = this.markers;
    const errLines = new Map(); for (const e of errors) if (!errLines.has(e.line)) errLines.set(e.line, e.message);
    for (const ln of this.gutter.children) {
      const n = Number(ln.dataset.line);
      ln.classList.toggle("bp-on", breakpoints.has(n));
      ln.classList.toggle("err", errLines.has(n));
      ln.classList.toggle("cur", current === n);
      if (errLines.has(n)) ln.title = errLines.get(n); else ln.removeAttribute("title");
    }
    this.overlay.replaceChildren(
      ...[...errLines.keys()].map((n) => h("div", { class: "ce-errline", style: { top: `${(n - 1) * LH}px` } })),
      ...(current ? [h("div", { class: "ce-curline", style: { top: `${(current - 1) * LH}px` } })] : []),
    );
  }

  // ---- interactions ----
  #gutterClick(e) {
    const ln = e.target.closest?.(".ln"); if (!ln) return;
    e.preventDefault();
    this.cb.onToggleBreakpoint(Number(ln.dataset.line));
  }
  #cursor() { const p = positionOf(this.input.value, this.input.selectionStart); this.cb.onCursor(p); }
  #saveView() { if (this.path) this.view.set(this.path, { start: this.input.selectionStart, end: this.input.selectionEnd, top: this.scroll.scrollTop, left: this.scroll.scrollLeft }); }

  #insert(text) {
    this.input.focus();
    let ok = false;
    try { ok = document.execCommand("insertText", false, text); } catch { ok = false; }
    if (!ok) { this.input.setRangeText(text, this.input.selectionStart, this.input.selectionEnd, "end"); this.input.dispatchEvent(new Event("input", { bubbles: true })); }
  }
  #apply(edit) {
    this.input.setSelectionRange(edit.from, edit.to);
    this.#insert(edit.text);
    this.input.setSelectionRange(edit.selStart, edit.selEnd);
    this.#cursor();
  }
  #state() { return { value: this.input.value, start: this.input.selectionStart, end: this.input.selectionEnd }; }

  #keydown(e) {
    if (this.input.readOnly) return;
    const mod = e.ctrlKey || e.metaKey;
    if (this.completion) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); this.#moveCompletion(e.key === "ArrowDown" ? 1 : -1); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); this.#acceptCompletion(); return; }
      if (e.key === "Escape") { e.preventDefault(); this.#closeCompletion(); return; }
    }
    if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); this.cb.onSave(e.shiftKey); return; }
    if (mod && e.key === "/") { e.preventDefault(); const ed = toggleComment(this.#state()); if (ed) this.#apply(ed); return; }
    if (e.key === "Enter" && !mod && !e.shiftKey && !e.altKey) { e.preventDefault(); this.#apply(onEnter(this.#state())); return; }
    if (e.key === "Tab" && !mod && !e.altKey) { e.preventDefault(); this.#apply(onTab(this.#state(), e.shiftKey)); return; }
    if (e.key === "Backspace" && !mod && !e.altKey) { const ed = onBackspace(this.#state()); if (ed) { e.preventDefault(); this.#apply(ed); } return; }
    if (["F5", "F6", "F7", "F8", "F10", "F11"].includes(e.key)) { e.preventDefault(); this.cb.onShortcut(e); }
  }

  // ---- complétion ----
  #updateCompletion() {
    if (this.input.readOnly || (this.engine !== "code" && this.engine !== "core")) return;
    const v = this.input.value, pos = this.input.selectionStart;
    if (this.input.selectionEnd !== pos) return this.#closeCompletion();
    const ls = v.lastIndexOf("\n", pos - 1) + 1;
    const prefix = wordBefore(v.slice(ls, pos), pos - ls);
    const items = prefix.length >= 2 ? complete({ engine: this.engine, language: this.language, prefix, limit: 8 }) : [];
    if (!items.length) return this.#closeCompletion();
    const { line, col } = positionOf(v, pos);
    this.completion = { items, index: 0, prefix, line, col };
    this.popup.replaceChildren(...items.map((it, i) => h("div", { class: "ce-item" + (i === 0 ? " sel" : ""), role: "option", onMousedown: (ev) => { ev.preventDefault(); this.completion.index = i; this.#acceptCompletion(); } }, h("span", { class: "ce-item-label", text: it.label }), h("span", { class: "ce-item-kind", text: it.kind }), it.detail ? h("span", { class: "ce-item-detail", text: it.detail }) : null)));
    this.popup.style.top = `${line * LH}px`;
    this.popup.style.left = `${PAD + (col - 1 - prefix.length) * (this.charW || 8)}px`;
    this.popup.hidden = false;
  }
  #moveCompletion(d) { const c = this.completion; c.index = (c.index + d + c.items.length) % c.items.length; [...this.popup.children].forEach((el, i) => el.classList.toggle("sel", i === c.index)); }
  #acceptCompletion() {
    const c = this.completion; if (!c) return;
    const item = c.items[c.index], pos = this.input.selectionStart;
    this.#closeCompletion();
    this.#apply({ from: pos - c.prefix.length, to: pos, text: item.insert, selStart: pos - c.prefix.length + item.insert.length, selEnd: pos - c.prefix.length + item.insert.length });
  }
  #closeCompletion() { this.completion = null; this.popup.hidden = true; }
}
