import test from "node:test";
import assert from "node:assert/strict";
import { onEnter, onTab, onBackspace, toggleComment, positionOf, offsetOf } from "../src/core/text-edit.js";
import { BridgeClient, BridgeError, discoverBridge } from "../src/services/bridge-client.js";
import { BridgeStore, MemoryStore } from "../src/services/stores.js";
import { RealRunner } from "../src/services/runners.js";

const apply = (value, e) => ({ value: value.slice(0, e.from) + e.text + value.slice(e.to), start: e.selStart, end: e.selEnd });
const memStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), key: (i) => [...m.keys()][i], get length() { return m.size; } }; };

test("édition : Entrée conserve l'indentation, « : » ajoute un niveau", () => {
  let r = apply("  abc", onEnter({ value: "  abc", start: 5, end: 5 }));
  assert.deepEqual(r, { value: "  abc\n  ", start: 8, end: 8 });
  r = apply("si x:", onEnter({ value: "si x:", start: 5, end: 5 }));
  assert.equal(r.value, "si x:\n  ");
  r = apply("ab", onEnter({ value: "ab", start: 1, end: 1 }));
  assert.equal(r.value, "a\nb");
});
test("édition : Tab aligne sur 2 espaces, jamais de tabulation ; sélection multi-lignes", () => {
  assert.equal(apply("a", onTab({ value: "a", start: 1, end: 1 })).value, "a ");
  assert.equal(apply("ab", onTab({ value: "ab", start: 2, end: 2 })).value, "ab  ");
  const v = "a\nb\n\nc";
  const ind = apply(v, onTab({ value: v, start: 0, end: v.length }));
  assert.equal(ind.value, "  a\n  b\n\n  c");
  const out = apply(ind.value, onTab({ value: ind.value, start: ind.start, end: ind.end }, true));
  assert.equal(out.value, v);
  assert.equal(apply(" x", onTab({ value: " x", start: 0, end: 0 }, true)).value, "x");
  assert.equal(apply("  x", onTab({ value: "  x", start: 3, end: 3 }, true)).value, "x");
  const half = "a\nb\n"; // sélection finissant en début de ligne : la dernière ligne n'est pas indentée
  assert.equal(apply(half, onTab({ value: half, start: 0, end: 2 })).value, "  a\nb\n");
});
test("édition : Retour arrière dans l'indentation", () => {
  assert.equal(apply("    x", onBackspace({ value: "    x", start: 4, end: 4 })).value, "  x");
  assert.equal(apply("   x", onBackspace({ value: "   x", start: 3, end: 3 })).value, "  x");
  assert.equal(onBackspace({ value: "ab", start: 1, end: 1 }), null);
  assert.equal(onBackspace({ value: "  ab", start: 2, end: 3 }), null);
  assert.equal(onBackspace({ value: "x", start: 0, end: 0 }), null);
});
test("édition : commenter / décommenter", () => {
  const v = "  a\n    b\n\n  c";
  const c = apply(v, toggleComment({ value: v, start: 0, end: v.length }));
  assert.equal(c.value, "  // a\n  //   b\n\n  // c");
  const u = apply(c.value, toggleComment({ value: c.value, start: c.start, end: c.end }));
  assert.equal(u.value, v);
  assert.equal(toggleComment({ value: "\n\n", start: 0, end: 2 }), null);
  assert.equal(apply("//x", toggleComment({ value: "//x", start: 0, end: 0 })).value, "x");
});
test("édition : positions", () => {
  assert.deepEqual(positionOf("ab\ncd", 4), { line: 2, col: 2 });
  assert.equal(offsetOf("ab\ncd", 2, 2), 4);
  assert.equal(offsetOf("ab\ncd", 9, 1), 5);
  assert.equal(offsetOf("ab\ncd", 1, 99), 2);
});

