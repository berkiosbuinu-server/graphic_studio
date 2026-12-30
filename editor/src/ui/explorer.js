// Explorateur de fichiers du projet.
import { h, clear } from "./dom.js";

/** Ordre d'affichage : à chaque niveau, dossiers d'abord puis fichiers, par ordre alphabétique (comme l'explorateur du Bridge). */
export function sortEntries(entries) {
  const byParent = new Map();
  for (const e of entries) { const i = e.path.lastIndexOf("/"); const parent = i < 0 ? "" : e.path.slice(0, i); (byParent.get(parent) ?? byParent.set(parent, []).get(parent)).push(e); }
  const out = [];
  const walk = (parent) => {
    const kids = (byParent.get(parent) ?? []).slice().sort((a, b) => (a.type === b.type ? a.path.localeCompare(b.path, "fr", { sensitivity: "base" }) : a.type === "dir" ? -1 : 1));
    for (const k of kids) { out.push(k); if (k.type === "dir") walk(k.path); }
  };
  walk("");
  return out;
}

const iconOf = (p) => (/\.bks$/.test(p) ? "◆" : /\.bk$/.test(p) ? "◇" : /\.json$/.test(p) ? "{}" : /\.md$/.test(p) ? "¶" : "·");

export class Explorer {
  constructor({ onOpen, onCreate, onRename, onDelete, onRefresh }) {
    this.cb = { onOpen, onCreate, onRename, onDelete, onRefresh };
    this.expanded = new Set(["src"]); this.entries = []; this.entry = null; this.active = null; this.dirty = new Set();
    this.tree = h("div", { class: "tree", role: "tree" });
    this.title = h("span", { class: "grow", text: "Projet" });
    this.el = h("aside", { class: "side" },
      h("div", { class: "side-head" }, this.title,
        h("button", { class: "btn small flat", title: "Nouveau fichier", "aria-label": "Nouveau fichier", onClick: () => this.cb.onCreate("file", this.#selectedDir()) }, "＋ fichier"),
        h("button", { class: "btn small flat", title: "Nouveau dossier", "aria-label": "Nouveau dossier", onClick: () => this.cb.onCreate("dir", this.#selectedDir()) }, "＋ dossier"),
        h("button", { class: "btn small flat", title: "Actualiser", "aria-label": "Actualiser", onClick: () => this.cb.onRefresh() }, "⟳")),
      this.tree);
  }
  #selectedDir() { if (!this.active) return ""; const i = this.active.lastIndexOf("/"); return i < 0 ? "" : this.active.slice(0, i); }
  setProjectName(name) { this.title.textContent = name; }
  update({ entries = this.entries, entry = this.entry, active = this.active, dirty = this.dirty } = {}) { Object.assign(this, { entries: entries === this.entries ? entries : sortEntries(entries), entry, active, dirty }); this.#render(); }

  #render() {
    clear(this.tree);
    const visible = (p) => { const parts = p.split("/"); for (let i = 1; i < parts.length; i++) if (!this.expanded.has(parts.slice(0, i).join("/"))) return false; return true; };
    for (const e of this.entries) {
      if (!visible(e.path)) continue;
      const depth = e.path.split("/").length - 1, name = e.path.split("/").pop();
      const isDir = e.type === "dir", open = this.expanded.has(e.path);
      const row = h("div", { class: "node" + (e.path === this.active ? " active" : ""), style: { "--depth": depth }, role: "treeitem", dataset: { path: e.path }, title: e.path,
        onClick: () => { if (isDir) { open ? this.expanded.delete(e.path) : this.expanded.add(e.path); this.#render(); } else this.cb.onOpen(e.path); } },
        h("span", { text: isDir ? (open ? "▾" : "▸") : iconOf(e.path) }),
        h("span", { text: name }),
        e.path === this.entry ? h("span", { class: "entry", title: "Fichier d'entrée du projet", text: "★" }) : null,
        this.dirty.has(e.path) ? h("span", { class: "dirty", title: "Modifié, non enregistré", text: "●" }) : null,
        h("span", { class: "tools" },
          h("button", { class: "btn small flat", title: "Renommer", "aria-label": `Renommer ${name}`, onClick: (ev) => { ev.stopPropagation(); this.cb.onRename(e.path, e.type); } }, "✎"),
          h("button", { class: "btn small flat", title: "Supprimer", "aria-label": `Supprimer ${name}`, onClick: (ev) => { ev.stopPropagation(); this.cb.onDelete(e.path, e.type); } }, "🗑")));
      this.tree.append(row);
    }
    if (!this.entries.length) this.tree.append(h("div", { class: "muted", text: "Projet vide." }));
  }
}
