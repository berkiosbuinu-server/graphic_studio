// Mini-utilitaires DOM (aucune dépendance). h("div", { class: "a", onClick: fn }, "texte", enfant)
const ALIASES = { for: "htmlFor", class: "className" };

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (/^on[A-Z]/.test(k) && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k.startsWith("aria-") || k === "role") el.setAttribute(k, v === true ? "true" : String(v));
    else if ((ALIASES[k] ?? k) in el && typeof v !== "object") {
      // Certaines propriétés sont en lecture seule (ex. input.list, input.form) : on retombe sur l'attribut HTML.
      try { el[ALIASES[k] ?? k] = v; } catch { el.setAttribute(k, v === true ? "" : String(v)); }
    } else el.setAttribute(k, v === true ? "" : String(v));
  }
  append(el, children);
  return el;
}
export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
export const escapeHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
