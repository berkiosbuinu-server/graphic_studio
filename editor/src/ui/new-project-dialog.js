// « Nouveau projet en ligne de commande » : nom, langage (BERKIOS CODE ou Core), langue de syntaxe, dossier parent (Bridge).
import { h } from "./dom.js";
import { modal, button } from "./dialogs.js";
import { ENGINES, SYNTAX_LANGUAGES, slugify } from "../core/project.js";

/** Retourne null si annulé, sinon { name, engine, language, parent|null }. `pickFolder()` → chemin ou null (Bridge uniquement). */
export function openNewProjectDialog({ pickFolder = null, defaultParent = "" } = {}) {
  return modal({ title: "Nouveau projet en ligne de commande", build: (api) => {
    let engine = "code", parent = defaultParent;
    const name = h("input", { type: "text", value: "Mon outil", "aria-label": "Nom du projet", "data-autofocus": "1" });
    const lang = h("select", { "aria-label": "Langue de syntaxe" }, ...SYNTAX_LANGUAGES.map((l) => h("option", { value: l.code, text: l.label + (l.preview ? " (préversion)" : "") })));
    const cards = h("div", { class: "cards", role: "radiogroup", "aria-label": "Langage du projet" });
    const where = h("span", { class: "hint" });
    const err = h("div", { class: "problem-box", hidden: true, role: "alert" });
    const renderCards = () => cards.replaceChildren(...Object.values(ENGINES).map((e) => h("button", { type: "button", class: "card" + (engine === e.id ? " sel" : ""), role: "radio", "aria-checked": String(engine === e.id), onClick: () => { engine = e.id; renderCards(); } }, h("strong", { text: `${e.label} (${e.extension})` }), h("span", { text: e.description }))));
    const renderWhere = () => { where.textContent = pickFolder ? (parent ? `Le projet sera créé dans : ${parent}${/[\\/]$/.test(parent) ? "" : "/"}${slugify(name.value)}` : "Choisissez le dossier qui contiendra le projet.") : "Le projet sera conservé dans ce navigateur (sans Bridge, pas d'exécution réelle ni de dossier sur le disque)."; };
    name.addEventListener("input", renderWhere);
    renderCards(); renderWhere();
    const submit = () => {
      if (!name.value.trim()) { err.hidden = false; err.textContent = "Donnez un nom au projet."; return; }
      if (pickFolder && !parent) { err.hidden = false; err.textContent = "Choisissez un dossier pour le projet."; return; }
      api.close({ name: name.value.trim(), engine, language: lang.value, parent: pickFolder ? parent : null });
    };
    name.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
    return {
      body: [err, h("div", { class: "field-row" }, h("label", { text: "Nom du projet" }), name), h("div", { class: "field-row" }, h("label", { text: "Langage" }), cards),
        h("div", { class: "field-row" }, h("label", { text: "Langue de syntaxe" }), lang, h("span", { class: "hint", text: "Pour BERKIOS Core : français, anglais, espagnol ou kiswahili. Modifiable ensuite dans les paramètres du projet." })),
        h("div", { class: "field-row" }, h("label", { text: "Emplacement" }), pickFolder ? h("div", { style: { display: "flex", gap: "8px" } }, button("Choisir un dossier…", { onClick: async () => { const p = await pickFolder(); if (p) { parent = p; renderWhere(); } } })) : null, where)],
      actions: [button("Annuler", { onClick: () => api.close(null) }), button("Créer", { class: "primary", onClick: submit })],
    };
  } });
}
