// « Paramètres du projet » : nom, langage (BERKIOS CODE ou Core), langue de syntaxe, fichier d'entrée, exécution, émulation, débogage.
import { h } from "./dom.js";
import { modal, button } from "./dialogs.js";
import { ENGINES, SYNTAX_LANGUAGES, EMULATOR_PROFILES, normalizeManifest, defaultEntry, engineOfPath, extensionOfEngine } from "../core/project.js";

const envToText = (env) => Object.entries(env ?? {}).map(([k, v]) => `${k}=${v}`).join("\n");
export function textToEnv(text) {
  const env = {};
  for (const line of String(text).split(/\r?\n/)) { const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(line); if (m) env[m[1]] = m[2].trim(); }
  return env;
}

/**
 * Ouvre la fenêtre. `mode: "edit"` modifie un projet ouvert ; retourne null si annulé, sinon
 * { manifest, createEntry: { path, engine, language } | null, translate: boolean, engineChanged, languageChanged }.
 */
export function openSettingsDialog({ manifest, files = [], title = "Paramètres du projet" }) {
  const startEngine = manifest.editor.engine, startLanguage = manifest.language;
  return modal({ title, wide: true, build: (api) => {
    const f = { engine: startEngine, language: startLanguage, entry: manifest.entry };
    const text = (v, p = {}) => h("input", { type: "text", value: v ?? "", ...p });
    const name = text(manifest.name, { "aria-label": "Nom du projet", "data-autofocus": "1" });
    const version = text(manifest.version, { "aria-label": "Version" });
    const author = text(manifest.author, { "aria-label": "Auteur" });
    const description = text(manifest.description, { "aria-label": "Description" });
    const entry = text(manifest.entry, { list: "entry-files", "aria-label": "Fichier d'entrée" });
    const entryList = h("datalist", { id: "entry-files" });
    const args = text(manifest.editor.run.args, { "aria-label": "Arguments par défaut", placeholder: 'ex. saluer Alice --fort' });
    const timeout = h("input", { type: "number", min: 1, max: 600, value: manifest.editor.run.timeoutSec, "aria-label": "Délai maximal (secondes)" });
    const profile = h("select", { "aria-label": "Profil d'émulation" }, ...Object.values(EMULATOR_PROFILES).map((p) => h("option", { value: p.id, selected: p.id === manifest.editor.emulator.profile, text: p.label })));
    const cols = h("input", { type: "number", min: 20, max: 400, value: manifest.editor.emulator.columns, "aria-label": "Colonnes du terminal" });
    const rows = h("input", { type: "number", min: 5, max: 200, value: manifest.editor.emulator.rows, "aria-label": "Lignes du terminal" });
    const env = h("textarea", { class: "field", rows: 3, spellcheck: false, "aria-label": "Variables d'environnement émulées", placeholder: "HOME=/home/moi\nLANG=fr_FR.UTF-8" }, envToText(manifest.editor.emulator.env));
    const maxTrace = h("input", { type: "number", min: 100, max: 200000, value: manifest.editor.debug.maxTrace, "aria-label": "Étapes de trace" });
    const stopOnEntry = h("input", { type: "checkbox", checked: manifest.editor.debug.stopOnEntry, id: "soe" });
    const langSel = h("select", { "aria-label": "Langue de syntaxe" }, ...SYNTAX_LANGUAGES.map((l) => h("option", { value: l.code, selected: l.code === f.language, text: l.label + (l.preview ? " (préversion)" : "") })));
    const doTranslate = h("input", { type: "checkbox", checked: true, id: "tr" });
    const notes = h("div", { class: "warn-box", hidden: true }), errors = h("div", { class: "problem-box", hidden: true, role: "alert" });
    const cards = h("div", { class: "cards", role: "radiogroup", "aria-label": "Langage du projet" });
    const trRow = h("label", { class: "hint", for: "tr" }, doTranslate, " Traduire le code existant vers la nouvelle langue de syntaxe (BERKIOS CODE uniquement)");
    trRow.hidden = true;

    const renderCards = () => cards.replaceChildren(...Object.values(ENGINES).map((e) => h("button", { type: "button", class: "card" + (f.engine === e.id ? " sel" : ""), role: "radio", "aria-checked": String(f.engine === e.id), onClick: () => { const prev = f.engine; f.engine = e.id; if (engineOfPath(entry.value) !== e.id) entry.value = defaultEntry(e.id); if (prev !== e.id) refresh(); renderCards(); } },
      h("strong", { text: `${e.label} (${e.extension})` }), h("span", { text: e.description }))));
    const refresh = () => {
      const ext = extensionOfEngine(f.engine);
      entryList.replaceChildren(...files.filter((p) => p.endsWith(ext)).map((p) => h("option", { value: p })));
      const msgs = [];
      if (!files.includes(entry.value)) msgs.push(`Le fichier « ${entry.value} » n'existe pas : un fichier de démarrage ${ENGINES[f.engine].label} sera créé.`);
      if (f.engine !== startEngine) msgs.push("Le langage change : l'ancien fichier d'entrée reste dans le projet, il n'est ni modifié ni supprimé.");
      const langChanged = langSel.value !== startLanguage;
      trRow.hidden = !(langChanged && f.engine === "code" && startEngine === "code");
      if (langChanged && f.engine === "core") msgs.push("BERKIOS Core refuse le mélange de langues : réécrivez les mots-clés des fichiers .bks existants dans la nouvelle langue.");
      notes.hidden = !msgs.length; notes.replaceChildren(...msgs.map((m) => h("div", { text: m })));
    };
    entry.addEventListener("input", () => { const e = engineOfPath(entry.value); if (e && e !== f.engine) { f.engine = e; renderCards(); } refresh(); });
    langSel.addEventListener("change", refresh);
    renderCards(); refresh();

    const submit = () => {
      const draft = structuredClone(manifest);
      Object.assign(draft, { name: name.value, version: version.value, author: author.value, description: description.value, entry: entry.value.trim(), language: langSel.value, codeLanguage: langSel.value });
      draft.editor = { ...draft.editor, engine: f.engine,
        run: { args: args.value, timeoutSec: Number(timeout.value) },
        emulator: { profile: profile.value, columns: Number(cols.value), rows: Number(rows.value), env: textToEnv(env.value) },
        debug: { maxTrace: Number(maxTrace.value), stopOnEntry: stopOnEntry.checked } };
      const r = normalizeManifest(draft);
      const bad = r.problems.filter((p) => p.severity === "error");
      if (bad.length) { errors.hidden = false; errors.replaceChildren(...bad.map((p) => h("div", { text: p.message }))); return; }
      const createEntry = files.includes(r.manifest.entry) ? null : { path: r.manifest.entry, engine: r.engine, language: r.manifest.language };
      api.close({ manifest: r.manifest, createEntry, translate: !trRow.hidden && doTranslate.checked, engineChanged: r.engine !== startEngine, languageChanged: r.manifest.language !== startLanguage });
    };
    const field = (label, control, hint) => h("div", { class: "field-row" }, h("label", { text: label }), control, hint ? h("span", { class: "hint", text: hint }) : null);
    return {
      body: [errors,
        h("fieldset", {}, h("legend", { text: "Projet" }), h("div", { class: "grid2" }, field("Nom", name), field("Version", version)), h("div", { class: "grid2" }, field("Auteur", author), field("Description", description))),
        h("fieldset", {}, h("legend", { text: "Langage" }), cards,
          h("div", { class: "grid2" }, field("Langue de syntaxe", langSel, "Les mots-clés du code s'écrivent dans cette langue (une langue par fichier)."), field("Fichier d'entrée", entry, "Chemin relatif dans le projet."), entryList), trRow, notes),
        h("fieldset", {}, h("legend", { text: "Exécution" }), h("div", { class: "grid2" }, field("Arguments par défaut", args, "Appliqués aux applications BERKIOS CODE (BERKIOS Core : pas d'arguments)."), field("Délai maximal (s)", timeout))),
        h("fieldset", {}, h("legend", { text: "Émulation" }), h("div", { class: "grid3" }, field("Profil", profile), field("Colonnes", cols), field("Lignes", rows)), field("Variables d'environnement", env, "Une par ligne, CLE=valeur. Visibles par systeme-variable-lire dans l'émulateur.")),
        h("fieldset", {}, h("legend", { text: "Débogage" }), h("div", { class: "grid2" }, field("Étapes de trace (maximum)", maxTrace, "Le débogueur enregistre l'exécution ; au-delà, elle est interrompue."), h("label", { class: "field-row", for: "soe" }, h("span", { text: "Pause à la première instruction" }), stopOnEntry)))],
      actions: [button("Annuler", { onClick: () => api.close(null) }), button("Enregistrer", { class: "primary", onClick: submit })],
    };
  } });
}
