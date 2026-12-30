// Moteur BRP (étape 2) : exécute BERKIOS CODE avec l'interpréteur UNIQUE du Studio et traduit ses effets en messages BRP.
// Remplace, côté logique, les portages Dart/JS : le client Flutter ne contient aucune sémantique de script.
//
// L'interpréteur (studio/src/model/component-script.ts) est un module pur : il ne connaît qu'un « hôte » (ScriptHost).
// Ici l'hôte agit sur l'arbre de composants du moteur ; chaque modification devient une opération `patch`, chaque effet
// impératif (toast, navigation, animation…) une commande `cmd`, chaque capacité plateforme (presse-papiers, dialogues,
// enregistrement de fichier) un `service` dont le client renvoie le `result`.
//
// Dépendance : Node.js ≥ 22.18 (import direct de fichiers .ts, sans compilation) et le dossier studio/ du projet.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import {
  getScriptTimers, normalizeScriptKey, runComponentScriptKey, runComponentScriptKeyUp, runComponentScriptSource,
  runInterfaceScript, runScriptStatements,
} from "../studio/src/model/component-script.ts";
import { isVideoRef, newVideoState, readVideoProp, reduceVideo, videoPropOf } from "../studio/src/model/video.ts";
import { PROTOCOL_VERSION, TreeStore, buildInit } from "./berkios-protocol.mjs";

const INPUT_TYPES = new Set(["input", "select", "dropdown", "checkbox", "switch", "radio", "slider", "textarea"]);
const GEOMETRY = { x: "x", y: "y", width: "width", largeur: "width", height: "height", hauteur: "height" };
const SCRIPT_EVENTS = new Set(["click", "change", "submit", "focus", "blur", "load", "close"]);
const isVar = (ref) => String(ref).trim().startsWith("$");
const lc = (s) => String(s ?? "").trim().toLocaleLowerCase("fr");

export class BrpEngine {
  /**
   * @param {object} project  projet .berkios.json
   * @param {(msg: object) => void} sink  reçoit chaque message moteur → client
   * @param {object} [opts]   storePath (fichier JSON de « stocker »), log, timers {setInterval, clearInterval},
   *                          serviceTimeoutMs, fetch, maxResponseBytes
   */
  constructor(project, sink, opts = {}) {
    this.project = project;
    this.sink = sink;
    this.opts = opts;
    this.tree = new TreeStore();
    this.seq = 0;
    this.vars = new Map();      // variables « $nom »
    this.values = new Map();    // valeur saisie des champs : id → texte
    this.stack = [];            // interfaces ouvertes (page + modales)
    this.ops = [];              // opérations de patch en attente d'émission
    this.timers = [];
    this.tasks = new Set();     // promesses en cours (commandes asynchrones)
    this.services = new Map();  // id de service → { resolve, reject, timer }
    this.serviceCount = 0;
    this.canvasBuffers = new Map();
    this.video = newVideoState();   // lecteur vidéo piloté par « video … » : état suivi ici, média joué par le client
    this.videoTarget = null;        // { iface, id } du composant « video » piloté (null : premier de l'interface, ou lecteur sans image)
    this.store = new Map();
    this.xl = null;             // modules excel_engine (chargés à la demande)
    this.wbProject = null;      // copie de travail du projet portant le classeur (le projet d'origine n'est jamais modifié)
    this.wb = null;             // hôte « classeur » (createWorkbookHost)
    this.excelLoading = null;
    this.bound = new Map();     // `${iface}/${id}` → dernière valeur de cellule envoyée au client
    this.syncedIface = "";
    this.bindingTimer = false;
    this.scripts = new Map();   // sources BERKIOS CODE : « iface » (interface) et « iface/id » (composant) — jamais envoyées au client
    this.timerApi = opts.timers ?? { setInterval: (f, ms) => globalThis.setInterval(f, ms), clearInterval: (t) => globalThis.clearInterval(t) };
    if (opts.storePath && existsSync(opts.storePath)) {
      try { for (const [k, v] of Object.entries(JSON.parse(readFileSync(opts.storePath, "utf8")))) this.store.set(k, String(v)); } catch { /* fichier corrompu : on repart d'un stockage vide */ }
    }
  }

