import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BrpEngine } from "../engine.mjs";
import { decode, encode } from "../berkios-protocol.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const script = (...lines) => ({ language: "berkios", source: lines.join("\n") + "\n" });

function project() {
  return {
    name: "Test", mainInterfaceId: "main",
    interfaces: [
      { id: "main", name: "Accueil", kind: "page", script: script("quand chargement", '  valeur "$demarre" "oui"'), widgets: [
        { id: "titre", name: "titre", type: "label", text: "Titre", x: 0, y: 0, width: 100, height: 20, visible: true, script: script("quand chargement", '  valeur "titre" "Bonjour"') },
        { id: "champ", name: "champ", type: "input", text: "Nom", x: 0, y: 30, width: 100, height: 30 },
        { id: "go", name: "go", type: "button", text: "Go", x: 0, y: 70, width: 80, height: 30,
          script: script("quand clic", '  valeur "titre" "Salut {champ}"', '  masquer "go"', '  message "Fait"') },
        { id: "ouvrir", name: "ouvrir", type: "button", text: "Ouvrir", script: script("quand clic", '  aller "Détails"') },
        { id: "conf", name: "conf", type: "button", text: "Conf", script: script("quand clic", '  confirmer "Sûr ?" "$ok"', '  valeur "titre" "ok={$ok}"') },
        { id: "copie", name: "copie", type: "button", text: "Copie", script: script("quand clic", '  copier-presse-papiers "titre"', '  message "copié"') },
        { id: "garde", name: "garde", type: "button", text: "Garde", script: script("quand clic", '  stocker "cle" "valeur42"') },
        { id: "bouge", name: "bouge", type: "button", text: "Bouge", x: 10, y: 10, script: script("quand clic", '  valeur "bouge.x" "55"') },
        { id: "decl", name: "decl", type: "button", text: "Decl", buttonAction: { type: "toggle-widget", targetWidgetId: "titre" } },
        { id: "autre", name: "autre", type: "button", text: "Autre", buttonAction: { type: "api-request" } },
        { id: "tic", name: "tic", type: "label", text: "0", script: script("toutes les 1 s:", '  valeur "$n" "1"', '  valeur "tic" "tac"') },
        { id: "touche", name: "touche", type: "label", text: "-", script: script("quand touche espace", '  valeur "touche" "espace"') },
        { id: "req", name: "req", type: "button", text: "Req", script: script("quand clic", '  requete "https://exemple.test/x" "$r"', '  valeur "titre" "rep={$r}"') },
        { id: "reqftp", name: "reqftp", type: "button", text: "ReqFtp", script: script("quand clic", '  requete "ftp://exemple.test/x" "$r"') },
        { id: "cassé", name: "cassé", type: "button", text: "X", script: script("quand clic", "  detruire") },
      ] },
      { id: "det", name: "Détails", kind: "modal", widgets: [
        { id: "fermer", name: "fermer", type: "button", text: "Fermer", buttonAction: { type: "close-interface" } } ] },
    ],
  };
}

/** Moteur + collecte des messages ; minuteries factices pour des tests déterministes. */
function setup(opts = {}) {
  const out = [];
  const ticks = [];
  const timers = { setInterval: (f, ms) => { const h = { f, ms }; ticks.push(h); return h; }, clearInterval: (h) => { const i = ticks.indexOf(h); if (i >= 0) ticks.splice(i, 1); } };
  const engine = new BrpEngine(project(), (m) => out.push(m), { timers, ...opts });
  const hello = () => engine.receive({ t: "hello", v: 1, client: "test" });
  const click = (id, iface = "main") => engine.receive({ t: "event", iface, id, name: "click" });
  const patches = () => out.filter((m) => m.t === "patch").flatMap((m) => m.ops);
  const cmds = (name) => out.filter((m) => m.t === "cmd" && (!name || m.name === name));
  return { engine, out, ticks, hello, click, patches, cmds };
}
const wait = () => new Promise((r) => setTimeout(r, 0));

test("hello → init, puis scripts « quand chargement » (interface et composant) en un seul patch", async () => {
  const s = setup(); s.hello(); await wait();
  assert.equal(s.out[0].t, "init");
  assert.deepEqual(s.patches(), [{ op: "set", iface: "main", id: "titre", path: "text", value: "Bonjour" }]);
  assert.equal(s.engine.vars.get("$demarre"), "oui");
  assert.equal(s.out.filter((m) => m.t === "patch").length, 1);
});

