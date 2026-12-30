import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Stockage local simulé : account.ts doit fonctionner sans navigateur.
const memory = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) },
});

const account = await import("../src/account.ts");

function stubFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => { calls.push({ url: String(url), init }); return handler(String(url), init); }) as typeof fetch;
  return calls;
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

test("l’adresse du serveur est interne et pointe vers api.berkios.online", () => {
  assert.equal(account.DEFAULT_API_URL, "https://api.berkios.online");
  assert.equal(account.BERKIOS_API_URL, "https://api.berkios.online");
});

test("l’interface ne demande jamais l’adresse du serveur à l’utilisateur", () => {
  for (const file of ["../src/account-page.ts", "../src/welcome.ts", "../src/main.ts"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /account-api|Adresse du backend|berkios\.graphic\.api\.v1.*getItem/, `${file} expose encore l’adresse du backend`);
  }
  const page = readFileSync(new URL("../src/account-page.ts", import.meta.url), "utf8");
  assert.doesNotMatch(page, /api\.graphic\.berkios\.online|BERKIOS_API_URL/, "la page de compte ne doit pas afficher l’URL");
});

test("l’accueil ne propose plus le bouton Sources de données", () => {
  const welcome = readFileSync(new URL("../src/welcome.ts", import.meta.url), "utf8");
  assert.doesNotMatch(welcome, /Sources de donn|data-hm="sources"/);
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(main, /on\("rb-models", \(\) => showModelManager\(\)\)/, "le bouton Modèles n’ouvre que la gestion des modèles");
  assert.match(main, /on\("rb-control-center", \(\) => showDataSourceManager\(\)\)/, "le Centre de contrôle gère les connexions API");
});

test("la connexion envoie identifier + mot de passe au serveur interne et mémorise la session", async () => {
  memory.clear();
  const calls = stubFetch(() => json(200, { token: "tok-123", user: { email: "a@b.co", plan: "free" } }));
  const user = await account.login("  a@b.co ", "motdepasse-ok");
  assert.equal(user.email, "a@b.co");
  assert.equal(calls[0].url, "https://api.berkios.online/api/auth/login");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { identifier: "a@b.co", password: "motdepasse-ok" });
  assert.equal(account.sessionToken(), "tok-123");
  assert.equal(account.cachedAccount()?.email, "a@b.co");
});

test("l’inscription envoie e-mail, téléphone et mot de passe", async () => {
  memory.clear();
  const calls = stubFetch(() => json(200, { token: "t", user: { email: "n@b.co", plan: "free" } }));
  await account.register({ email: "n@b.co", phone: "+243 812 345 678", password: "0123456789" });
  assert.equal(calls[0].url, "https://api.berkios.online/api/auth/register");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { email: "n@b.co", phone: "+243 812 345 678", password: "0123456789" });
});

test("les erreurs réseau, serveur et client sont traduites sans exposer l’URL", async () => {
  memory.clear();
  stubFetch(() => { throw new TypeError("fetch failed"); });
  await assert.rejects(() => account.login("a", "b"), (e: any) => e.kind === "network" && !/berkios\.online/.test(e.message));
  stubFetch(() => json(500, { error: "boom" }));
  await assert.rejects(() => account.login("a", "b"), (e: any) => e.kind === "server");
  stubFetch(() => json(401, { error: "E-mail/téléphone ou mot de passe incorrect." }));
  await assert.rejects(() => account.login("a", "b"), (e: any) => e.kind === "client" && /incorrect/.test(e.message));
  stubFetch(() => json(409, { error: "Un compte existe déjà avec cet e-mail ou ce téléphone." }));
  await assert.rejects(() => account.register({ email: "a@b.co", phone: "+243812345678", password: "0123456789" }), (e: any) => e.status === 409);
});

test("une session expirée est signalée comme non autorisée", async () => {
  memory.clear(); account.setSession("vieux");
  const calls = stubFetch(() => json(401, { error: "Session absente ou expirée." }));
  await assert.rejects(() => account.fetchAccount(), (e: any) => e.kind === "unauthorized");
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer vieux");
});

test("la déconnexion efface la session même hors ligne", async () => {
  memory.clear(); account.setSession("tok"); account.cacheAccount({ email: "a@b.co", plan: "pro" });
  stubFetch(() => { throw new TypeError("offline"); });
  await account.logout();
  assert.equal(account.sessionToken(), ""); assert.equal(account.cachedAccount(), null);
});

test("l’ancienne adresse de backend saisie à la main est purgée", () => {
  memory.set("berkios.graphic.api.v1", "http://127.0.0.1:8787");
  account.purgeLegacyApiSetting();
  assert.equal(memory.has("berkios.graphic.api.v1"), false);
});

test("validations alignées sur le backend", () => {
  assert.equal(account.validEmail("a@b.co"), true); assert.equal(account.validEmail("a@b"), false);
  assert.equal(account.validPhone("+243 812 345 678"), true); assert.equal(account.validPhone("123"), false); assert.equal(account.validPhone("abc1234567"), false);
  assert.equal(account.passwordStrength("court").acceptable, false);
  assert.equal(account.passwordStrength("0123456789").acceptable, true);
  assert.ok(account.passwordStrength("Tr0ub4dor&3-horse-battery").score >= 3);
  assert.equal(account.passwordStrength("").score, 0);
  assert.equal(account.initials({ email: "jean.dupont@x.co" }), "JD"); assert.equal(account.initials(null), "?");
  assert.equal(account.planOf({ plan: "premium" }), "premium"); assert.equal(account.planOf({ plan: "autre" }), "free");
});

// ───────────── Paiement Mobile Money ─────────────
import { validMobileMoneyNumber, waitForPayment, fetchMaishaPay, startMobileMoneyPayment, AccountError as AccErr, type OnlinePaymentState } from "../src/account.ts";

