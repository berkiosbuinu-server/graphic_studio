#!/usr/bin/env node
// Moteur « statique » du prototype BRP v1 (étape 1) : aucune logique BERKIOS CODE.
// Il sert l'interface d'un projet et traduit quelques actions de bouton déclaratives en `cmd`/`patch`,
// pour valider la boucle événement → moteur → patch. Le moteur complet (étape 2) remplacera `StaticBackend.handle`.
// Canal : JSON Lines sur stdin/stdout (aucun port réseau). Usage : node static-backend.mjs <projet.berkios.json>
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { PROTOCOL_VERSION, buildInit, decode, encode, TreeStore, ProtocolError } from "./berkios-protocol.mjs";

export class StaticBackend {
  constructor(project) {
    this.project = project;
    this.tree = new TreeStore();
    this.seq = 0;
    this.values = new Map(); // `${iface}/${id}` → dernière valeur saisie
  }

  /** Traite un message client ; renvoie la liste des messages à envoyer. */
  handle(msg) {
    switch (msg.t) {
      case "hello": {
        if (msg.v !== PROTOCOL_VERSION) return [{ t: "error", code: "version", message: `version ${msg.v} non prise en charge (attendu ${PROTOCOL_VERSION})`, fatal: true }];
        const init = buildInit(this.project);
        this.tree.load(init);
        this.seq = 0;
        return [init];
      }
      case "event": return this.#event(msg);
      case "viewport": case "result": case "error": case "bye": return [];
      default: return [{ t: "error", code: "unexpected", message: `message « ${msg.t} » inattendu côté moteur`, fatal: false }];
    }
  }

  #next() { return ++this.seq; }

  #patch(ops) { const p = { t: "patch", seq: this.#next(), ops }; this.tree.apply(p); return p; }

  #event(ev) {
    const w = this.tree.get(ev.iface, ev.id);
    if (!w) return [];
    if (ev.name === "change") { this.values.set(`${ev.iface}/${ev.id}`, ev.value); return []; }
    if (ev.name !== "click") return [];
    const a = w.buttonAction ?? w.action ?? { type: "none" };
    const target = a.targetWidgetId;
    switch (a.type) {
      case "open-interface": return a.targetInterfaceId ? [{ t: "cmd", seq: this.#next(), name: "goto", args: { interface: a.targetInterfaceId } }] : [];
      case "close-interface": return [{ t: "cmd", seq: this.#next(), name: "close", args: { interface: ev.iface } }];
      case "message": return [{ t: "cmd", seq: this.#next(), name: "toast", args: { text: String(a.message ?? ""), kind: "info" } }];
      case "show-widget": case "hide-widget": case "toggle-widget": {
        const t = target && this.tree.get(ev.iface, target);
        if (!t) return [];
        const visible = a.type === "show-widget" ? true : a.type === "hide-widget" ? false : t.visible === false;
        return [this.#patch([{ op: "set", iface: ev.iface, id: target, path: "visible", value: visible }])];
      }
      default: return [];
    }
  }
}

function main() {
  const file = process.argv[2];
  if (!file) { console.error("Usage : node static-backend.mjs <projet.berkios.json>"); process.exit(2); }
  const backend = new StaticBackend(JSON.parse(readFileSync(file, "utf8")));
  const rl = createInterface({ input: process.stdin });
  rl.on("line", (line) => {
    if (!line.trim()) return;
    let out;
    try { out = backend.handle(decode(line)); }
    catch (e) {
      const code = e instanceof ProtocolError ? e.code : "internal";
      out = [{ t: "error", code, message: String(e.message), fatal: false }];
    }
    for (const m of out) process.stdout.write(encode(m));
  });
  rl.on("close", () => process.exit(0));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