test("Bridge : découverte (bureau, fragment, défaut) et retrait du jeton de l'URL", () => {
  assert.deepEqual(discoverBridge({ berkiosDesktop: { bridgeUrl: "http://127.0.0.1:5000/", bridgeToken: "t" } }), { url: "http://127.0.0.1:5000", token: "t", source: "desktop" });
  let replaced = null;
  const win = { location: { hash: "#bridgeToken=abc&bridge=http://localhost:3001", search: "", pathname: "/editor/index.html" }, history: { replaceState: (_s, _t, u) => { replaced = u; } } };
  assert.deepEqual(discoverBridge(win), { url: "http://localhost:3001", token: "abc", source: "url" });
  assert.equal(replaced, "/editor/index.html");
  assert.deepEqual(discoverBridge({ location: { hash: "", search: "" } }), { url: "http://127.0.0.1:3000", token: "", source: "default" });
});
test("Bridge : appels, erreurs typées, health", async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push([url, init?.headers?.authorization, init?.body]);
    if (url.endsWith("/health")) return { ok: true, json: async () => ({ capabilities: ["berkios-editor"], version: "1" }) };
    if (url.endsWith("/ok")) return { ok: true, json: async () => ({ a: 1 }) };
    if (url.endsWith("/refus")) return { ok: false, status: 403, json: async () => ({ error: "outside_root", message: "dehors" }) };
    if (url.endsWith("/vide")) return { ok: false, status: 500, json: async () => { throw new Error("pas du json"); } };
    throw new TypeError("fetch failed");
  };
  const c = new BridgeClient({ url: "http://b", token: "T", fetchImpl });
  assert.deepEqual(await c.call("/ok", { x: 1 }), { a: 1 });
  assert.deepEqual(seen[0], ["http://b/ok", "Bearer T", '{"x":1}']);
  await assert.rejects(c.call("/refus"), (e) => e instanceof BridgeError && e.status === 403 && e.code === "outside_root" && e.message === "dehors");
  await assert.rejects(c.call("/vide"), (e) => e.status === 500 && e.message === "Erreur 500");
  await assert.rejects(c.call("/reseau"), (e) => e.code === "unreachable");
  assert.deepEqual(await c.health(), { reachable: true, editor: true, version: "1" });
  assert.deepEqual(await new BridgeClient({ url: "http://b", token: "T", fetchImpl: async () => { throw new Error("x"); } }).health(), { reachable: false, editor: false });
});

test("MemoryStore : CRUD, arborescence, persistance, chemins refusés", async () => {
  const st = memStorage();
  const s = new MemoryStore("demo", { "berkios.project.json": "{}", "src/main.bk": "x" }, st).save();
  assert.deepEqual((await s.tree()).entries.map((e) => `${e.type}:${e.path}`), ["file:berkios.project.json", "dir:src", "file:src/main.bk"]);
  const w = await s.write("src/main.bk", "y");
  assert.equal(w.version, 2);
  await s.create("src/lib/a.bks", { content: "z" }); await s.create("docs", { kind: "dir" });
  await assert.rejects(s.create("docs", { kind: "dir" }), { code: "exists" });
  await s.rename("src/lib", "src/modules");
  assert.equal((await s.read("src/modules/a.bks")).content, "z");
  await s.remove("src/modules");
  await assert.rejects(s.read("src/modules/a.bks"), { code: "not_found" });
  for (const bad of ["../x", "/x", "C:\\x", "a//b", ""]) await assert.rejects(s.write(bad, "x"), { code: "invalid_path" }, bad);
  const back = MemoryStore.load("demo", st);
  assert.equal((await back.read("src/main.bk")).content, "y");
  assert.deepEqual(back.dirs.has("docs"), true);
  assert.deepEqual(MemoryStore.list(st), ["demo"]);
  back.destroy(); assert.equal(MemoryStore.load("demo", st), null);
  const full = new MemoryStore("x", {}, { setItem() { throw new Error("quota"); }, getItem: () => null });
  await assert.rejects(full.write("a", "b"), { code: "storage_full" });
});
test("BridgeStore : transmet racine, chemins et version attendue", async () => {
  const calls = [];
  const client = { call: async (route, body) => { calls.push([route, body]); return route.endsWith("/read") ? { content: "c", mtimeMs: 7 } : route.endsWith("/write") ? { mtimeMs: 8 } : { entries: [], truncated: false }; } };
  const s = new BridgeStore(client, "C:\\Projets\\outil");
  assert.equal(s.name, "outil");
  assert.deepEqual(await s.read("a.bk"), { content: "c", version: 7 });
  assert.deepEqual(await s.write("a.bk", "d", 7), { version: 8 });
  await s.write("a.bk", "e");
  await s.rename("a", "b");
  assert.deepEqual(calls[1][1], { root: "C:\\Projets\\outil", path: "a.bk", content: "d", expectedMtimeMs: 7 });
  assert.equal("expectedMtimeMs" in calls[2][1], false);
});

