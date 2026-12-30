// BERKIOS Editor — éditeur des applications en ligne de commande (BERKIOS CODE .bk et BERKIOS Core .bks).
// Exécuter (processus réel via le Bridge), émuler (environnement virtuel isolé), déboguer (trace rejouable), bibliothèques.
import { h, clear } from "./ui/dom.js";
import { CodeEditor } from "./ui/code-editor.js";
import { Terminal } from "./ui/terminal.js";
import { Explorer } from "./ui/explorer.js";
import { ProblemsPanel, DebugPanel } from "./ui/panels.js";
import { toast, confirmDialog, promptDialog, messageDialog, button } from "./ui/dialogs.js";
import { openSettingsDialog } from "./ui/settings-dialog.js";
import { openNewProjectDialog } from "./ui/new-project-dialog.js";
import { openLibrariesDialog } from "./ui/libraries-dialog.js";
import { BridgeClient, discoverBridge } from "./services/bridge-client.js";
import { BridgeStore, MemoryStore } from "./services/stores.js";
import { SandboxRunner, RealRunner } from "./services/runners.js";
import { MANIFEST_FILE, ENGINES, EMULATOR_PROFILES, defaultManifest, engineOfPath, isSafeRelativePath, parseManifestText, slugify, stringifyManifest, normalizeManifest } from "./core/project.js";
import { createProjectFiles, starterSource } from "./core/templates.js";
import { analyzeProject } from "./core/analysis.js";
import { completeCommandLine, splitCommandLine } from "./core/cmdline.js";
import { DebugController } from "./core/debugger.js";
import { shiftBreakpoints, breakpointsToObject, breakpointsFromObject, breakpointList } from "./core/breakpoints.js";
import { translate } from "./core/compiler.js";

const RECENT_KEY = "berkios.editor.recent";
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } };
const isSource = (p) => /\.bks?$/.test(p);
const fmtMs = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

