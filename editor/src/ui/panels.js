// Panneaux « Problèmes » et « Débogage ».
import { h, clear } from "./dom.js";
import { formatSnapshot, snapshotType, resolvePath } from "../core/values.js";

export class ProblemsPanel {
  constructor({ onReveal }) { this.onReveal = onReveal; this.el = h("div", { class: "pane" }); this.update([]); }
  update(diagnostics) {
    clear(this.el);
    if (!diagnostics.length) { this.el.append(h("div", { class: "muted", text: "Aucun problème détecté." })); return; }
    for (const d of diagnostics) {
      this.el.append(h("div", { class: "list-row", role: "button", tabindex: 0, onClick: () => this.onReveal(d.file, d.line, d.col) },
        h("span", { class: "sev", text: d.severity === "warning" ? "⚠" : "✖" }), h("span", { text: d.message }),
        h("span", { class: "loc", text: `${d.file}:${d.line}${d.col ? ":" + d.col : ""}` })));
    }
  }
}

/** Rendu d'un instantané de valeur : scalaires en ligne, listes/maps/objets dépliables. */
export function renderValue(snap, depth = 0) {
  if (snap && typeof snap === "object" && depth < 3 && ["list", "map", "obj"].includes(snap.$)) {
    const rows = snap.$ === "list" ? snap.items.map((v, i) => [String(i), v]) : snap.$ === "map" ? snap.entries.map(([k, v]) => [formatSnapshot(k, 40), v]) : Object.entries(snap.fields);
    return h("details", {}, h("summary", { class: "v", text: formatSnapshot(snap, 70) }), ...rows.map(([k, v]) => h("div", { class: "var" }, h("span", { class: "n", text: k }), renderValue(v, depth + 1))));
  }
  return h("span", { class: "v", text: formatSnapshot(snap, 200) });
}

export class DebugPanel {
  constructor({ onAction, onReveal, onToggleBreakpoint }) {
    this.cb = { onAction, onReveal, onToggleBreakpoint };
    this.watches = []; this.state = null; this.breakpoints = [];
    const b = (id, label, title) => h("button", { class: "btn small", title, "aria-label": title, dataset: { act: id }, onClick: () => this.cb.onAction(id) }, label);
    this.pill = h("span", { class: "state-pill", text: "inactif" });
    this.bar = h("div", { class: "dbg-bar" }, this.pill,
      b("continue", "▶ Continuer", "Continuer (F8)"), b("into", "⤵ Entrer", "Pas à pas détaillé (F11)"), b("over", "⤼ Enjamber", "Pas à pas principal (F10)"),
      b("out", "⤴ Sortir", "Pas à pas sortant (Maj+F11)"), b("back", "◀ Reculer", "Revenir à l'instruction précédente"), b("restart", "⟲ Relancer", "Relancer le débogage"), b("stop", "■ Arrêter", "Arrêter le débogage (Maj+F5)"),
      this.info = h("span", { class: "hint" }));
    this.vars = h("div", {}); this.stack = h("div", {}); this.watchList = h("div", {}); this.bpList = h("div", {});
    this.watchInput = h("input", { type: "text", placeholder: "variable, champ.sous, liste[0]", "aria-label": "Ajouter une observation", onKeydown: (e) => { if (e.key === "Enter" && e.target.value.trim()) { this.watches.push(e.target.value.trim()); e.target.value = ""; this.#renderWatch(); } } });
    this.el = h("div", { class: "dbg" }, this.bar,
      h("div", { class: "dbg-sec var-tree" }, h("h4", { text: "Variables" }), this.vars, h("h4", { text: "Observation" }), h("div", { class: "watch-in" }, this.watchInput), this.watchList),
      h("div", { class: "dbg-sec" }, h("h4", { text: "Pile d'appels" }), this.stack),
      h("div", { class: "dbg-sec" }, h("h4", { text: "Points d'arrêt" }), this.bpList));
    this.update(null, []);
  }
  update(state, breakpoints) {
    this.state = state; this.breakpoints = breakpoints;
    const status = state?.status ?? "idle";
    this.pill.textContent = { idle: "inactif", paused: "en pause", finished: "terminé", error: "erreur", truncated: "trace limitée" }[status];
    this.pill.className = `state-pill ${status}`;
    const active = status === "paused";
    for (const btn of this.bar.querySelectorAll("button")) {
      const act = btn.dataset.act;
      btn.disabled = act === "stop" ? !state : act === "restart" ? !state : act === "back" ? !state || state.index === 0 && active : !active;
    }
    this.info.textContent = state ? `étape ${Math.min(state.index + 1, state.total)} / ${state.total}${state.exitCode !== null && state.exitCode !== undefined ? ` · code de sortie ${state.exitCode}` : ""}` : "Lancez « Déboguer » (F6) pour démarrer.";
    clear(this.vars);
    if (state?.vars?.length) for (const [n, v] of state.vars) this.vars.append(h("div", { class: "var" }, h("span", { class: "n", text: n }), h("span", { class: "t", text: snapshotType(v) }), renderValue(v)));
    else this.vars.append(h("div", { class: "muted", text: state ? "Aucune variable dans ce contexte." : "—" }));
    clear(this.stack);
    for (const f of state?.stack ?? []) this.stack.append(h("div", { class: "list-row", onClick: () => this.cb.onReveal(f.file, f.line, 1) }, h("span", { text: f.fn ?? "?" }), h("span", { class: "loc", text: `${f.file}:${f.line}` })));
    if (!state?.stack?.length) this.stack.append(h("div", { class: "muted", text: "—" }));
    this.#renderWatch();
    clear(this.bpList);
    for (const bp of breakpoints) this.bpList.append(h("div", { class: "list-row", onClick: () => this.cb.onReveal(bp.file, bp.line, 1) }, h("span", { class: "sev", text: "●" }), h("span", { class: "loc", text: `${bp.file}:${bp.line}` }), h("span", { class: "grow" }),
      h("button", { class: "btn small flat", "aria-label": `Supprimer le point d'arrêt ${bp.file}:${bp.line}`, onClick: (e) => { e.stopPropagation(); this.cb.onToggleBreakpoint(bp.file, bp.line); } }, "✕")));
    if (!breakpoints.length) this.bpList.append(h("div", { class: "muted", text: "Cliquez à gauche d'un numéro de ligne pour en poser un." }));
  }
  #renderWatch() {
    clear(this.watchList);
    this.watches.forEach((expr, i) => {
      const r = this.state ? resolvePath(this.state.vars, expr) : { found: false };
      this.watchList.append(h("div", { class: "var" }, h("span", { class: "n", text: expr }), r.error ? h("span", { class: "v", text: r.error }) : r.found ? renderValue(r.value) : h("span", { class: "t", text: this.state ? "non défini ici" : "—" }),
        h("button", { class: "btn small flat", "aria-label": `Retirer l'observation ${expr}`, onClick: () => { this.watches.splice(i, 1); this.#renderWatch(); } }, "✕")));
    });
  }
}