test("numéro Mobile Money : formats acceptés et refusés", () => {
  assert.equal(validMobileMoneyNumber("243812345678"), true);
  assert.equal(validMobileMoneyNumber("+243 812 345 678"), true);
  assert.equal(validMobileMoneyNumber("0812"), false);
  assert.equal(validMobileMoneyNumber("abc"), false);
});

test("waitForPayment : s'arrête dès l'état final et ignore les pannes passagères", async () => {
  const states: (OnlinePaymentState | Error)[] = [{ status: "pending" }, new Error("réseau"), { status: "paid" }];
  let calls = 0; let ticks = 0;
  const r = await waitForPayment("REF", { check: async () => { const s = states[calls++]; if (s instanceof Error) throw s; return s; }, sleep: async () => {}, onTick: () => { ticks++; } });
  assert.equal(r.status, "paid"); assert.equal(calls, 3); assert.equal(ticks, 2);
});

test("waitForPayment : délai dépassé → reste en attente ; session expirée → erreur", async () => {
  const slow = await waitForPayment("REF", { check: async () => ({ status: "pending" }), sleep: async () => {}, intervalMs: 1000, timeoutMs: 3000 });
  assert.equal(slow.status, "pending");
  await assert.rejects(waitForPayment("REF", { check: async () => { throw new AccErr("unauthorized", "x", 401); }, sleep: async () => {} }), /x/);
});

test("fetchMaishaPay : null si désactivé ou serveur injoignable", async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({ providers: [{ id: "maishapay", label: "M", enabled: false }] }), { status: 200 })) as typeof fetch;
    assert.equal(await fetchMaishaPay(), null);
    globalThis.fetch = (async () => new Response(JSON.stringify({ providers: [{ id: "maishapay", label: "M", enabled: true, mode: "sandbox", operators: ["MPESA"] }] }), { status: 200 })) as typeof fetch;
    assert.equal((await fetchMaishaPay())?.mode, "sandbox");
    globalThis.fetch = (async () => { throw new Error("offline"); }) as typeof fetch;
    assert.equal(await fetchMaishaPay(), null);
  } finally { globalThis.fetch = realFetch; }
});

test("startMobileMoneyPayment n'envoie ni montant, ni clé, ni numéro : offre, identifiant du numéro enregistré, machine", async () => {
  const realFetch = globalThis.fetch; let sent: Record<string, unknown> = {};
  try {
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => { sent = JSON.parse(String(init?.body)); return new Response(JSON.stringify({ reference: "BKP-1", mode: "sandbox", amount: 48, message: "ok" }), { status: 201 }); }) as typeof fetch
    const r = await startMobileMoneyPayment({ plan: "pro", methodId: 7 });
    assert.equal(r.reference, "BKP-1");
    assert.deepEqual(Object.keys(sent).sort(), ["machineId", "methodId", "plan", "provider"]);
    assert.equal(sent.methodId, 7);
    assert.ok(!("phone" in sent) && !("operator" in sent) && !("amount" in sent));
  } finally { globalThis.fetch = realFetch; }
});

// ───────────── Numéros Mobile Money enregistrés ─────────────
import { addPaymentMethod, listPaymentMethods, operatorLabel, removePaymentMethod, setDefaultPaymentMethod } from "../src/account.ts";

test("numéros enregistrés : liste, ajout, suppression, défaut passent par les bonnes routes avec la session", async () => {
  memory.clear(); account.setSession("tok");
  const m = { id: 3, operator: "MPESA", label: "Mon M-Pesa", phoneMasked: "+243 ••• ••6551", isDefault: true };
  const calls = stubFetch(() => json(200, { ok: true, methods: [m], max: 5 }));
  const list = await listPaymentMethods();
  assert.equal(list.methods[0].phoneMasked, "+243 ••• ••6551"); assert.equal(list.max, 5);
  await addPaymentMethod({ operator: "MPESA", phone: " 0820586551 ", label: " Mon M-Pesa " });
  await setDefaultPaymentMethod(3);
  await removePaymentMethod(3);
  assert.deepEqual(calls.map((c) => [c.init.method, new URL(c.url).pathname]), [
    ["GET", "/api/payments/methods"], ["POST", "/api/payments/methods"], ["POST", "/api/payments/methods/default"], ["POST", "/api/payments/methods/delete"],
  ]);
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { operator: "MPESA", phone: "0820586551", label: "Mon M-Pesa" });
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer tok");
});

test("numéros enregistrés : réponse inattendue refusée, session expirée signalée", async () => {
  memory.clear(); account.setSession("tok");
  stubFetch(() => json(200, { ok: true }));
  await assert.rejects(listPaymentMethods(), /inattendue/);
  stubFetch(() => json(401, { error: "Session expirée." }));
  await assert.rejects(listPaymentMethods(), (e: unknown) => e instanceof AccErr && e.kind === "unauthorized");
});

test("libellés d'opérateur lisibles, inconnu conservé tel quel", () => {
  assert.equal(operatorLabel("MPESA"), "M-Pesa"); assert.equal(operatorLabel("orange"), "Orange Money"); assert.equal(operatorLabel("XYZ"), "XYZ");
});

test("l'écran du compte ne propose plus d'activation par code de licence", () => {
  const page = readFileSync(new URL("../src/account-page.ts", import.meta.url), "utf8");
  const logic = readFileSync(new URL("../src/account.ts", import.meta.url), "utf8");
  assert.doesNotMatch(page, /Activer une licence|Code de licence|ac-license|redeemLicense/);
  assert.doesNotMatch(logic, /redeemLicense|validLicenseCode|licenses\/redeem/);
});
