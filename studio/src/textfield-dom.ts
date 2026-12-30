// BERKIOS GRAPHIC Studio — comportement dans le navigateur du « Champ de texte simple (TextField) ».
//
// Ce fichier est partagé : le Studio l'importe tel quel, et `scripts/generate-site-textfield.mjs` en tire le script
// `textfield.js` du site web (types retirés, aucune dépendance au Studio). Il ne doit donc utiliser que des API standard
// du navigateur et les fonctions de `model/textfield.ts`.
//
// Le vrai champ `<input class="tf-input">` reste l'élément lu par le reste du Studio (formulaires, liaisons, validation,
// commandes BERKIOS CODE : `.value`, `focus()`, événement `input`). Ce code ne fait qu'ajouter le confort de saisie.
import { applyTransform, counterText, filterSuggestions, normalizeSpaces, suggestionHtml } from "./model/textfield.ts";
import type { TextFieldConfig, TfSuggestion } from "./model/textfield.ts";

export interface TextFieldHooks {
  /** Le texte du champ a changé (saisie, effacement, suggestion choisie). */
  onValue?(id: string | null, value: string): void;
}

const tfRefreshers = new WeakMap<HTMLElement, () => void>();

const TF_FOCUSABLE = 'input:not([type="hidden"]):not([disabled]):not([readonly]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]):not([hidden]):not([tabindex="-1"])';

function tfFocusNext(from: HTMLElement): void {
  const all = Array.from(document.querySelectorAll<HTMLElement>(TF_FOCUSABLE)).filter((el) => el.offsetParent !== null || el === from);
  const at = all.indexOf(from);
  const next = at >= 0 ? all[at + 1] : undefined;
  if (next) next.focus();
}