test("le code BERKIOS n'est jamais envoyé au client (ni composants, ni interfaces)", () => {
  const s = setup(); s.hello();
  assert.ok(!JSON.stringify(s.out[0]).includes('"script"'));
  assert.ok(!JSON.stringify(s.out[0]).includes("valeur"));
});

test("version de protocole inconnue → error fatale", () => {
  const s = setup(); s.engine.receive({ t: "hello", v: 7 });
  assert.equal(s.out[0].fatal, true);
});

test("clic : lit un champ saisi, modifie, masque, notifie — l'ordre patch → cmd est conservé", async () => {
  const s = setup(); s.hello(); await wait(); s.out.length = 0;
  s.engine.receive({ t: "event", iface: "main", id: "champ", name: "change", value: "Anna" });
  s.click("go"); await wait();
  assert.deepEqual(s.patches(), [
    { op: "set", iface: "main", id: "titre", path: "text", value: "Salut Anna" },
    { op: "set", iface: "main", id: "go", path: "visible", value: false },
  ]);
  assert.deepEqual(s.out.map((m) => m.t), ["patch", "cmd"]);
  assert.deepEqual(s.cmds("toast")[0].args, { text: "Fait", kind: "info" });
  assert.ok(s.out.every((m, i, a) => i === 0 || m.seq > a[i - 1].seq), "seq strictement croissant");
  assert.equal(s.engine.tree.get("main", "titre").text, "Salut Anna");
});

test("set sur un champ → patch `value` ; géométrie « bouge.x » → patch x et y", async () => {
  const s = setup(); s.hello(); await wait(); s.out.length = 0;
  s.click("bouge"); await wait();
  assert.deepEqual(s.patches(), [{ op: "set", iface: "main", id: "bouge", path: "x", value: 55 }, { op: "set", iface: "main", id: "bouge", path: "y", value: 10 }]);
});

test("navigation : « aller » vers une modale empile ; fermer la dépile", async () => {
  const s = setup(); s.hello(); await wait(); s.out.length = 0;
  s.click("ouvrir");
  assert.deepEqual(s.cmds("goto")[0].args, { interface: "det" });
  assert.deepEqual(s.engine.stack, ["main", "det"]);
  s.click("fermer", "det");
  assert.deepEqual(s.cmds("close")[0].args, { interface: "det" });
  assert.deepEqual(s.engine.stack, ["main"]);
});

test("dialogue asynchrone : le script attend le `result` du client", async () => {
  const s = setup(); s.hello(); await wait(); s.out.length = 0;
  s.click("conf");
  const svc = s.out.find((m) => m.t === "service");
  assert.equal(svc.name, "dialogue.confirmer");
  assert.equal(s.patches().length, 0, "rien n'est exécuté avant la réponse");
  s.engine.receive({ t: "result", id: svc.id, ok: true, value: true });
  await s.engine.idle();
  assert.equal(s.engine.tree.get("main", "titre").text, "ok=true");
});

test("service indisponible : l'erreur du client devient un toast d'erreur", async () => {
  const s = setup(); s.hello(); await wait(); s.out.length = 0;
  s.click("copie");
  const svc = s.out.find((m) => m.t === "service");
  assert.equal(svc.name, "presse-papiers.copier");
  assert.equal(svc.args.text, "Bonjour");
  s.engine.receive({ t: "result", id: svc.id, ok: false, error: { code: "unsupported", message: "service non disponible" } });
  await s.engine.idle();
  const toast = s.cmds("toast").at(-1);
  assert.equal(toast.args.kind, "error");
  assert.match(toast.args.text, /service non disponible/);
});

