// Terminal : sortie (couleurs ANSI, stdout/stderr), ligne de commande avec historique et complétion (Tab).
import { h } from "./dom.js";
import { parseAnsi } from "../core/ansi.js";

const MAX_LINES = 5000;

export class Terminal {
  constructor({ onSubmit = () => {}, onComplete = () => [] } = {}) {
    this.cb = { onSubmit, onComplete };
    this.history = []; this.histIndex = -1;
    this.out = h("div", { class: "term-out", role: "log", "aria-live": "polite" });
    this.statusEl = h("div", { class: "term-status", hidden: true });
    this.prompt = h("span", { class: "term-prompt", text: "$" });
    this.input = h("input", { type: "text", spellcheck: false, autocomplete: "off", "aria-label": "Arguments de la ligne de commande", placeholder: "arguments…" });
    this.inputRow = h("div", { class: "term-in" }, this.prompt, this.input);
    this.el = h("div", { class: "term" }, this.out, this.statusEl, this.inputRow);
    this.current = null; this.currentStream = null;
    this.input.addEventListener("keydown", (e) => this.#key(e));
  }

  /** Écrit du texte (peut contenir plusieurs lignes ou une ligne partielle). stream : out | err | info | cmd. */
  write(stream, text) {
    const nearBottom = this.out.scrollHeight - this.out.scrollTop - this.out.clientHeight < 40;
    const parts = String(text).split("\n");
    parts.forEach((part, i) => {
      if (i > 0) this.current = null;
      if (part === "" && i < parts.length - 1 && this.current === null) { this.#line(stream).append(""); this.current = null; return; }
      if (part === "") return;
      if (!this.current || this.currentStream !== stream) { this.current = this.#line(stream); this.currentStream = stream; }
      for (const seg of parseAnsi(part)) {
        const cls = [seg.fg ? `a-${seg.fg}` : "", seg.bold ? "a-bold" : "", seg.italic ? "a-italic" : "", seg.underline ? "a-underline" : ""].filter(Boolean).join(" ");
        this.current.append(cls ? h("span", { class: cls, text: seg.text }) : document.createTextNode(seg.text));
      }
    });
    while (this.out.childElementCount > MAX_LINES) this.out.firstElementChild.remove();
    if (nearBottom) this.out.scrollTop = this.out.scrollHeight;
  }
  #line(stream) { const el = h("div", { class: `term-line ${stream}` }); this.out.append(el); return el; }

  /** Ligne complète d'information (ex. commande lancée). */
  info(text, kind = "info") { this.current = null; this.write(kind, text + "\n"); }
  clear() { this.out.replaceChildren(); this.current = null; this.setStatus(null); }
  /** Remplace tout le contenu (débogage : sortie produite jusqu'à l'étape courante). */
  setOutput(entries) { this.out.replaceChildren(); this.current = null; for (const e of entries) this.write(e.stream, e.text + "\n"); }
  setStatus(text, kind = "") { this.statusEl.hidden = !text; this.statusEl.textContent = text ?? ""; this.statusEl.className = `term-status ${kind}`; }
  setPrompt(text) { this.prompt.textContent = text; }
  setInput(value) { this.input.value = value; }
  getInput() { return this.input.value; }
  setInputEnabled(enabled, placeholder) { this.input.disabled = !enabled; this.input.placeholder = placeholder ?? "arguments…"; if (!enabled) this.input.value = ""; }
  focusInput() { this.input.focus(); }

  #key(e) {
    if (e.key === "Enter") {
      const value = this.input.value;
      if (value.trim() && this.history.at(-1) !== value) this.history.push(value);
      this.histIndex = -1;
      this.cb.onSubmit(value);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (!this.history.length) return;
      e.preventDefault();
      this.histIndex = e.key === "ArrowUp" ? (this.histIndex < 0 ? this.history.length - 1 : Math.max(0, this.histIndex - 1)) : (this.histIndex < 0 ? -1 : this.histIndex + 1);
      this.input.value = this.histIndex < 0 || this.histIndex >= this.history.length ? "" : this.history[this.histIndex];
      if (this.histIndex >= this.history.length) this.histIndex = -1;
    } else if (e.key === "Tab") {
      e.preventDefault();
      const value = this.input.value, items = this.cb.onComplete(value) ?? [];
      if (!items.length) return;
      const prefix = /\S*$/.exec(value)[0];
      if (items.length === 1) this.input.value = value.slice(0, value.length - prefix.length) + items[0].text + " ";
      else this.info(items.map((i) => i.text).join("   "), "info");
    }
  }
}
