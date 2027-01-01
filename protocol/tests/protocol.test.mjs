import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { decode, encode, validateMessage, buildInit, TreeStore, ProtocolError, parsePath } from "../berkios-protocol.mjs";
import { StaticBackend } from "../static-backend.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const readPath = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);

test("encode/decode : aller-retour et rejet des messages invalides", () => {
  const m = { t: "event", iface: "main", id: "b", name: "click" };
  assert.deepEqual(decode(encode(m)), m);
  assert.throws(() => decode("pas du json"), (e) => e.code === "bad_json");
  assert.throws(() => decode('{"t":"inconnu"}'), (e) => e.code === "unknown_type");
  assert.throws(() => validateMessage({ t: "patch", seq: 1, ops: [{ op: "set", iface: "m" }] }), (e) => e.code === "bad_shape");
  assert.throws(() => parsePath("a..b"), ProtocolError);
});

// Vecteurs partagés avec le client Dart (runtime_flutter/berkios_client/test/protocol_vectors_test.dart).
for (const f of readdirSync(join(root, "protocol", "vectors")).filter((n) => n.endsWith(".json"))) {
  const vec = JSON.parse(readFileSync(join(root, "protocol", "vectors", f), "utf8"));
  test(`vecteur de conformité : ${vec.name}`, () => {
    const tree = new TreeStore();
    tree.load(vec.init);
    for (const s of vec.steps) assert.equal(tree.apply(s.patch), s.applied);
    for (const e of vec.expect) {
      const w = tree.get(e.iface, e.id);
      if (e.absent) assert.equal(w, null); else assert.deepEqual(readPath(w, e.path), e.equals);
    }
    if (vec.order) assert.deepEqual(tree.widgets("main").slice(0, vec.order.length).map((w) => `main:${w.id}`), vec.order);
    for (const r of vec.rejects ?? []) assert.throws(() => tree.apply(r.patch), ProtocolError, r.name);
  });
}

test("buildInit : projet exemple multi-interfaces", () => {
  const p = JSON.parse(readFileSync(join(root, "examples", "visuel", "1.2", "multi-interface.berkios.json"), "utf8"));
  const init = buildInit(p);
  assert.equal(init.interfaces.length, p.interfaces.length);
  assert.ok(init.interfaces.some((i) => i.id === init.app.mainInterfaceId));
  validateMessage(init);
});

test("moteur statique : hello → init, clic → goto/patch/toast", () => {
  const project = { name: "T", mainInterfaceId: "m", interfaces: [
    { id: "m", name: "M", kind: "page", widgets: [
      { id: "go", type: "button", buttonAction: { type: "open-interface", targetInterfaceId: "p" } },
      { id: "hide", type: "button", buttonAction: { type: "toggle-widget", targetWidgetId: "x" } },
      { id: "msg", type: "button", buttonAction: { type: "message", message: "Salut" } },
      { id: "x", type: "label", text: "x", visible: true } ] },
    { id: "p", name: "P", kind: "modal", widgets: [] } ] };
  const b = new StaticBackend(project);
  assert.equal(b.handle({ t: "hello", v: 99 })[0].fatal, true);
  const [init] = b.handle({ t: "hello", v: 1 });
  assert.equal(init.t, "init");
  const click = (id) => ({ t: "event", iface: "m", id, name: "click" });
  assert.deepEqual(b.handle(click("go")), [{ t: "cmd", seq: 1, name: "goto", args: { interface: "p" } }]);
  const [patch] = b.handle(click("hide"));
  assert.equal(patch.ops[0].value, false);
  assert.equal(b.tree.get("m", "x").visible, false);
  assert.equal(b.handle(click("msg"))[0].args.text, "Salut");
  assert.deepEqual(b.handle({ t: "event", iface: "m", id: "inexistant", name: "click" }), []);
});

test("processus stdio : le moteur répond sur stdout", async () => {
  const proc = spawn(process.execPath, [join(root, "protocol", "static-backend.mjs"), join(root, "examples", "visuel", "1.2", "multi-interface.berkios.json")]);
  let buf = "";
  const got = new Promise((res, rej) => {
    proc.stdout.on("data", (d) => { buf += d; if (buf.includes("\n")) res(buf.split("\n")[0]); });
    proc.on("error", rej);
  });
  proc.stdin.write(encode({ t: "hello", v: 1, client: "test" }));
  const first = decode(await got);
  assert.equal(first.t, "init");
  proc.stdin.write("ceci n'est pas du json\n");
  await new Promise((r) => setTimeout(r, 200));
  proc.stdin.end();
  assert.ok(buf.includes('"t":"error"'), "une ligne invalide doit produire un message error, sans arrêter le moteur");
});