test("délai de service dépassé → erreur claire, pas de blocage", async () => {
  const s = setup({ serviceTimeoutMs: 20 }); s.hello(); await wait(); s.out.length = 0;
  s.click("conf");
  await s.engine.idle();
  assert.match(s.cmds("toast").at(-1).args.text, /n'a pas répondu/);
});

test("stockage persistant : « stocker » écrit le fichier, un nouveau moteur le relit", async () => {
  const dir = mkdtempSync(join(tmpdir(), "brp-"));
  const storePath = join(dir, "store.json");
  const a = setup({ storePath }); a.hello(); await wait(); a.click("garde"); await wait();
  assert.deepEqual(JSON.parse(readFileSync(storePath, "utf8")), { cle: "valeur42" });
  const b = setup({ storePath });
  assert.equal(b.engine.store.get("cle"), "valeur42");
});

test("actions déclaratives : toggle-widget géré ; type non pris en charge → toast d'erreur explicite", async () => {
  const s = setup(); s.hello(); await wait(); s.out.length = 0;
  s.click("decl"); await wait();
  assert.deepEqual(s.patches(), [{ op: "set", iface: "main", id: "titre", path: "visible", value: false }]);
  s.click("autre");
  assert.match(s.cmds("toast").at(-1).args.text, /api-request.*pas encore prise en charge/);
});

test("minuterie : « toutes les 1 s » démarre à l'entrée, s'arrête quand on quitte la page", async () => {
  const s = setup(); s.hello(); await wait();
  assert.equal(s.ticks.length, 1);
  assert.equal(s.ticks[0].ms, 1000);
  s.out.length = 0; s.ticks[0].f(); await wait();
  assert.deepEqual(s.patches(), [{ op: "set", iface: "main", id: "tic", path: "text", value: "tac" }]);
  s.engine.dispose();
  assert.equal(s.ticks.length, 0);
});

test("touche : l'événement key déclenche « quand touche espace » (KeyboardEvent.key = « ␠ »)", async () => {
  const s = setup(); s.hello(); await wait(); s.out.length = 0;
  s.engine.receive({ t: "event", iface: "main", id: "$iface", name: "key", value: " " }); await wait();
  assert.deepEqual(s.patches(), [{ op: "set", iface: "main", id: "touche", path: "text", value: "espace" }]);
  s.out.length = 0;
  s.engine.receive({ t: "event", iface: "main", id: "$iface", name: "key", value: "x" }); await wait();
  assert.equal(s.out.length, 0);
});

test("script invalide : l'erreur du parseur revient en toast, le moteur continue", async () => {
  const s = setup(); s.hello(); await wait(); s.out.length = 0;
  s.click("cassé");
  assert.match(s.cmds("toast")[0].args.text, /Commande inconnue/);
  s.click("go"); await wait();
  assert.ok(s.patches().length > 0);
});

test("réseau : http(s) seulement ; la réponse alimente le script, exécutée par le moteur", async () => {
  const s = setup({ fetch: async (u) => ({ text: async () => `reçu:${u.hostname}` }) });
  s.hello(); await wait(); s.out.length = 0;
  s.click("req"); await s.engine.idle();
  assert.equal(s.engine.tree.get("main", "titre").text, "rep=reçu:exemple.test");
  s.out.length = 0;
  s.click("reqftp"); await s.engine.idle();
  assert.match(s.cmds("toast").at(-1).args.text, /http\(s\)/);
});

test("projet réel : la calculatrice scientifique du dépôt calcule 12+3 = 15 via le moteur, sans code Flutter", async () => {
  const p = JSON.parse(readFileSync(join(root, "examples", "berkios-code", "1.3", "calculatrice-scientifique.berkios.json"), "utf8"));
  const out = [];
  const e = new BrpEngine(p, (m) => out.push(m), {});
  e.receive({ t: "hello", v: 1, client: "test" });
  const ws = p.interfaces[0].widgets;
  const press = (label) => {
    const w = ws.find((x) => (x.script?.source ?? "").includes(`touche « ${label} »`));
    assert.ok(w, `touche ${label} introuvable`);
    e.receive({ t: "event", iface: p.interfaces[0].id, id: w.id, name: "click" });
  };
  for (const k of ["1", "2", "+", "3", "="]) { press(k); await e.idle(); }
  assert.equal(e.tree.get(p.interfaces[0].id, "ecran").text, "15");
  assert.deepEqual(out.filter((m) => m.t === "cmd" && m.args?.kind === "error"), []);
});

test("processus stdio : hello → init + patch de chargement ; événement click → patch/cmd", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "brp-")), "p.berkios.json");
  writeFileSync(file, JSON.stringify(project()));
  const proc = spawn(process.execPath, [join(root, "protocol", "engine-backend.mjs"), file], { stdio: ["pipe", "pipe", "inherit"] });
  const lines = []; let buf = "";
  proc.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { lines.push(decode(buf.slice(0, i))); buf = buf.slice(i + 1); } });
  const until = async (pred) => { for (let i = 0; i < 200; i++) { if (lines.some(pred)) return; await new Promise((r) => setTimeout(r, 25)); } throw new Error("délai dépassé"); };
  proc.stdin.write(encode({ t: "hello", v: 1, client: "test" }));
  await until((m) => m.t === "patch");
  assert.equal(lines[0].t, "init");
  proc.stdin.write(encode({ t: "event", iface: "main", id: "go", name: "click" }));
  await until((m) => m.t === "cmd" && m.name === "toast");
  proc.stdin.end();
});