test("RealRunner : démarre, interroge jusqu'à la fin, distribue out/err", async () => {
  const script = [
    { events: [{ seq: 1, stream: "out", text: "a" }], cursor: 1, status: "running" },
    { events: [{ seq: 2, stream: "err", text: "E" }, { seq: 3, stream: "out", text: "b" }], cursor: 3, status: "exited", exitCode: 2, durationMs: 40 },
  ];
  const calls = [];
  const client = { call: async (route, body) => { calls.push([route, body]); if (route.endsWith("/start")) return { sessionId: "S" }; return script.shift(); } };
  const r = new RealRunner(client, "/p");
  const out = [], err = [];
  const res = await r.run({ args: ["x"], timeoutSec: 5 }, { onOut: (t) => out.push(t), onErr: (t) => err.push(t) });
  assert.deepEqual(res, { status: "exited", exitCode: 2, durationMs: 40 });
  assert.deepEqual([out, err], [["a", "b"], ["E"]]);
  assert.deepEqual(calls[0][1], { root: "/p", args: ["x"], timeoutSec: 5 });
  assert.equal(calls[2][1].cursor, 1);
  assert.equal(r.running, false);
});
test("RealRunner : session perdue, arrêt", async () => {
  const lost = { call: async (route) => { if (route.endsWith("/start")) return { sessionId: "S" }; const e = new BridgeError("x", { status: 404 }); throw e; } };
  assert.equal((await new RealRunner(lost, "/p").run()).status, "lost");
  const stops = [];
  const c = { call: async (route, b) => { if (route.endsWith("/start")) return { sessionId: "S" }; if (route.endsWith("/stop")) { stops.push(b); return {}; } await new Promise((x) => setTimeout(x, 2)); return { events: [], cursor: 0, status: "running" }; } };
  const r = new RealRunner(c, "/p");
  const p = r.run(); await new Promise((x) => setTimeout(x, 5));
  await r.stop(); assert.deepEqual(stops, [{ sessionId: "S" }]);
  c.call = async (route) => (route.endsWith("/poll") ? { events: [], cursor: 0, status: "killed", exitCode: null, durationMs: 1 } : {});
  assert.equal((await p).status, "killed");
});

import { shiftBreakpoints, breakpointsToObject, breakpointsFromObject, breakpointList } from "../src/core/breakpoints.js";
test("points d'arrêt : décalage à l'insertion et à la suppression de lignes", () => {
  assert.deepEqual([...shiftBreakpoints(new Set([3, 5, 9]), 5, 2)].sort((a, b) => a - b), [3, 5, 11]);     // 2 lignes ajoutées après la ligne 5
  assert.deepEqual([...shiftBreakpoints(new Set([3, 5, 9]), 4, -2)].sort((a, b) => a - b), [3, 7]);       // lignes 5-6 supprimées : le point de la ligne 5 disparaît, 9 → 7
  assert.deepEqual([...shiftBreakpoints(new Set([2]), 9, 1)], [2]);
  assert.deepEqual([...shiftBreakpoints(new Set([4]), 1, 0)], [4]);
  const m = breakpointsFromObject({ "a.bk": [3, 1, "x"], "b.bks": [], bad: "no" });
  assert.deepEqual(breakpointsToObject(m), { "a.bk": [1, 3] });
  assert.deepEqual(breakpointList(m), [{ file: "a.bk", line: 1 }, { file: "a.bk", line: 3 }]);
});

import { sortEntries } from "../src/ui/explorer.js";
test("explorateur : dossiers d'abord, puis fichiers, à chaque niveau", () => {
  const e = [{ path: "berkios.project.json", type: "file" }, { path: "README.md", type: "file" }, { path: "src", type: "dir" }, { path: "src/main.bk", type: "file" }, { path: "src/lib", type: "dir" }, { path: "src/lib/a.bks", type: "file" }, { path: "docs", type: "dir" }];
  assert.deepEqual(sortEntries(e).map((x) => x.path), ["docs", "src", "src/lib", "src/lib/a.bks", "src/main.bk", "berkios.project.json", "README.md"]);
});