  /** Résout quand toutes les commandes asynchrones en cours sont terminées (tests, arrêt propre). */
  async idle() { while (this.tasks.size) await Promise.allSettled([...this.tasks]); this.#flush(); }

  dispose() {
    this.#stopTimers();
    for (const [, s] of this.services) { clearTimeout(s.timer); s.reject(new Error("Session fermée.")); }
    this.services.clear();
  }

  /** Point d'entrée : un message client → effets via `sink`. */
  receive(msg) {
    if (this.excelLoading && msg.t !== "hello") { this.excelLoading.then(() => this.receive(msg)); return; }
    switch (msg.t) {
      case "hello": return this.#hello(msg);
      case "event": return this.#event(msg);
      case "result": return this.#result(msg);
      case "bye": return this.dispose();
      default: return; // viewport, error : sans effet à ce stade
    }
  }

  // ───────────── émission ─────────────
  #emit(msg) { this.sink(msg); }
  #flush() {
    if (!this.ops.length) return;
    const ops = this.ops; this.ops = [];
    this.seq += 1; this.tree.lastSeq = this.seq;
    this.#emit({ t: "patch", seq: this.seq, ops });
  }
  /** Modifie l'arbre immédiatement (les lectures suivantes du script voient la valeur) et met l'opération en file. */
  #op(op) { if (this.tree.applyOps([op])) { this.ops.push(op); queueMicrotask(() => this.#flush()); } }
  #cmd(name, args = {}) { this.#flush(); this.seq += 1; this.#emit({ t: "cmd", seq: this.seq, name, args }); }
  #service(name, args = {}) {
    this.#flush();
    const id = `s${++this.serviceCount}`;
    const timeoutMs = this.opts.serviceTimeoutMs ?? 120_000;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.services.delete(id); reject(new Error(`Le service « ${name} » n'a pas répondu.`)); }, timeoutMs);
      this.services.set(id, { resolve, reject, timer });
      this.#emit({ t: "service", id, name, args });
    });
  }
  #result(msg) {
    const s = this.services.get(msg.id);
    if (!s) return;
    this.services.delete(msg.id); clearTimeout(s.timer);
    if (msg.ok) s.resolve(msg.value); else s.reject(new Error(msg.error?.message || `Service indisponible (${msg.error?.code ?? "erreur"}).`));
  }

  // ───────────── cycle de vie ─────────────
  #hello(msg) {
    if (msg.v !== PROTOCOL_VERSION) { this.#emit({ t: "error", code: "version", message: `version ${msg.v} non prise en charge (attendu ${PROTOCOL_VERSION})`, fatal: true }); return; }
    this.dispose();
    this.vars.clear(); this.values.clear(); this.ops = []; this.canvasBuffers.clear();
    this.video = newVideoState(); this.videoTarget = null;
    this.scripts.clear();
    for (const it of buildInit(this.project, { withScripts: true }).interfaces) {
      if (it.script?.source) this.scripts.set(it.id, String(it.script.source));
      for (const w of it.widgets) if (typeof w.script?.source === "string" && w.script.source.trim()) this.scripts.set(`${it.id}/${w.id}`, w.script.source);
    }
    const init = buildInit(this.project);
    this.tree.load(init); this.seq = 0;
    this.#emit(init);
    this.stack = [init.app.mainInterfaceId];
    this.wb = null; this.wbProject = null; this.bound.clear(); this.syncedIface = "";
    if (Array.isArray(this.project.excelWorkbook?.sheets)) {
      const loading = this.#loadExcel(init.app.mainInterfaceId)
        .catch((e) => this.#toast(`Classeur Excel indisponible : ${e.message}`, "error"))
        .then(() => { if (this.excelLoading === loading) this.excelLoading = null; this.#enter(init.app.mainInterfaceId); });
      this.excelLoading = loading;
      this.tasks.add(loading); loading.finally(() => this.tasks.delete(loading));
    } else this.#enter(init.app.mainInterfaceId);
  }

  // ───────────── Excel : source unique des formules = excel_engine ─────────────
  async #loadExcel(mainId) {
    const [hostMod, runtime, bindings] = await Promise.all([
      import("../excel_engine/src/excel-script-host.mjs"),
      import("../excel_engine/src/standalone-runtime.mjs"),
      import("../excel_engine/src/studio-bindings.mjs"),
    ]);
    this.xl = { readCell: runtime.readCell, writeCell: runtime.writeCell, recalculateProject: runtime.recalculateProject, saveBerkiosProject: runtime.saveBerkiosProject, normalizeBinding: bindings.normalizeBinding };
    this.wbProject = structuredClone(this.project);
    const mainName = this.#interface(mainId)?.name;
    const activeSheet = this.wbProject.excelWorkbook.sheets.some((sh) => sh.name === mainName) ? mainName : undefined;
    const fail = (e) => this.#toast(e.message, "error");
    this.wb = hostMod.createWorkbookHost(this.wbProject, {
      activeSheet,
      onChange: () => this.#scheduleBindings(),
      recalculate: () => runtime.recalculateProject(this.wbProject),
      save: () => {
        if (!this.opts.workbookOut) throw new Error("Enregistrement du classeur : indiquez un fichier de sortie (--workbook-out).");
        runtime.saveBerkiosProject(this.wbProject, this.opts.workbookOut);
      },
      quit: () => this.#cmd("quit"),
      speak: (text) => { this.#service("voix.lire", { text }).catch(fail); },
      closeInterface: () => this.#close(this.stack.at(-1)),
      exportPdf: (_file, _sheet, job) => { this.#service("feuille.imprimer", { job }).catch(fail); },
      printSheet: (job) => { this.#service("feuille.imprimer", { job }).catch(fail); },
    });
    runtime.recalculateProject(this.wbProject);
    this.#refreshBindings();
  }

  /** Composants liés à une cellule (types label, input, checkbox — comme le Studio), avec leur liaison normalisée. */
  #boundWidgets() {
    const out = [];
    if (!this.wbProject) return out;
    for (const [ifaceId, iface] of this.tree.interfaces) {
      for (const w of iface.widgets) {
        if (!w.excelBinding || !["label", "input", "checkbox"].includes(w.type)) continue;
        const b = this.xl.normalizeBinding(w.excelBinding, this.wbProject);
        if (b) out.push({ ifaceId, w, b });
      }
    }
    return out;
  }
  #scheduleBindings() {
    if (this.bindingTimer) return;
    this.bindingTimer = true;
    queueMicrotask(() => { this.bindingTimer = false; this.#refreshBindings(); this.#flush(); });
  }
  /** Relit les cellules liées et ne patche que ce qui a changé. */
  #refreshBindings() {
    for (const { ifaceId, w, b } of this.#boundWidgets()) {
      let value;
      try { value = this.xl.readCell(this.wbProject, b.sheet, b.cell); } catch { continue; }
      const str = value === null || value === undefined ? "" : String(value);
      const key = `${ifaceId}/${w.id}`;
      if (this.bound.get(key) === str) continue;
      this.bound.set(key, str);
      if (w.type === "input") { this.values.set(w.id, str); this.#op({ op: "set", iface: ifaceId, id: w.id, path: "value", value: str }); }
      else if (w.type === "checkbox") { const on = value === true || value === 1 || ["true", "1", "oui"].includes(str.toLowerCase()); this.values.set(w.id, String(on)); this.#op({ op: "set", iface: ifaceId, id: w.id, path: "value", value: String(on) }); }
      else this.#op({ op: "set", iface: ifaceId, id: w.id, path: "text", value: str });
    }
  }
  /**
   * Une saisie arrive toujours en texte. Si la cellule liée contient déjà un nombre et que la saisie en est un
   * (virgule décimale acceptée), on écrit un nombre : sinon SUM/produits ignoreraient la valeur saisie, qui serait du texte.
   * Les autres saisies restent du texte, comme dans le Studio.
   */
  #coerce(b, typed) {
    const sheet = this.wbProject.excelWorkbook.sheets.find((sh) => sh.name === b.sheet);
    const current = this.xl.readCell(this.wbProject, b.sheet, b.cell);
    const t = String(typed).trim();
    if (!sheet || typeof current !== "number" || t === "" || t.startsWith("=")) return typed;
    const n = Number(t.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n) ? n : typed;
  }
  /** Saisie dans un composant lié en écriture : écrit la cellule (recalcul des formules par excel_engine), puis relit les liaisons. */
  #writeBound(ifaceId, w, typed) {
    if (!this.wbProject) return;
    const b = this.xl.normalizeBinding(w.excelBinding, this.wbProject);
    if (!b || !["two-way", "write"].includes(b.mode)) return;
    try { this.xl.writeCell(this.wbProject, b.sheet, b.cell, this.#coerce(b, typed)); }
    catch (e) { this.#toast(`Écriture Excel impossible : ${e.message}`, "error"); return; }
    // Le champ affiche déjà la saisie de l'utilisateur (« 1,5 ») : on mémorise ce que la cellule contient désormais
    // (1.5) pour ne pas lui renvoyer un patch qui réécrirait son texte.
    const now = this.xl.readCell(this.wbProject, b.sheet, b.cell);
    this.bound.set(`${ifaceId}/${w.id}`, now === null || now === undefined ? "" : String(now));
    this.#refreshBindings();
  }

  #interface(id) { return this.tree.interfaces.get(id); }
  #ifaceSource(id) { return this.scripts.get(id) ?? ""; }
  #widgetSource(ifaceId, widgetId) { return this.scripts.get(`${ifaceId}/${widgetId}`) ?? ""; }

  /** Suivi d'une exécution de script : erreurs déjà notifiées par l'interpréteur, promesses attendues par idle(). */
  #run(fn) {
    let r;
    try { r = fn(); } catch (e) { this.#toast(`Script : ${e?.message ?? e}`, "error"); }
    if (r?.pending) {
      const p = r.pending.catch(() => {}).finally(() => { this.tasks.delete(p); this.#flush(); });
      this.tasks.add(p);
    }
    this.#flush();
  }
  #toast(text, kind = "info") { this.#cmd("toast", { text: String(text), kind }); }

  /** Entrée dans une interface : script d'interface « quand charger », scripts de composants « quand charger », minuteries. */
  #enter(ifaceId) {
    const iface = this.#interface(ifaceId);
    if (!iface) return;
    const host = this.#host(ifaceId);
    const ifaceSrc = this.#ifaceSource(ifaceId);
    this.#run(() => runInterfaceScript(ifaceSrc, host, "load"));
    for (const w of [...iface.widgets]) {
      const src = this.#widgetSource(ifaceId, w.id);
      if (src) this.#run(() => runComponentScriptSource(src, "load", host, ifaceSrc));
    }
    this.#startTimers(ifaceId, host, ifaceSrc);
  }

  #startTimers(ifaceId, host, ifaceSrc) {
    for (const w of this.#interface(ifaceId)?.widgets ?? []) {
      const src = this.#widgetSource(ifaceId, w.id);
      if (!src) continue;
      let timers = [];
      try { timers = getScriptTimers(src, ifaceSrc); } catch { continue; }
      for (const t of timers) {
        const handle = this.timerApi.setInterval(() => this.#run(() => runScriptStatements(t.statements, host)), Math.max(16, Number(t.ms) || 1000));
        handle?.unref?.();
        this.timers.push(handle);
      }
    }
  }
  #stopTimers() { for (const t of this.timers) this.timerApi.clearInterval(t); this.timers = []; }

  // ───────────── événements ─────────────
  #event(ev) {
    if (ev.name === "key" || ev.name === "keyup") return this.#key(ev);
    if (ev.name === "media") return this.#media(ev);
    const w = this.tree.get(ev.iface, ev.id);
    if (!w) return;
    if (ev.name === "change") {
      this.values.set(w.id, String(ev.value ?? ""));
      if (w.excelBinding) this.#writeBound(ev.iface, w, String(ev.value ?? ""));
    }
    const host = this.#host(ev.iface);
    const src = this.#widgetSource(ev.iface, w.id);
    if (SCRIPT_EVENTS.has(ev.name) && src) {
      this.#run(() => runComponentScriptSource(src, ev.name, host, this.#ifaceSource(ev.iface)));
    }
    const action = w.buttonAction ?? w.action;
    if (ev.name === "click" && action && action.type && action.type !== "none") this.#action(ev.iface, action);
  }

  /**
   * Commande « video » : l'état (source, volume, vitesse…) est calculé ici par le réducteur du Studio ; le client reçoit
   * `cmd video { action, value, interface, id }` et joue le média. Pour « source » sur un composant vidéo qui porte déjà sa
   * vidéo (videoSrc), `value` est vide : le client lit la source dans son propre arbre (évite de renvoyer des Mo).
   */
  #video(ifaceId, action, value) {
    const text = String(value ?? "");
    const firstVideo = () => (this.tree.widgets(ifaceId) ?? []).find((x) => x.type === "video");
    if (action === "source") {
      const hit = this.#find(ifaceId, text);
      let src = text; let own = false; let title = "";
      if (hit && hit.w.type === "video") {
        src = String(hit.w.videoSrc ?? "").trim(); own = true; title = String(hit.w.name || "");
        if (!src) throw new Error("Ce lecteur n'a pas encore de vidéo : choisissez-en une dans ses propriétés.");
        this.videoTarget = { iface: hit.iface, id: hit.w.id };
      } else if (hit) {
        src = String(this.values.get(hit.w.id) ?? hit.w.text ?? "").trim(); title = String(hit.w.name || "");
      }
      const next = reduceVideo(this.video, "source", src);
      if (title) next.title = title;
      this.video = next;
      const t = this.videoTarget ?? (firstVideo() ? { iface: ifaceId, id: firstVideo().id } : null);
      this.#cmd("video", { action, value: own ? "" : src, ...(t ? { interface: t.iface, id: t.id } : {}) });
      return;
    }
    this.video = reduceVideo(this.video, action, text);
    const t = this.videoTarget ?? (firstVideo() ? { iface: ifaceId, id: firstVideo().id } : null);
    this.#cmd("video", { action, value: text, ...(t ? { interface: t.iface, id: t.id } : {}) });
  }

  /** Le client remonte l'état réel du lecteur : `event { name: "media", iface, id, state: { time, duration, status, volume, speed, muted, loop, width, height, error } }`. */
  #media(ev) {
    const st = ev.state;
    if (!st || typeof st !== "object" || Array.isArray(st)) return;
    if (this.videoTarget && (this.videoTarget.iface !== ev.iface || this.videoTarget.id !== ev.id)) return;
    const num = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : undefined);
    const clean = {};
    const set = (k, v) => { if (v !== undefined) clean[k] = v; };
    set("time", num(st.time, 0, 1e7)); set("duration", num(st.duration, 0, 1e7));
    set("volume", num(st.volume, 0, 100)); set("speed", num(st.speed, 0.25, 4));
    set("width", num(st.width, 0, 16384)); set("height", num(st.height, 0, 16384));
    if (["none", "playing", "paused", "stopped", "ended", "error"].includes(st.status)) clean.status = st.status;
    if (typeof st.muted === "boolean") clean.muted = st.muted;
    if (typeof st.loop === "boolean") clean.loop = st.loop;
    if (typeof st.error === "string") clean.error = st.error.slice(0, 200);
    if (!this.video.source) return; // aucune vidéo choisie par le code : on ignore l'écho du client
    this.video = { ...this.video, ...clean };
  }

  #key(ev) {
    const key = String(ev.value ?? "");
    if (!normalizeScriptKey(key)) return;
    const host = this.#host(ev.iface);
    const ifaceSrc = this.#ifaceSource(ev.iface);
    const run = ev.name === "keyup" ? runComponentScriptKeyUp : runComponentScriptKey;
    for (const w of [...(this.tree.widgets(ev.iface) ?? [])]) {
      const src = this.#widgetSource(ev.iface, w.id);
      if (src) this.#run(() => run(src, key, host, ifaceSrc));
    }
  }

  /** Actions déclaratives (propriété buttonAction) prises en charge à ce stade. Les autres signalent clairement leur absence. */
  #action(ifaceId, a) {
    switch (a.type) {
      case "open-interface": return a.targetInterfaceId ? this.#navigate(a.targetInterfaceId) : undefined;
      case "close-interface": return this.#close(ifaceId);
      case "message": return this.#toast(a.message ?? "", "info");
      case "show-widget": case "hide-widget": case "toggle-widget": {
        const t = a.targetWidgetId && this.tree.get(ifaceId, a.targetWidgetId);
        if (!t) return;
        const visible = a.type === "show-widget" ? true : a.type === "hide-widget" ? false : t.visible === false;
        return this.#op({ op: "set", iface: ifaceId, id: t.id, path: "visible", value: visible });
      }
      default: return this.#toast(`Action « ${a.type} » : pas encore prise en charge par le moteur BRP.`, "error");
    }
  }

  // ───────────── navigation ─────────────
  #resolveInterface(ref) {
    const key = String(ref ?? "").trim();
    for (const i of this.tree.interfaces.values()) if (i.id === key) return i;
    for (const i of this.tree.interfaces.values()) if (lc(i.name) === lc(key)) return i;
    return null;
  }
  #navigate(ref) {
    const iface = this.#resolveInterface(ref);
    if (!iface) { this.#toast(`Interface introuvable : « ${ref} »`, "error"); return; }
    if (iface.kind === "modal" || iface.kind === "drawer") { if (!this.stack.includes(iface.id)) this.stack.push(iface.id); }
    else { this.#stopTimers(); this.stack = [iface.id]; }
    this.#cmd("goto", { interface: iface.id });
    this.#enter(iface.id);
  }
  #close(ifaceId) {
    if (this.stack.length <= 1 || !this.stack.includes(ifaceId)) return;
    this.#run(() => runInterfaceScript(this.#ifaceSource(ifaceId), this.#host(ifaceId), "close"));
    this.stack = this.stack.filter((i) => i !== ifaceId);
    this.#cmd("close", { interface: ifaceId });
  }

  // ───────────── hôte de script ─────────────
  #find(ifaceId, ref) {
    const key = String(ref ?? "").trim();
    if (!key) return null;
    const scopes = [ifaceId, ...[...this.stack].reverse(), ...this.tree.interfaces.keys()];
    for (const sid of new Set(scopes)) {
      const list = this.tree.widgets(sid) ?? [];
      const w = list.find((x) => x.id === key) || list.find((x) => (x.name || "") === key)
        || list.find((x) => lc(x.name) === lc(key)) || list.find((x) => lc(x.text) === lc(key));
      if (w) return { iface: sid, w };
    }
    return null;
  }
  #geometry(ifaceId, ref) {
    const dot = ref.lastIndexOf(".");
    if (dot <= 0 || this.#find(ifaceId, ref)) return null;
    const prop = GEOMETRY[lc(ref.slice(dot + 1))];
    const hit = prop && this.#find(ifaceId, ref.slice(0, dot));
    return hit ? { ...hit, prop } : null;
  }
  #persist() {
    if (!this.opts.storePath) return;
    try { writeFileSync(this.opts.storePath, JSON.stringify(Object.fromEntries(this.store)), "utf8"); } catch (e) { this.#toast(`Stockage impossible : ${e.message}`, "error"); }
  }

  #host(ifaceId) {
    const need = (ref) => { const hit = this.#find(ifaceId, ref); if (!hit) throw new Error(`Composant introuvable : « ${ref} »`); return hit; };
    const setProp = (hit, path, value) => this.#op({ op: "set", iface: hit.iface, id: hit.w.id, path, value });
    const place = (hit, x, y) => { setProp(hit, "x", x); setProp(hit, "y", y); };
    return {
      has: (ref) => isVar(ref) || isVideoRef(String(ref)) || Boolean(this.#find(ifaceId, ref) || this.#geometry(ifaceId, String(ref))),
      get: (ref) => {
        if (isVar(ref)) return this.vars.get(ref.trim()) ?? "";
        if (isVideoRef(String(ref))) return readVideoProp(this.video, videoPropOf(String(ref)));
        const geo = this.#geometry(ifaceId, ref);
        if (geo) return String(geo.w[geo.prop] ?? 0);
        const { w } = need(ref);
        if (INPUT_TYPES.has(w.type)) return this.values.get(w.id) ?? "";
        return String(w.text ?? "");
      },
      set: (ref, value) => {
        if (isVar(ref)) { this.vars.set(ref.trim(), value); return; }
        const geo = this.#geometry(ifaceId, ref);
        if (geo) {
          const n = Number(String(value).trim().replace(",", "."));
          if (!Number.isFinite(n)) throw new Error("La position doit être un nombre.");
          if (geo.prop === "x") place(geo, n, geo.w.y ?? 0);
          else if (geo.prop === "y") place(geo, geo.w.x ?? 0, n);
          else throw new Error("La taille d'un composant ne peut pas être modifiée par un script.");
          return;
        }
        const hit = need(ref);
        if (INPUT_TYPES.has(hit.w.type)) { this.values.set(hit.w.id, value); setProp(hit, "value", value); }
        else setProp(hit, "text", value);
      },
      visibility: (ref, how) => { const hit = need(ref); setProp(hit, "visible", how === "show" ? true : how === "hide" ? false : hit.w.visible === false); },
      notify: (message, kind = "info") => this.#toast(message, kind),
      open: (ref) => this.#navigate(ref),
      goto: (ref) => this.#navigate(ref),
      toggleSidebar: () => this.#cmd("toggle-sidebar"),
      stop: () => this.#stopTimers(),
      move: (ref, dx, dy) => { const hit = need(ref); place(hit, (hit.w.x ?? 0) + dx, (hit.w.y ?? 0) + dy); },
      place: (ref, x, y) => place(need(ref), x, y),
      enable: (ref, enabled) => setProp(need(ref), "enabled", Boolean(enabled)),
      style: (ref, prop, value) => setProp(need(ref), `style.${prop}`, value),
      focus: (ref) => { const hit = need(ref); this.#cmd("focus", { interface: hit.iface, id: hit.w.id }); },
      animate: (ref, kind) => { const hit = need(ref); this.#cmd("animate", { interface: hit.iface, id: hit.w.id, kind }); },
      audio: (action, value) => this.#cmd("audio", { action, value }),
      video: (action, value) => this.#video(ifaceId, action, value),
      beep: (frequency, ms) => this.#cmd("beep", { frequency, ms }),
      print: () => this.#cmd("print"),
      store: (key, value) => { this.store.set(key, value); this.#persist(); },
      recall: (key) => this.store.get(key) ?? null,
      forget: (key) => { this.store.delete(key); this.#persist(); },
      log: (message) => this.opts.log?.(String(message)),
      // Capacités plateforme : le client les fournit (ou répond « unsupported »).
      clipboard: async (text) => { await this.#service("presse-papiers.copier", { text }); },
      download: (filename, content) => { this.#service("fichier.enregistrer", { filename, content }).catch((e) => this.#toast(e.message, "error")); },
      confirm: async (question) => Boolean(await this.#service("dialogue.confirmer", { question })),
      ask: async (question, defaultValue) => { const v = await this.#service("dialogue.demander", { question, defaultValue }); return v == null ? null : String(v); },
      dialog: async (options) => {
        const r = await this.#service("dialogue.message", { ...options });
        return r && typeof r === "object" && (r.action === "ok" || r.action === "cancel") ? r : { action: "cancel" };
      },
      // Commandes « Classeur Excel » : exécutées par excel_engine (même code que le Studio). Sans classeur, la commande l'explique.
      ...(this.wb ? { workbook: (action, args) => {
        if (this.syncedIface !== ifaceId) { this.syncedIface = ifaceId; try { this.wb.setActiveSheet(this.#interface(ifaceId)?.name ?? ""); } catch { /* interface sans feuille du même nom */ } }
        return this.wb.workbook(action, args);
      } } : {}),
      // Commande « pdf » (bibliothèque pdfLab) : le moteur construit le PDF ; le client l'affiche / l'imprime / l'enregistre (services pdf.*).
      pdf: (action, args) => this.#pdf(action, args),
      // Réseau : exécuté par le moteur (desktop). Http(s) seulement, délai et taille bornés.
      request: (url) => this.#http(url),
      readUrl: (url) => this.#http(url),
      // Canevas de jeu : les opérations s'accumulent jusqu'à « present », puis partent en un seul message (une image).
      canvas: (target, op) => {
        const hit = need(target);
        const key = `${hit.iface}/${hit.w.id}`;
        const buf = this.canvasBuffers.get(key) ?? [];
        if (op.op === "present") { this.#cmd("canvas", { interface: hit.iface, id: hit.w.id, ops: buf }); this.canvasBuffers.set(key, []); }
        else { buf.push(op); this.canvasBuffers.set(key, buf); }
      },
    };
  }

  /** Session pdfLab du moteur (chargée à la demande) ; les sorties passent par les services client pdf.apercu / pdf.telecharger / pdf.imprimer. */
  async #pdf(action, args) {
    this.pdfSession ??= new (await import("../pdflab/src/session.mjs")).PdfSession();
    const s = this.pdfSession, key = String(action || "").toLowerCase().replace(/_/g, "-"), fail = (e) => this.#toast(e.message, "error");
    const payload = () => { s._ensure(); let bin = ""; for (const b of s.bytes) bin += String.fromCharCode(b); return { filename: s.lastName || "document.pdf", pages: s.pageCount, base64: btoa(bin) }; };
    if (/^(apercu|preview|ouvrir|open)$/.test(key) && !args.length) { await this.#service("pdf.apercu", payload()).catch(fail); return; }
    if (/^(apercu-url)$/.test(key)) return `data:application/pdf;base64,${payload().base64}`;
    if (/^(telecharger|download|enregistrer|save)$/.test(key)) { if (args[0]) s.lastName = s.exec("nom", [args[0]]) ?? s.lastName; s.bytes = null; await this.#service("pdf.telecharger", payload()).catch(fail); return; }
    if (/^(imprimer|print)$/.test(key)) { await this.#service("pdf.imprimer", payload()).catch(fail); return; }
    const out = s.exec(action, args);
    return out === undefined || out === null || typeof out === "object" ? undefined : String(out);
  }

  async #http(url) {
    let u;
    try { u = new URL(String(url)); } catch { throw new Error(`Adresse invalide : ${url}`); }
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Seules les adresses http(s) sont autorisées.");
    const f = this.opts.fetch ?? globalThis.fetch;
    const max = this.opts.maxResponseBytes ?? 2_000_000;
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 10_000);
    try {
      const res = await f(u, { signal: ctl.signal });
      const text = await res.text();
      if (text.length > max) throw new Error("Réponse trop volumineuse.");
      return text;
    } finally { clearTimeout(t); }
  }
}
