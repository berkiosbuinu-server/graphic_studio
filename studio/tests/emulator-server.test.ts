import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { EventEmitter } from "node:events";
import { berkiosEmulatorPlugin } from "../emulateur/core/emulator-server.ts";

function createHarness(pluginOptions: Parameters<typeof berkiosEmulatorPlugin>[0] = {}) {
  const closers: Array<() => void> = [];
  let middleware: ((req: any, res: any, next: () => void) => void) | undefined;
  const vite = {
    middlewares: { use(fn: typeof middleware) { middleware = fn; } },
    httpServer: { address: () => ({ port: 5173 }), once: (_event: string, fn: () => void) => { closers.push(fn); } },
    transformIndexHtml: async (_url: string, html: string) => html
  };
  berkiosEmulatorPlugin(pluginOptions).configureServer(vite as any);
  async function request(method: string, url: string, payload?: unknown) {
    const req: any = Readable.from(payload === undefined ? [] : [Buffer.from(JSON.stringify(payload))]);
    req.method = method; req.url = url; req.headers = { host: "localhost:5173" }; req.socket = { encrypted: false };
    const chunks: Buffer[] = [];
    const res: any = { statusCode: 200, setHeader() {}, end(value = "") { chunks.push(Buffer.from(value)); } };
    await middleware!(req, res, () => { throw new Error("Unexpected middleware fall-through"); });
    return { status: res.statusCode, body: Buffer.concat(chunks).toString("utf8") };
  }
  return { request, close: () => closers.forEach((fn) => fn()) };
}

test("émulateur : crée une session LAN et retourne un jeton imprévisible", async () => {
  const { request } = createHarness();
  const result = await request("POST", "/__berkios/emulator/session", { project: { name: "Demo" } });
  assert.equal(result.status, 201);
  const data = JSON.parse(result.body);
  assert.match(data.token, /^[A-Za-z0-9_-]{32}$/);
  assert.match(data.url, /^http:\/\/.+:5173\/__berkios\/mobile\//);
});

test("émulateur : synchronise le projet et suit les appareils connectés", async () => {
  const { request } = createHarness();
  const created = await request("POST", "/__berkios/emulator/session", { project: { name: "Avant" } });
  const token = JSON.parse(created.body).token;
  assert.equal((await request("POST", `/__berkios/emulator/session/${token}/update`, { project: { name: "Après" } })).status, 200);
  const status = await request("GET", `/__berkios/emulator/session/${token}/status`);
  assert.equal(JSON.parse(status.body).version, 2);
  assert.equal((await request("POST", `/__berkios/emulator/session/${token}/device`, { id: "phone-1", name: "Android" })).status, 200);
  const devices = await request("GET", `/__berkios/emulator/session/${token}/devices`);
  assert.equal(JSON.parse(devices.body).devices[0].name, "Android");
});

test("émulateur : sert le lecteur BERKIOS et rejette un projet absent", async () => {
  const { request } = createHarness();
  assert.equal((await request("POST", "/__berkios/emulator/session", {})).status, 400);
  const created = await request("POST", "/__berkios/emulator/session", { project: { name: "Mobile" } });
  const token = JSON.parse(created.body).token;
  const page = await request("GET", `/__berkios/mobile/${token}`);
  assert.equal(page.status, 200);
  assert.match(page.body, /__BERKIOS_PLAYER__/);
  assert.match(page.body, /mobile-runtime\.ts/);
});

function fakeSpawn(script: (child: any) => void) {
  const killed: string[] = [];
  const spawnFn = ((command: string) => {
    const child: any = new EventEmitter();
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter(); child.killed = false;
    child.kill = () => { child.killed = true; killed.push(command); setImmediate(() => child.emit("close", 0)); };
    setImmediate(() => script(child));
    return child;
  }) as any;
  return { spawnFn, killed };
}

test("émulateur : sans mode précisé, le lien reste local (compatibilité)", async () => {
  const { request, close } = createHarness();
  try {
    const data = JSON.parse((await request("POST", "/__berkios/emulator/session", { project: { name: "Demo" } })).body);
    assert.equal(data.mode, "local"); assert.equal(data.url, data.localUrl);
  } finally { close(); }
});

test("émulateur : le mode Internet renvoie un lien HTTPS public valable depuis n'importe quel réseau", async () => {
  const { spawnFn, killed } = fakeSpawn((c) => c.stderr.emit("data", "INF https://phone-anywhere.trycloudflare.com\n"));
  const { request, close } = createHarness({ tunnel: { spawnFn, probe: async () => true, sleep: async () => undefined } });
  try {
    const created = await request("POST", "/__berkios/emulator/session", { project: { name: "Demo" }, mode: "internet" });
    assert.equal(created.status, 201);
    const data = JSON.parse(created.body);
    assert.equal(data.mode, "internet");
    assert.equal(data.url, `https://phone-anywhere.trycloudflare.com/__berkios/mobile/${data.token}`);
    assert.match(data.localUrl, /^http:\/\/.+:5173\/__berkios\/mobile\//);
    assert.equal(data.warning, undefined);
    // Arrêter la session referme l'accès public.
    assert.equal((await request("DELETE", `/__berkios/emulator/session/${data.token}`)).status, 200);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(killed, ["cloudflared"]);
    assert.equal((await request("GET", `/__berkios/emulator/session/${data.token}/status`)).status, 404);
  } finally { close(); }
});

test("émulateur : si aucun tunnel n'est possible, le lien local est fourni avec une explication", async () => {
  const enoent = (c: any) => c.emit("error", Object.assign(new Error("spawn ENOENT"), { code: "ENOENT" }));
  const { spawnFn } = fakeSpawn(enoent);
  const { request, close } = createHarness({ tunnel: { spawnFn, probe: async () => true, sleep: async () => undefined } });
  try {
    const created = await request("POST", "/__berkios/emulator/session", { project: { name: "Demo" }, mode: "internet" });
    assert.equal(created.status, 201);
    const data = JSON.parse(created.body);
    assert.equal(data.mode, "local"); assert.equal(data.url, data.localUrl);
    assert.match(data.warning, /cloudflared/); assert.match(data.warning, /réseau local/);
  } finally { close(); }
});