function tfBind(el: HTMLElement, id: string | null, hooks: TextFieldHooks): void {
  let cfg: TextFieldConfig & { maxLength?: number };
  try { cfg = JSON.parse(el.getAttribute("data-tf-config") || "{}"); } catch { return; }
  const input = el.querySelector<HTMLInputElement>(".tf-input");
  if (!input) return;
  const list = el.querySelector<HTMLElement>(".tf-list");
  const counter = el.querySelector<HTMLElement>("[data-tf-counter]");
  const clear = el.querySelector<HTMLElement>("[data-tf-clear]");
  const max = Number(cfg.maxLength) || 0;
  // Site sans JavaScript : une <datalist> native sert de repli ; avec JavaScript, la liste du champ la remplace.
  input.removeAttribute("list");
  const suggestions: string[] = Array.isArray(cfg.suggestions) ? cfg.suggestions : [];
  let shown: TfSuggestion[] = [];
  let active = -1;

  const refresh = (): void => {
    if (counter) {
      counter.textContent = counterText(input.value, max);
      el.classList.toggle("is-near-limit", max > 0 && Array.from(input.value).length >= max * 0.9);
    }
  };
  tfRefreshers.set(el, refresh);

  const notify = (): void => { refresh(); if (hooks.onValue) hooks.onValue(id, input.value); };
  const setValue = (value: string): void => {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };

  // ── Suggestions (liste déroulante accessible : combobox / listbox) ──
  const setActive = (index: number): void => {
    if (!list) return;
    active = index;
    list.querySelectorAll<HTMLElement>("[role=option]").forEach((opt, i) => {
      opt.setAttribute("aria-selected", i === index ? "true" : "false");
      opt.classList.toggle("is-active", i === index);
    });
    const current = list.querySelector<HTMLElement>(`[data-i="${index}"]`);
    if (current) { input.setAttribute("aria-activedescendant", current.id); current.scrollIntoView({ block: "nearest" }); }
    else input.removeAttribute("aria-activedescendant");
  };
  const closeList = (): void => {
    if (!list) return;
    list.hidden = true;
    shown = [];
    active = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };
  const openList = (items: TfSuggestion[]): void => {
    if (!list) return;
    if (!items.length) { closeList(); return; }
    shown = items;
    const base = list.id || "tf-list";
    list.innerHTML = items.map((s, i) => `<li role="option" id="${base}-o${i}" data-i="${i}" aria-selected="false">${suggestionHtml(s)}</li>`).join("");
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    active = -1;
  };
  const update = (): void => {
    if (!list || !suggestions.length || input.readOnly || input.disabled || document.activeElement !== input) { closeList(); return; }
    openList(filterSuggestions(suggestions, input.value, { mode: cfg.suggestMode === "starts" ? "starts" : "contains", max: Number(cfg.maxSuggestions) || 6 }));
  };
  const choose = (index: number): void => {
    const picked = shown[index];
    if (!picked) return;
    closeList();
    setValue(picked.text);
    input.focus();
  };

  if (list) {
    // mousedown (et non click) : le champ garde le focus pendant le choix.
    list.addEventListener("mousedown", (ev) => {
      const option = (ev.target as HTMLElement).closest<HTMLElement>("[role=option]");
      if (!option) return;
      ev.preventDefault();
      choose(Number(option.getAttribute("data-i")));
    });
  }

  input.addEventListener("input", (ev) => {
    if (cfg.transform && cfg.transform !== "none" && !(ev as InputEvent).isComposing) {
      const before = input.value;
      const after = applyTransform(before, cfg.transform);
      if (after !== before) {
        const s = input.selectionStart;
        const e = input.selectionEnd;
        input.value = after;
        try { input.setSelectionRange(s === null ? after.length : Math.min(s, after.length), e === null ? after.length : Math.min(e, after.length)); } catch { /* type sans sélection */ }
      }
    }
    notify();
    update();
  });
  input.addEventListener("change", refresh);

  input.addEventListener("keydown", (ev) => {
    const open = !!list && !list.hidden;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      if (!list || !suggestions.length) return;
      ev.preventDefault();
      if (!open) { update(); if (!shown.length) return; setActive(ev.key === "ArrowDown" ? 0 : shown.length - 1); return; }
      const n = shown.length;
      setActive(ev.key === "ArrowDown" ? (active + 1) % n : (active - 1 + n) % n);
    } else if (ev.key === "Enter" && !ev.isComposing) {
      if (open && active >= 0) { ev.preventDefault(); choose(active); }
      else if (cfg.enterNext) { ev.preventDefault(); closeList(); tfFocusNext(input); }
    } else if (ev.key === "Escape") {
      if (open) { ev.preventDefault(); ev.stopPropagation(); closeList(); }
    } else if (ev.key === "Tab") {
      if (open && active >= 0) choose(active); else closeList();
    }
  });

  input.addEventListener("focus", () => { if (cfg.selectOnFocus) setTimeout(() => { try { input.select(); } catch { /* ignoré */ } }, 0); });
  input.addEventListener("blur", () => {
    closeList();
    if (cfg.trim || cfg.collapseSpaces) {
      const cleaned = normalizeSpaces(input.value, { trim: !!cfg.trim, collapseSpaces: !!cfg.collapseSpaces });
      if (cleaned !== input.value) setValue(cleaned);
    }
  });

  if (clear) {
    // mousedown : évite que le champ perde puis retrouve le focus (et referme la liste) avant le clic.
    clear.addEventListener("mousedown", (ev) => ev.preventDefault());
    clear.addEventListener("click", () => {
      closeList();
      setValue("");
      input.focus();
    });
  }
  refresh();
}

/** Active tous les champs de texte présents sous `root` (idempotent). */
export function hydrateTextFields(root: ParentNode, hooks: TextFieldHooks = {}, widgetIdOf: (el: HTMLElement) => string | null = (el) => { const w = el.closest<HTMLElement>("[data-widget]"); return w ? w.dataset.widget || null : null; }): void {
  root.querySelectorAll<HTMLElement>("[data-textfield-root]").forEach((el) => {
    if (el.getAttribute("data-tf-bound") === "1") return;
    el.setAttribute("data-tf-bound", "1");
    tfBind(el, widgetIdOf(el), hooks);
  });
}

/** À appeler après une modification de la valeur par le code (compteur à jour). */
export function refreshTextFields(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("[data-textfield-root]").forEach((el) => { const fn = tfRefreshers.get(el); if (fn) fn(); });
}
