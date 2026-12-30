// Boîtes de dialogue modales (clavier : Échap ferme, Entrée valide, focus piégé) et notifications.
import { h } from "./dom.js";

let toastHost = null;
export function toast(message, kind = "info", ms = 5000) {
  if (!toastHost) { toastHost = h("div", { class: "toasts", role: "status", "aria-live": "polite" }); document.body.append(toastHost); }
  const el = h("div", { class: `toast ${kind}`, text: message });
  toastHost.append(el);
  setTimeout(() => el.remove(), ms);
}

/** Ouvre une modale. `build(api)` retourne { body, actions? } ; api.close(value) la ferme et résout la promesse. */
export function modal({ title, wide = false, build }) {
  return new Promise((resolve) => {
    const previous = document.activeElement;
    let scrim;
    const close = (value) => { scrim.remove(); document.removeEventListener("keydown", onKey, true); previous?.focus?.(); resolve(value); };
    const api = { close, scrim: null };
    const { body, actions = [] } = build(api);
    const dlg = h("div", { class: "dlg" + (wide ? " wide" : ""), role: "dialog", "aria-modal": "true", "aria-label": title },
      h("div", { class: "dlg-head", text: title }), h("div", { class: "dlg-body" }, body), actions.length ? h("div", { class: "dlg-foot" }, actions) : null);
    scrim = h("div", { class: "scrim", onMousedown: (e) => { if (e.target === scrim) close(null); } }, dlg);
    api.scrim = scrim;
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); }
      else if (e.key === "Tab") {
        const f = [...dlg.querySelectorAll("button, input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((x) => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", onKey, true);
    document.body.append(scrim);
    (dlg.querySelector("[data-autofocus]") ?? dlg.querySelector("input, select, textarea, button"))?.focus();
  });
}

export const button = (text, { class: cls = "", ...props } = {}) => h("button", { class: `btn ${cls}`.trim(), type: "button", ...props }, text);

export function confirmDialog({ title, message, confirmLabel = "Confirmer", danger = false }) {
  return modal({ title, build: (api) => ({
    body: h("p", { text: message }),
    actions: [button("Annuler", { onClick: () => api.close(false) }), button(confirmLabel, { class: danger ? "danger" : "primary", "data-autofocus": "1", onClick: () => api.close(true) })],
  }) }).then((v) => v === true);
}

/** Saisie d'un texte ; `validate(value)` retourne un message d'erreur ou "". Résout null si annulé. */
export function promptDialog({ title, label, value = "", validate = () => "", confirmLabel = "OK", hint }) {
  return modal({ title, build: (api) => {
    const input = h("input", { type: "text", value, "data-autofocus": "1", "aria-label": label });
    const err = h("div", { class: "problem-box", hidden: true, role: "alert" });
    const submit = () => { const msg = validate(input.value); if (msg) { err.textContent = msg; err.hidden = false; input.focus(); return; } api.close(input.value); };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
    return { body: [h("div", { class: "field-row" }, h("label", { text: label }), input, hint ? h("span", { class: "hint", text: hint }) : null), err], actions: [button("Annuler", { onClick: () => api.close(null) }), button(confirmLabel, { class: "primary", onClick: submit })] };
  } });
}

export function messageDialog({ title, message, details }) {
  return modal({ title, build: (api) => ({ body: [h("p", { text: message }), details ? h("pre", { class: "warn-box", text: details, style: { whiteSpace: "pre-wrap", margin: 0 } }) : null], actions: [button("Fermer", { class: "primary", "data-autofocus": "1", onClick: () => api.close(true) })] }) });
}
