import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { extractTunnelUrl, TunnelManager } from "../emulateur/core/tunnel.ts";

test("tunnel : extrait l'URL publique de la sortie de cloudflared et d'OpenSSH", () => {
  const cloudflared = "INF Requesting new quick Tunnel on trycloudflare.com...\nINF |  https://calm-river-1234.trycloudflare.com   |\n";
  assert.equal(extractTunnelUrl(cloudflared), "https://calm-river-1234.trycloudflare.com");
  assert.equal(extractTunnelUrl("tunneled with tls termination, https://ab12cd34ef.lhr.life\n"), "https://ab12cd34ef.lhr.life");
});

test("tunnel : ignore les adresses d'API, les domaines inconnus et les imitations", () => {
  assert.equal(extractTunnelUrl('failed to request quick Tunnel: Post "https://api.trycloudflare.com/tunnel"'), null);
  assert.equal(extractTunnelUrl("voir https://example.com/aide et https://localhost.run/docs"), null);
  assert.equal(extractTunnelUrl("https://evil.com/a.trycloudflare.com"), null);
  assert.equal(extractTunnelUrl("https://calm.trycloudflare.com.evil.org"), null);
});

type Script = (child: any) => void;
function fakeSpawn(scripts: Record<string, Script>) {
  const killed: string[] = [];
  const spawnFn = ((command: string) => {
    const child: any = new EventEmitter();
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter(); child.killed = false;
    child.kill = () => { child.killed = true; killed.push(command); setImmediate(() => child.emit("close", 0)); };
    setImmediate(() => scripts[command]?.(child));
    return child;
  }) as any;
  return { spawnFn, killed };
}
const enoent = (child: any) => child.emit("error", Object.assign(new Error("spawn ENOENT"), { code: "ENOENT" }));
const noSleep = async () => undefined;

test("tunnel : utilise cloudflared quand il est installé", async () => {
  const { spawnFn, killed } = fakeSpawn({ cloudflared: (c) => c.stderr.emit("data", "INF https://demo-one.trycloudflare.com\n") });
  const tunnel = new TunnelManager({ port: () => 4000, spawnFn, probe: async () => true, sleep: noSleep });
  const info = await tunnel.start();
  assert.equal(info.url, "https://demo-one.trycloudflare.com"); assert.equal(info.verified, true); assert.match(info.provider, /Cloudflare/);
  assert.equal((await tunnel.start()).url, info.url, "un second appel réutilise le tunnel ouvert");
  tunnel.stop(); await new Promise((r) => setImmediate(r));
  assert.deepEqual(killed, ["cloudflared"]); assert.equal(tunnel.info, null);
});

test("tunnel : bascule sur OpenSSH quand cloudflared est absent", async () => {
  const { spawnFn } = fakeSpawn({ cloudflared: enoent, ssh: (c) => c.stdout.emit("data", "https://zz99.lhr.life tunneled\n") });
  const tunnel = new TunnelManager({ port: () => 4000, spawnFn, probe: async () => true, sleep: noSleep });
  const info = await tunnel.start();
  assert.equal(info.url, "https://zz99.lhr.life"); assert.match(info.provider, /localhost\.run/);
  tunnel.stop();
});

test("tunnel : explique quoi installer quand aucun outil n'est disponible", async () => {
  const { spawnFn } = fakeSpawn({ cloudflared: enoent, ssh: enoent });
  const tunnel = new TunnelManager({ port: () => 4000, spawnFn, probe: async () => true, sleep: noSleep });
  await assert.rejects(tunnel.start(), (e: Error) => /cloudflared/.test(e.message) && /n'est pas installé/.test(e.message));
  assert.equal(tunnel.info, null);
});

test("tunnel : un fournisseur muet est abandonné après le délai", async () => {
  const { spawnFn, killed } = fakeSpawn({ cloudflared: () => undefined, ssh: (c) => c.stdout.emit("data", "https://ok1.lhr.life\n") });
  const tunnel = new TunnelManager({ port: () => 4000, spawnFn, timeoutMs: 40, probe: async () => true, sleep: noSleep });
  assert.equal((await tunnel.start()).url, "https://ok1.lhr.life");
  assert.ok(killed.includes("cloudflared"));
  tunnel.stop();
});

test("tunnel : attend que l'URL réponde vraiment, sinon le signale", async () => {
  let calls = 0;
  const a = fakeSpawn({ cloudflared: (c) => c.stderr.emit("data", "https://slow-dns.trycloudflare.com\n") });
  const slow = new TunnelManager({ port: () => 1, spawnFn: a.spawnFn, probe: async () => ++calls >= 3, sleep: noSleep });
  assert.equal((await slow.start()).verified, true); assert.equal(calls, 3); slow.stop();

  const b = fakeSpawn({ cloudflared: (c) => c.stderr.emit("data", "https://dead-dns.trycloudflare.com\n") });
  const dead = new TunnelManager({ port: () => 1, spawnFn: b.spawnFn, probe: async () => false, sleep: noSleep, probeAttempts: 3 });
  assert.equal((await dead.start()).verified, false); dead.stop();
});

test("tunnel : BERKIOS_PUBLIC_URL évite de lancer un processus et refuse une valeur invalide", async () => {
  const { spawnFn, killed } = fakeSpawn({});
  const ok = new TunnelManager({ port: () => 1, publicUrl: "https://studio.exemple.org/", spawnFn, probe: async () => true, sleep: noSleep });
  const info = await ok.start();
  assert.equal(info.url, "https://studio.exemple.org"); assert.equal(info.provider, "personnalisé"); assert.deepEqual(killed, []);
  const bad = new TunnelManager({ port: () => 1, publicUrl: "pas-une-url", spawnFn });
  await assert.rejects(bad.start(), /BERKIOS_PUBLIC_URL/);
});