class EditorApp {
  constructor(host) {
    this.host = host;
    this.client = new BridgeClient(discoverBridge());
    this.bridge = { reachable: false, editor: false };
    this.sandbox = new SandboxRunner();
    this.real = null;
    this.reset();
    this.analysisTimer = 0;
    this.#buildShell();
    window.addEventListener("keydown", (e) => this.#globalKey(e));
    window.addEventListener("beforeunload", (e) => { if (this.#dirtyPaths().size) { e.preventDefault(); e.returnValue = ""; } });
    window.berkiosDesktop?.onEditorQueryDirty?.(() => this.#dirtyPaths().size > 0);
  }

  reset() {
    this.s = { store: null, manifest: null, engine: "code", language: "fr", files: new Map(), tabs: [], active: null, entries: [], analysis: { diagnostics: [], byFile: {}, cli: null }, runDiag: [], breakpoints: new Map(), running: null, debug: null, cursor: { line: 1, col: 1 } };
  }
  get project() { return this.s.store !== null; }
  get canRunReal() { return Boolean(this.s.store?.canRunReal && this.bridge.editor && this.client.hasToken); }

  async start() {
    this.bridge = await this.client.health();
    this.bridge.editor = this.bridge.editor && this.client.hasToken;
    this.#renderStatus();
    this.#showWelcome();
  }

  // ───────────────────────────── interface ─────────────────────────────
  #buildShell() {
    this.editor = new CodeEditor({
      onChange: (v) => this.#onEdit(v), onCursor: (c) => { this.s.cursor = c; this.#renderStatus(); },
      onToggleBreakpoint: (line) => this.toggleBreakpoint(this.s.active, line), onSave: (all) => (all ? this.saveAll() : this.saveFile(this.s.active)), onShortcut: (e) => this.#globalKey(e, true),
    });
    this.terminal = new Terminal({ onSubmit: () => this.run(this.lastMode ?? "run"), onComplete: (v) => completeCommandLine(this.s.analysis.cli, v) });
    this.problems = new ProblemsPanel({ onReveal: (f, l, c) => this.reveal(f, l, c) });
    this.debugPanel = new DebugPanel({ onAction: (a) => this.debugAction(a), onReveal: (f, l, c) => this.reveal(f, l, c), onToggleBreakpoint: (f, l) => this.toggleBreakpoint(f, l) });
    this.explorer = new Explorer({ onOpen: (p) => this.openFile(p), onCreate: (k, d) => this.createEntry(k, d), onRename: (p, t) => this.renameEntry(p, t), onDelete: (p, t) => this.deleteEntry(p, t), onRefresh: () => this.refreshTree() });

    const btn = (id, label, title, onClick, cls = "") => h("button", { class: `btn ${cls}`, id, title, "aria-label": title, onClick }, label);
    this.btn = {
      run: btn("b-run", "▶ Exécuter", "Exécuter (F5) : lance l'application réelle via le Bridge", () => this.run("run"), "run"),
      emulate: btn("b-emu", "🖥 Émuler", "Émuler (F7) : exécute dans un terminal virtuel isolé", () => this.run("emulate")),
      debug: btn("b-dbg", "🐞 Déboguer", "Déboguer (F6) : pas à pas, points d'arrêt, variables", () => this.run("debug")),
      stop: btn("b-stop", "■ Arrêter", "Arrêter (Maj+F5)", () => this.stop(), "danger"),
      save: btn("b-save", "💾 Enregistrer", "Enregistrer (Ctrl+S)", () => this.saveFile(this.s.active)),
      libs: btn("b-libs", "📦 Bibliothèques", "Installer et gérer des bibliothèques", () => this.openLibraries()),
      settings: btn("b-set", "⚙ Paramètres", "Langage, langue de syntaxe, exécution, émulation, débogage", () => this.openSettings()),
      newp: btn("b-new", "＋ Nouveau", "Nouveau projet", () => this.newProject()),
      open: btn("b-open", "📂 Ouvrir", "Ouvrir un dossier de projet", () => this.openFolder()),
      close: btn("b-close", "✕ Fermer", "Fermer le projet", () => this.closeProject()),
    };
    this.projectLabel = h("span", { class: "badge", text: "aucun projet" });
    this.engineBadge = h("span", { class: "badge", hidden: true });
    this.top = h("header", { class: "top" }, h("span", { class: "brand", text: "BERKIOS Editor" }), this.projectLabel, this.engineBadge, h("span", { class: "sep" }),
      this.btn.newp, this.btn.open, this.btn.save, h("span", { class: "sep" }), this.btn.run, this.btn.emulate, this.btn.debug, this.btn.stop, h("span", { class: "spacer" }), this.btn.libs, this.btn.settings, this.btn.close);

    this.tabsEl = h("div", { class: "tabs", role: "tablist" });
    this.emptyEditor = h("div", { class: "empty-state" }, h("div", {}, h("p", { text: "Ouvrez un fichier dans l'explorateur." })));
    this.editorHost = h("div", { class: "editor-host" }, this.emptyEditor, this.editor.el);
    this.editor.el.hidden = true;

    this.panes = { terminal: this.terminal.el, problems: this.problems.el, debug: this.debugPanel.el };
    this.ptabs = h("div", { class: "ptabs", role: "tablist" });
    this.paneHost = h("div", { class: "pane", style: { overflow: "hidden" } });
    this.bottom = h("section", { class: "bottom" }, h("div", { class: "splitter", role: "separator", "aria-orientation": "horizontal", onMousedown: (e) => this.#dragSplitter(e) }), this.ptabs, this.paneHost);
    this.main = h("main", { class: "main" }, h("div", { style: { display: "contents" } }, this.tabsEl), this.editorHost, this.bottom);

    this.statusEl = h("footer", { class: "status" });
    this.shell = [this.top, this.explorer.el, this.main, this.statusEl];
    this.welcomeEl = h("div", { class: "welcome", hidden: true });
    this.host.append(...this.shell, this.welcomeEl);
    this.bottomTab = "terminal";
    this.#renderPanes(); this.#renderToolbar(); this.#renderStatus();
  }

  #dragSplitter(e) {
    e.preventDefault();
    const startY = e.clientY, startH = this.bottom.offsetHeight;
    const move = (ev) => { this.bottom.style.height = `${Math.min(Math.max(startH + (startY - ev.clientY), 120), window.innerHeight - 200)}px`; };
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
  }

  #renderPanes() {
    const errCount = this.#allDiagnostics().length;
    const tabs = [["terminal", "Terminal"], ["problems", `Problèmes${errCount ? "" : ""}`], ["debug", "Débogage"]];
    this.ptabs.replaceChildren(...tabs.map(([id, label]) => h("button", { class: "ptab" + (this.bottomTab === id ? " active" : ""), role: "tab", "aria-selected": String(this.bottomTab === id), dataset: { pane: id }, onClick: () => this.showPane(id) }, label, id === "problems" && errCount ? h("span", { class: "count", text: String(errCount) }) : null)));
    clear(this.paneHost); this.paneHost.append(this.panes[this.bottomTab]);
    this.panes[this.bottomTab].style.height = "100%";
  }
  showPane(id) { this.bottomTab = id; this.#renderPanes(); }

  #renderToolbar() {
    const p = this.project, busy = this.s.running !== null, debugging = this.s.debug !== null;
    for (const k of ["run", "emulate", "debug"]) this.btn[k].disabled = !p || (busy && !debugging) || (debugging && k !== "debug");
    this.btn.debug.disabled = !p || (busy && !debugging);
    this.btn.stop.hidden = !busy && !debugging;
    this.btn.save.disabled = !p || !this.#dirtyPaths().size;
    for (const k of ["libs", "settings", "close"]) this.btn[k].disabled = !p;
    this.btn.run.title = this.canRunReal ? "Exécuter (F5) : lance l'application réelle via le Bridge" : "Exécuter (F5) : sans Bridge, l'exécution a lieu dans le navigateur (identique à l'émulation)";
    this.projectLabel.textContent = p ? this.s.manifest.name : "aucun projet";
    this.engineBadge.hidden = !p;
    if (p) { this.engineBadge.textContent = `${ENGINES[this.s.engine].label} · ${this.s.language}`; this.engineBadge.className = `badge ${this.s.engine}`; }
    document.title = p ? `${this.s.manifest.name} — BERKIOS Editor` : "BERKIOS Editor";
    window.berkiosDesktop?.setTitle?.(p ? this.s.manifest.name : "");
  }

  #renderStatus() {
    const { cursor } = this.s;
    const where = !this.project ? "" : this.s.store.kind === "bridge" ? `📁 ${this.s.store.root}` : "🌐 projet du navigateur";
    const bridge = this.bridge.editor ? "Bridge connecté" : this.bridge.reachable ? "Bridge trop ancien (sans éditeur)" : "Bridge absent · mode navigateur";
    this.statusEl.replaceChildren(...[h("span", { class: "grow", text: where }), this.project && this.s.active ? h("span", { text: `Ln ${cursor.line}, Col ${cursor.col}` }) : null, h("span", { text: this.s.running ? `● ${{ run: "exécution", emulate: "émulation", debug: "débogage" }[this.s.running]}` : "prêt" }), h("span", { text: bridge })].filter(Boolean));
  }

  #renderTabs() {
    this.tabsEl.replaceChildren(...this.s.tabs.map((p) => {
      const f = this.s.files.get(p), dirty = f && f.text !== f.saved;
      return h("div", { class: "tab" + (p === this.s.active ? " active" : ""), role: "tab", "aria-selected": String(p === this.s.active), title: p, onClick: () => this.openFile(p) },
        h("span", { text: p.split("/").pop() }), dirty ? h("span", { class: "dirty", text: "●", title: "Non enregistré" }) : null,
        h("span", { class: "x", role: "button", "aria-label": `Fermer ${p}`, text: "✕", onClick: (e) => { e.stopPropagation(); this.closeTab(p); } }));
    }));
    const has = this.s.active !== null;
    this.editor.el.hidden = !has; this.emptyEditor.hidden = has;
    this.explorer.update({ entries: this.s.entries, active: this.s.active, dirty: this.#dirtyPaths(), entry: this.s.manifest?.entry ?? null });
    this.#renderToolbar();
  }

  // ───────────────────────────── accueil ─────────────────────────────
  #showWelcome() {
    const hasProject = this.project;
    this.welcomeEl.hidden = hasProject;
    for (const el of [this.explorer.el, this.main]) el.hidden = !hasProject;
    if (hasProject) return;
    const recents = lsGet(RECENT_KEY, []).filter((r) => (r.kind === "memory" ? MemoryStore.list().includes(r.id) : this.bridge.editor));
    const memory = MemoryStore.list();
    this.welcomeEl.replaceChildren(h("div", { class: "welcome-card" },
      h("div", {}, h("h1", { text: "BERKIOS Editor" }), h("p", { class: "hint", text: "Créez des applications en ligne de commande avec BERKIOS CODE (langage déclaratif) ou BERKIOS Core (langage généraliste). Exécutez, émulez et déboguez au même endroit." })),
      h("div", { class: "actions" }, button("＋ Nouveau projet", { class: "primary", "data-autofocus": "1", onClick: () => this.newProject() }), this.bridge.editor ? button("📂 Ouvrir un dossier…", { onClick: () => this.openFolder() }) : null),
      !this.bridge.editor ? h("div", { class: "warn-box", text: this.bridge.reachable ? "Le Bridge détecté ne connaît pas BERKIOS Editor : mettez-le à jour pour ouvrir de vrais dossiers." : "Bridge non détecté : les projets sont conservés dans ce navigateur, sans exécution réelle ni installation de bibliothèques. Lancez le Bridge (start.bat) ou l'application de bureau pour tout activer." }) : null,
      recents.length ? h("div", { class: "recent" }, h("strong", { text: "Projets récents" }), ...recents.map((r) => h("div", { class: "list-row", role: "button", tabindex: 0, onClick: () => this.openRecent(r) }, h("span", { text: r.name }), h("span", { class: "loc", text: r.kind === "memory" ? "navigateur" : r.root })))) : null,
      !recents.length && memory.length ? h("div", { class: "recent" }, h("strong", { text: "Projets du navigateur" }), ...memory.map((id) => h("div", { class: "list-row", role: "button", tabindex: 0, onClick: () => this.openRecent({ kind: "memory", id }) }, h("span", { text: id })))) : null));
  }
  #remember(store, name) {
    const entry = store.kind === "memory" ? { kind: "memory", id: store.id, name } : { kind: "bridge", root: store.root, name };
    const key = (r) => `${r.kind}:${r.id ?? r.root}`;
    lsSet(RECENT_KEY, [entry, ...lsGet(RECENT_KEY, []).filter((r) => key(r) !== key(entry))].slice(0, 8));
  }

  // ───────────────────────────── projets ─────────────────────────────
  async newProject() {
    if (!(await this.#confirmDiscard())) return;
    const useBridge = this.bridge.editor;
    const res = await openNewProjectDialog({ pickFolder: useBridge ? async () => { try { return (await this.client.call("/api/editor/project/pick", {})).path; } catch (e) { toast(e.message, "error"); return null; } } : null, defaultParent: lsGet("berkios.editor.lastParent", "") });
    if (!res) return;
    const { files } = createProjectFiles({ name: res.name, engine: res.engine, language: res.language });
    try {
      let store;
      if (useBridge) {
        // `parent` est un dossier déjà choisi dans le sélecteur natif ; le Bridge crée le sous-dossier et l'ouvre.
        const r = await this.client.call("/api/editor/project/create", { parent: res.parent, name: slugify(res.name), files });
        lsSet("berkios.editor.lastParent", res.parent);
        store = new BridgeStore(this.client, r.root);
      } else {
        const base = slugify(res.name); let id = base, n = 2;
        while (MemoryStore.list().includes(id)) id = `${base}-${n++}`;
        store = new MemoryStore(id, files).save();
      }
      await this.loadProject(store);
    } catch (e) { toast(`Création impossible : ${e.message}`, "error"); }
  }
  async openFolder() {
    if (!this.bridge.editor) { toast("Ouvrir un dossier nécessite le Bridge.", "warning"); return; }
    if (!(await this.#confirmDiscard())) return;
    try {
      const r = await this.client.call("/api/editor/project/pick", {});
      if (r.path) await this.loadProject(new BridgeStore(this.client, r.path));
    } catch (e) { toast(e.message, "error"); }
  }
  async openRecent(r) {
    if (!(await this.#confirmDiscard())) return;
    try {
      if (r.kind === "memory") { const s = MemoryStore.load(r.id); if (!s) throw new Error("Projet introuvable dans ce navigateur."); await this.loadProject(s); }
      else { const o = await this.client.call("/api/editor/project/open", { root: r.root }); await this.loadProject(new BridgeStore(this.client, o.path)); }
    } catch (e) { toast(`Ouverture impossible : ${e.message}`, "error"); lsSet(RECENT_KEY, lsGet(RECENT_KEY, []).filter((x) => (x.root ?? x.id) !== (r.root ?? r.id))); this.#showWelcome(); }
  }

  async loadProject(store) {
    await this.#teardown();
    const tree = await store.tree();
    let manifestText = null;
    try { manifestText = (await store.read(MANIFEST_FILE)).content; } catch { /* absent */ }
    let parsed;
    if (manifestText === null) {
      const src = tree.entries.filter((e) => e.type === "file" && isSource(e.path)).map((e) => e.path);
      const guess = src.find((p) => /(^|\/)main\.bks?$/.test(p)) ?? src[0];
      if (!(await confirmDialog({ title: "Dossier sans manifeste", message: `« ${store.name} » ne contient pas ${MANIFEST_FILE}. Créer un projet BERKIOS CODE / Core ici${guess ? ` (entrée : ${guess})` : ""} ?`, confirmLabel: "Créer le manifeste" }))) { await store.close(); this.#showWelcome(); return; }
      const m = defaultManifest({ name: store.name, engine: guess ? engineOfPath(guess) ?? "code" : "code" });
      if (guess) m.entry = guess;
      parsed = normalizeManifest(m);
      await store.write(MANIFEST_FILE, stringifyManifest(parsed.manifest));
    } else parsed = parseManifestText(manifestText);
    for (const p of parsed.problems) toast(p.message, p.severity === "error" ? "error" : "warning", 8000);
    Object.assign(this.s, { store, manifest: parsed.manifest, engine: parsed.engine, language: parsed.manifest.language, entries: tree.entries, breakpoints: breakpointsFromObject(lsGet(`berkios.editor.bp.${store.root}`, {})) });
    this.real = store.canRunReal && this.bridge.editor ? new RealRunner(this.client, store.root) : null;
    await Promise.all(tree.entries.filter((e) => e.type === "file" && isSource(e.path)).map((e) => this.#load(e.path).catch((err) => toast(`${e.path} : ${err.message}`, "warning"))));
    this.explorer.setProjectName(parsed.manifest.name);
    this.#remember(store, parsed.manifest.name);
    this.#showWelcome();
    this.#applyProjectUi();
    if (tree.truncated) toast("Projet très volumineux : l'arborescence est tronquée.", "warning");
    if (this.s.files.has(parsed.manifest.entry)) await this.openFile(parsed.manifest.entry);
    this.#analyzeNow();
    this.terminal.clear();
    this.terminal.info(`Projet « ${parsed.manifest.name} » — ${ENGINES[this.s.engine].label}, syntaxe ${this.s.language}. ▶ Exécuter (F5), 🖥 Émuler (F7), 🐞 Déboguer (F6).`);
  }
  #applyProjectUi() {
    const code = this.s.engine === "code";
    this.terminal.setInputEnabled(code, code ? "arguments, ex. : saluer Alice --fort" : "BERKIOS Core : pas d'arguments");
    this.terminal.setInput(code ? this.s.manifest.editor.run.args : "");
    this.terminal.setPrompt(`${slugify(this.s.manifest.name)} $`);
    this.#renderTabs(); this.#renderStatus(); this.#renderPanes();
  }
  async #teardown() {
    this.stop(true);
    if (this.s.store) await this.s.store.close();
    this.editor.clearDocument();
    this.reset();
    this.#renderTabs();
  }
  async closeProject() {
    if (!(await this.#confirmDiscard())) return;
    await this.#teardown();
    this.#showWelcome(); this.#renderToolbar(); this.#renderStatus();
  }
  #dirtyPaths() { const d = new Set(); for (const [p, f] of this.s.files) if (f.text !== f.saved) d.add(p); return d; }
  async #confirmDiscard() {
    if (!this.#dirtyPaths().size) return true;
    return confirmDialog({ title: "Modifications non enregistrées", message: `${this.#dirtyPaths().size} fichier(s) modifié(s) ne sont pas enregistrés. Continuer sans enregistrer ?`, confirmLabel: "Continuer sans enregistrer", danger: true });
  }
  async refreshTree() { try { this.s.entries = (await this.s.store.tree()).entries; this.explorer.update({ entries: this.s.entries }); } catch (e) { toast(e.message, "error"); } }

  // ───────────────────────────── fichiers ─────────────────────────────
  async #load(path) {
    const r = await this.s.store.read(path);
    this.s.files.set(path, { text: r.content, saved: r.content, version: r.version });
  }
  async openFile(path) {
    if (this.s.debug && this.s.active !== path) { /* la navigation reste possible pendant le débogage */ }
    try { if (!this.s.files.has(path)) await this.#load(path); }
    catch (e) { toast(`${path} : ${e.message}`, "error"); return; }
    if (!this.s.tabs.includes(path)) this.s.tabs.push(path);
    this.s.active = path;
    const engine = engineOfPath(path) ?? "plain";
    this.editor.setDocument({ path, value: this.s.files.get(path).text, engine, language: this.s.language });
    this.editor.setReadOnly(this.s.debug !== null);
    this.#renderTabs(); this.#renderMarkers();
    this.editor.focus();
  }
  closeTab(path) {
    const f = this.s.files.get(path);
    const doClose = () => {
      const i = this.s.tabs.indexOf(path);
      this.s.tabs.splice(i, 1);
      if (!isSource(path)) this.s.files.delete(path);
      else if (f) f.text = f.saved;
      if (this.s.active === path) { const next = this.s.tabs[Math.min(i, this.s.tabs.length - 1)] ?? null; this.s.active = null; if (next) this.openFile(next); else { this.editor.clearDocument(); this.#renderTabs(); } } else this.#renderTabs();
    };
    if (f && f.text !== f.saved) confirmDialog({ title: "Fermer sans enregistrer", message: `« ${path} » a des modifications non enregistrées.`, confirmLabel: "Fermer sans enregistrer", danger: true }).then((ok) => ok && doClose());
    else doClose();
  }
  #onEdit(value) {
    const path = this.s.active; if (!path) return;
    const f = this.s.files.get(path); if (!f) return;
    const oldLines = f.text.split("\n").length, newLines = value.split("\n").length;
    f.text = value;
    if (oldLines !== newLines) {
      const bp = this.s.breakpoints.get(path);
      if (bp?.size) { const L = this.s.cursor.line, delta = newLines - oldLines; this.#setBreakpoints(path, new Set([...shiftBreakpoints(bp, delta > 0 ? L - delta : L, delta)].filter((l) => l <= newLines))); }
    }
    this.#renderTabs();
    clearTimeout(this.analysisTimer);
    this.analysisTimer = setTimeout(() => this.#analyzeNow(), 350);
  }
  async saveFile(path, { force = false } = {}) {
    if (!path) return true;
    const f = this.s.files.get(path);
    if (!f || f.text === f.saved) return true;
    try {
      const r = await this.s.store.write(path, f.text, force ? undefined : f.version);
      f.saved = f.text; f.version = r.version;
      this.#renderTabs();
      return true;
    } catch (e) {
      if (e.code === "conflict" && !force) {
        const overwrite = await confirmDialog({ title: "Fichier modifié ailleurs", message: `« ${path} » a changé sur le disque depuis son ouverture. Écraser avec votre version ?`, confirmLabel: "Écraser", danger: true });
        return overwrite ? this.saveFile(path, { force: true }) : false;
      }
      toast(`Enregistrement impossible (${path}) : ${e.message}`, "error");
      return false;
    }
  }
  async saveAll({ quiet = false } = {}) { const dirty = [...this.#dirtyPaths()]; let ok = true; for (const p of dirty) ok = (await this.saveFile(p)) && ok; if (ok && dirty.length && !quiet) toast(dirty.length === 1 ? "Fichier enregistré." : `${dirty.length} fichiers enregistrés.`, "success", 1500); return ok; }

  async createEntry(kind, parentDir) {
    const name = await promptDialog({ title: kind === "dir" ? "Nouveau dossier" : "Nouveau fichier", label: "Chemin relatif", value: parentDir ? `${parentDir}/` : (kind === "dir" ? "" : `src/`), hint: kind === "file" ? "Extensions : .bk (BERKIOS CODE), .bks (BERKIOS Core), ou tout fichier texte." : undefined,
      validate: (v) => (!isSafeRelativePath(v.trim().replace(/\/$/, "")) ? "Chemin invalide (relatif, sans « .. »)." : this.s.entries.some((e) => e.path === v.trim()) ? "Ce nom existe déjà." : "") });
    if (!name) return;
    const path = name.trim().replace(/\/$/, "");
    try {
      await this.s.store.create(path, { kind, content: kind === "file" && isSource(path) ? "" : "" });
      await this.refreshTree();
      if (kind === "file") { await this.#load(path); await this.openFile(path); this.#analyzeNow(); }
    } catch (e) { toast(e.message, "error"); }
  }
  async renameEntry(path, type) {
    const to = await promptDialog({ title: "Renommer", label: "Nouveau chemin", value: path, confirmLabel: "Renommer", validate: (v) => (!isSafeRelativePath(v.trim()) ? "Chemin invalide." : v.trim() !== path && this.s.entries.some((e) => e.path === v.trim()) ? "Ce nom existe déjà." : "") });
    if (!to || to.trim() === path) return;
    const dest = to.trim();
    if (this.#dirtyPaths().has(path) && !(await this.saveFile(path))) return;
    try {
      await this.s.store.rename(path, dest);
      const mapPath = (p) => (p === path ? dest : p.startsWith(path + "/") ? dest + p.slice(path.length) : p);
      this.s.files = new Map([...this.s.files].map(([p, f]) => [mapPath(p), f]));
      this.s.tabs = this.s.tabs.map(mapPath); if (this.s.active) this.s.active = mapPath(this.s.active);
      this.s.breakpoints = new Map([...this.s.breakpoints].map(([p, b]) => [mapPath(p), b])); this.#persistBreakpoints();
      if (mapPath(this.s.manifest.entry) !== this.s.manifest.entry) await this.#writeManifest({ ...this.s.manifest, entry: mapPath(this.s.manifest.entry) });
      await this.refreshTree();
      if (type === "file" && !isSource(dest) === false) await this.#load(dest).catch(() => {});
      if (this.s.active) await this.openFile(this.s.active); else this.#renderTabs();
      this.#analyzeNow();
    } catch (e) { toast(e.message, "error"); }
  }
  async deleteEntry(path, type) {
    const isEntry = path === this.s.manifest.entry;
    if (!(await confirmDialog({ title: "Supprimer", message: `Supprimer ${type === "dir" ? "le dossier" : "le fichier"} « ${path} » définitivement ?${isEntry ? " C'est le fichier d'entrée du projet." : ""}`, confirmLabel: "Supprimer", danger: true }))) return;
    try {
      await this.s.store.remove(path);
      const gone = (p) => p === path || p.startsWith(path + "/");
      for (const p of [...this.s.files.keys()]) if (gone(p)) this.s.files.delete(p);
      this.s.tabs = this.s.tabs.filter((p) => !gone(p));
      for (const p of [...this.s.breakpoints.keys()]) if (gone(p)) this.s.breakpoints.delete(p);
      this.#persistBreakpoints();
      if (this.s.active && gone(this.s.active)) { this.s.active = null; if (this.s.tabs.length) await this.openFile(this.s.tabs.at(-1)); else this.editor.clearDocument(); }
      await this.refreshTree(); this.#renderTabs(); this.#analyzeNow();
    } catch (e) { toast(e.message, "error"); }
  }

  // ───────────────────────────── analyse ─────────────────────────────
  #sources() { return Object.fromEntries([...this.s.files].filter(([p]) => isSource(p)).map(([p, f]) => [p, f.text])); }
  #allDiagnostics() { return [...this.s.analysis.diagnostics, ...this.s.runDiag]; }
  #analyzeNow() {
    clearTimeout(this.analysisTimer);
    if (!this.project) return;
    try { this.s.analysis = analyzeProject({ files: this.#sources(), entry: this.s.manifest.entry, language: this.s.language }); }
    catch (e) { this.s.analysis = { diagnostics: [{ file: this.s.manifest.entry, severity: "error", line: 0, col: 0, code: "E_ANALYSIS", message: `Analyse impossible : ${e.message}` }], byFile: {}, cli: null }; }
    this.problems.update(this.#allDiagnostics());
    this.#renderPanes(); this.#renderMarkers();
  }
  #renderMarkers() {
    const path = this.s.active; if (!path) return;
    const errors = this.#allDiagnostics().filter((d) => d.file === path && d.line > 0);
    const d = this.s.debug?.state;
    this.editor.setMarkers({ errors, breakpoints: this.s.breakpoints.get(path) ?? new Set(), current: d && d.status === "paused" && d.file === path ? d.line : null });
  }
  reveal(file, line, col = 1) {
    const go = () => { this.editor.reveal(line, col); };
    if (this.s.active !== file) this.openFile(file).then(go); else go();
  }

  // ───────────────────────────── points d'arrêt ─────────────────────────────
  toggleBreakpoint(file, line) {
    if (!file) return;
    const set = new Set(this.s.breakpoints.get(file) ?? []);
    set.has(line) ? set.delete(line) : set.add(line);
    this.#setBreakpoints(file, set);
    if (this.s.debug) this.s.debug.controller.setBreakpoints(breakpointsToObject(this.s.breakpoints));
  }
  #setBreakpoints(file, set) { set.size ? this.s.breakpoints.set(file, set) : this.s.breakpoints.delete(file); this.#persistBreakpoints(); this.#renderMarkers(); this.debugPanel.update(this.s.debug?.state ?? null, breakpointList(this.s.breakpoints)); }
  #persistBreakpoints() { if (this.s.store) lsSet(`berkios.editor.bp.${this.s.store.root}`, breakpointsToObject(this.s.breakpoints)); }

  // ───────────────────────────── exécution ─────────────────────────────
  async run(mode) {
    if (!this.project) return;
    if (this.s.running && !(mode === "debug" && this.s.debug)) { toast("Une exécution est déjà en cours : arrêtez-la d'abord.", "warning"); return; }
    if (this.s.debug) this.#endDebug(false);
    if (!(await this.saveAll({ quiet: true }))) { toast("Exécution annulée : enregistrez les fichiers d'abord.", "warning"); return; }
    this.lastMode = mode === "debug" ? this.lastMode : mode;
    this.#analyzeNow();
    this.s.runDiag = [];
    let argv = [];
    if (this.s.engine === "code") {
      try { argv = splitCommandLine(this.terminal.getInput()); } catch (e) { toast(e.message, "error"); return; }
    }
    this.terminal.clear();
    this.showPane(mode === "debug" ? "debug" : "terminal");
    const { manifest } = this.s;
    const request = { engine: this.s.engine, files: this.#sources(), entry: manifest.entry, language: this.s.language, argv, emulator: { profile: manifest.editor.emulator.profile, env: manifest.editor.emulator.env, columns: manifest.editor.emulator.columns } };
    const cmdline = `${slugify(manifest.name)}${argv.length ? " " + argv.join(" ") : ""}`;
    this.s.running = mode; this.#renderToolbar(); this.#renderStatus();
    try {
      if (mode === "run" && this.real) await this.#runReal(argv, cmdline);
      else if (mode === "debug") await this.#runDebug(request, cmdline);
      else await this.#runSandbox(request, cmdline, mode === "run");
    } catch (e) {
      this.terminal.info(`Erreur : ${e.message}`, "err");
      toast(e.message, "error");
    } finally {
      if (!this.s.debug) this.s.running = null;
      this.#renderToolbar(); this.#renderStatus();
    }
  }

  async #runReal(argv, cmdline) {
    this.terminal.info(`$ ${cmdline}   [exécution réelle]`, "cmd");
    const res = await this.real.run({ args: argv, timeoutSec: this.s.manifest.editor.run.timeoutSec }, { onOut: (t) => this.terminal.write("out", t), onErr: (t) => this.terminal.write("err", t) });
    const text = { exited: `Terminé (code ${res.exitCode})`, killed: "Arrêté", timeout: "Délai dépassé", lost: "Session perdue" }[res.status] ?? res.status;
    this.terminal.setStatus(`${text} · ${fmtMs(res.durationMs)}`, res.status === "exited" && res.exitCode === 0 ? "ok" : "bad");
  }

  async #runSandbox(request, cmdline, fallback) {
    const emu = this.s.manifest.editor.emulator, prof = EMULATOR_PROFILES[emu.profile];
    this.terminal.info(fallback ? `$ ${cmdline}   [navigateur : Bridge absent, exécution émulée · ${prof.label}]` : `$ ${cmdline}   [émulation · ${prof.label} · ${emu.columns}×${emu.rows}]`, "cmd");
    const res = await this.sandbox.run(request, { timeoutSec: this.s.manifest.editor.run.timeoutSec, onOut: (t) => this.terminal.write("out", t + "\n"), onErr: (t) => this.terminal.write("err", t + "\n") });
    this.#finishSandbox(res);
  }
  #finishSandbox(res) {
    if (res.error && !res.cancelled) this.#reportError(res.error);
    const label = res.cancelled ? "Arrêté" : res.timedOut ? "Délai dépassé" : res.error ? "Échec" : `Terminé (code ${res.exitCode})`;
    this.terminal.setStatus(`${label} · ${fmtMs(res.durationMs ?? 0)} · ${res.steps ?? 0} instructions`, res.ok ? "ok" : "bad");
  }
  #reportError(err) {
    if (err.phase === "run" && err.line) this.terminal.write("err", ""); // le message est déjà écrit par l'exécuteur (fichier:ligne)
    if (err.phase === "compile") this.terminal.info(`${err.file}:${err.line} — ${err.message}`, "err");
    if (err.line) { this.s.runDiag = [{ file: err.file, severity: "error", line: err.line, col: err.col ?? 0, code: err.code, message: err.message }]; this.problems.update(this.#allDiagnostics()); this.#renderPanes(); this.#renderMarkers(); }
  }

  async #runDebug(request, cmdline) {
    this.terminal.info(`$ ${cmdline}   [débogage]`, "cmd");
    const { debug: dbg } = this.s.manifest.editor;
    const res = await this.sandbox.run({ ...request, debug: true, maxTrace: dbg.maxTrace }, { timeoutSec: this.s.manifest.editor.run.timeoutSec });
    if (!res.trace || !res.trace.entries.length) {
      this.#finishSandbox(res);
      if (!res.error) toast("Rien à déboguer : le programme n'exécute aucune instruction.", "info");
      this.s.running = null; this.showPane("terminal"); return;
    }
    const controller = new DebugController(res.trace, { breakpoints: breakpointsToObject(this.s.breakpoints), error: res.error, exitCode: res.exitCode });
    this.s.debug = { controller, result: res, state: null };
    this.editor.setReadOnly(true);
    if (res.trace.truncated) toast(res.error?.message ?? "Trace limitée.", "warning", 9000);
    this.#renderDebug(controller.start({ stopOnEntry: dbg.stopOnEntry }));
  }

  debugAction(action) {
    const d = this.s.debug;
    if (!d) return;
    if (action === "stop") return this.#endDebug(true);
    if (action === "restart") return void this.run("debug");
    const fn = { continue: "continue", into: "stepInto", over: "stepOver", out: "stepOut", back: "stepBack" }[action];
    if (fn) this.#renderDebug(d.controller[fn]());
  }
  #renderDebug(state) {
    const d = this.s.debug; d.state = state;
    this.debugPanel.update(state, breakpointList(this.s.breakpoints));
    this.terminal.setOutput(state.output);
    if (state.status === "paused") this.terminal.setStatus(`En pause · ${state.file}:${state.line}`, "");
    else if (state.status === "error") { this.terminal.setStatus(`Erreur : ${state.error?.message ?? ""}`, "bad"); this.#reportError({ ...state.error, phase: "debug-end" }); }
    else if (state.status === "truncated") this.terminal.setStatus("Trace limitée : exécution interrompue avant la fin du programme.", "bad");
    else this.terminal.setStatus(`Terminé (code ${state.exitCode})`, state.exitCode === 0 ? "ok" : "bad");
    if (state.file && state.status === "paused") { if (this.s.active !== state.file) this.openFile(state.file).then(() => { this.#renderMarkers(); this.editor.reveal(state.line); }); else { this.#renderMarkers(); this.editor.reveal(state.line); } }
    else this.#renderMarkers();
    this.#renderToolbar();
  }
  #endDebug(announce) {
    if (!this.s.debug) return;
    this.s.debug = null; this.s.running = null;
    this.editor.setReadOnly(false);
    this.debugPanel.update(null, breakpointList(this.s.breakpoints));
    this.#renderMarkers(); this.#renderToolbar(); this.#renderStatus();
    if (announce) this.terminal.setStatus("Débogage arrêté", "");
  }

  stop(silent = false) {
    if (this.s.debug) return this.#endDebug(!silent);
    if (this.s.running === "run" && this.real?.running) { void this.real.stop(); return; }
    if (this.sandbox.running) this.sandbox.cancel();
  }

  // ───────────────────────────── paramètres & bibliothèques ─────────────────────────────
  async #writeManifest(manifest) {
    const { manifest: clean } = normalizeManifest(manifest);
    await this.s.store.write(MANIFEST_FILE, stringifyManifest(clean));
    this.s.manifest = clean; this.s.engine = clean.editor.engine; this.s.language = clean.language;
  }
  async openSettings() {
    if (!this.project) return;
    if (this.s.debug) { toast("Arrêtez le débogage avant de modifier les paramètres.", "warning"); return; }
    const res = await openSettingsDialog({ manifest: this.s.manifest, files: [...this.s.files.keys()] });
    if (!res) return;
    try {
      let translated = 0;
      if (res.translate) {
        for (const [p, f] of this.s.files) {
          if (!p.endsWith(".bk")) continue;
          const t = translate(f.text, res.manifest.language);
          if (t.ok) { f.text = t.text; translated++; await this.saveFile(p, { force: true }); } else toast(`${p} : traduction impossible (${t.diagnostics?.[0]?.message ?? "erreur"}).`, "warning");
        }
      }
      await this.#writeManifest(res.manifest);
      if (res.createEntry) {
        await this.s.store.create(res.createEntry.path, { content: starterSource(res.createEntry.engine, res.createEntry.language, res.manifest.name) });
        await this.#load(res.createEntry.path);
      }
      await this.refreshTree();
      this.#applyProjectUi();
      if (this.s.active) await this.openFile(this.s.active);
      if (res.createEntry && this.s.active !== res.manifest.entry) await this.openFile(res.manifest.entry);
      this.#analyzeNow();
      toast(`Paramètres enregistrés${translated ? ` · ${translated} fichier(s) traduit(s)` : ""}.`, "success");
    } catch (e) { toast(`Enregistrement des paramètres impossible : ${e.message}`, "error"); }
  }
  async openLibraries() {
    if (!this.project) return;
    await openLibrariesDialog({
      client: this.bridge.reachable && this.client.hasToken ? this.client : null,
      getProjectLibraries: () => this.s.manifest.editor.libraries,
      onProjectChange: async (libs) => { try { await this.#writeManifest({ ...this.s.manifest, editor: { ...this.s.manifest.editor, libraries: libs } }); } catch (e) { toast(e.message, "error"); } },
    });
  }

  // ───────────────────────────── clavier ─────────────────────────────
  #globalKey(e, fromEditor = false) {
    if (!this.project || document.querySelector(".scrim") || (e.defaultPrevented && !fromEditor)) return; // un événement déjà traité par l'éditeur de code ne doit pas l'être deux fois
    const mod = e.ctrlKey || e.metaKey;
    const debugging = this.s.debug?.state?.status === "paused";
    const handled = (fn) => { e.preventDefault(); fn(); };
    if (mod && e.key.toLowerCase() === "s" && !fromEditor) return handled(() => (e.shiftKey ? this.saveAll() : this.saveFile(this.s.active)));
    if (e.key === "F5") return handled(() => (e.shiftKey ? this.stop() : this.s.debug && debugging ? this.debugAction("continue") : this.run("run")));
    if (e.key === "F6") return handled(() => this.run("debug"));
    if (e.key === "F7") return handled(() => this.run("emulate"));
    if (e.key === "F8" && debugging) return handled(() => this.debugAction("continue"));
    if (e.key === "F10" && debugging) return handled(() => this.debugAction("over"));
    if (e.key === "F11" && debugging) return handled(() => this.debugAction(e.shiftKey ? "out" : "into"));
  }
}

const host = document.getElementById("app");
if (host) {
  const app = new EditorApp(host);
  window.berkiosEditor = app; // pratique pour les tests et le diagnostic
  app.start();
}
export { EditorApp };
