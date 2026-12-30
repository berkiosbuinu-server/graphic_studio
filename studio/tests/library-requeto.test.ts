// Bibliothèque « requeto » (libraries-repo/libraries/requeto.bkl) : validation, absence de conflit et comportement réel des macros (réseau simulé).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";

const readLib = (file: string) => JSON.parse(readFileSync(new URL(`../../libraries-repo/libraries/${file}`, import.meta.url), "utf8"));
const requeto = validateLibrary(readLib("requeto.bkl")).library!;
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

type Fetcher = (url: string) => Promise<string>;
async function run(lines: string | string[], opts: { init?: Record<string, string>; store?: Record<string, string>; request?: Fetcher } = {}) {
  setActiveLibraries([requeto], isBuiltin);
  const values = new Map<string, string>(Object.entries(opts.init ?? {}));
  const store = opts.store ?? {};
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
    store: (k, v) => { store[k] = v; },
    recall: (k) => store[k] ?? null,
    forget: (k) => { delete store[k]; },
    ...(opts.request ? { request: opts.request } : {}),
  };
  try {
    const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
    const started = runComponentScriptSource(`quand clic\n${body}`, "click", host) as { ok: boolean; error?: string; pending?: Promise<{ ok: boolean; error?: string }> };
    const result = started.pending ? await started.pending : started; // « requete » rend la main : la suite du script attend la réponse
    return { result, values, store };
  } finally { clearActiveLibraries(); }
}
const json = (o: unknown): Fetcher => async () => JSON.stringify(o);

test("la bibliothèque est valide, déclare exactement ses permissions et ne crée aucun conflit", () => {
  assert.equal(requeto.commands.length, 8);
  assert.deepEqual([...requeto.permissions].sort(), ["reseau", "stockage"]);
  assert.deepEqual(inferPermissions(requeto.commands.flatMap((c) => c.body)).sort(), ["reseau", "stockage"]);
  assert.deepEqual(setActiveLibraries([requeto], isBuiltin), []);
  clearActiveLibraries();
  for (const c of requeto.commands) assert.equal(c.names.length, 3, `${c.id} : fr, en, es`);
});

test("obtenir : GET, résultat dans la cible, interpolation {x:url}", async () => {
  const urls: string[] = [];
  const r = await run('obtenir "https://api.test/s?q={mot:url}" "$rep"', { init: { mot: "café & thé" }, request: async (u) => { urls.push(u); return "OK"; } });
  assert.equal(r.result.ok, true);
  assert.equal(r.values.get("$rep"), "OK");
  assert.deepEqual(urls, ["https://api.test/s?q=caf%C3%A9%20%26%20th%C3%A9"]);
});

test("l'adresse peut venir d'une $variable ou d'un composant (et pas seulement d'un texte)", async () => {
  const urls: string[] = [];
  const request: Fetcher = async (u) => { urls.push(u); return '{"a":5}'; };
  await run('obtenir "$u" "$r"', { init: { $u: "https://x.test/v" }, request });
  await run('obtenir "Champ_adresse" "$r"', { init: { Champ_adresse: "https://x.test/c" }, request });
  await run('obtenir-json "$u" "a" "$r"', { init: { $u: "https://x.test/j" }, request });
  await run('obtenir-formate "$u" "$r"', { init: { $u: "https://x.test/f" }, request });
  await run('obtenir-cache "$u" 60 "$r"', { init: { $u: "https://x.test/k" }, request });
  await run('obtenir "https://x.test/{$id}?q={mot:url}" "$r"', { init: { $id: "9", mot: "a b" }, request });
  assert.deepEqual(urls, ["https://x.test/v", "https://x.test/c", "https://x.test/j", "https://x.test/f", "https://x.test/k", "https://x.test/9?q=a%20b"]);
});

test("obtenir refuse toute adresse qui n'est pas http(s), sans lancer de requête", async () => {
  for (const bad of ["ftp://x.test/a", "file:///etc/passwd", "javascript:alert(1)", "pas une adresse", ""]) {
    let called = 0;
    const r = await run(`obtenir "${bad}" "$rep"`, { request: async () => { called++; return "x"; } });
    assert.equal(r.result.ok, false, bad);
    assert.match(r.result.error ?? "", /adresse http\(s\) invalide/, bad);
    assert.equal(called, 0, bad);
  }
});

test("une erreur réseau arrête le script avec le message de l'hôte", async () => {
  const r = await run(['obtenir "https://x.test" "$rep"', 'set "$apres" "jamais"'], { request: async () => { throw new Error("Hors ligne"); } });
  assert.equal(r.result.ok, false);
  assert.match(r.result.error ?? "", /Hors ligne/);
  assert.equal(r.values.has("$apres"), false);
});

test("obtenir-json lit chemins à points et indices de tableau", async () => {
  const data = { user: { name: "Ada", tags: ["a", "b"] }, items: [{ id: 7 }] };
  assert.equal((await run('obtenir-json "https://x.test" "user.name" "$n"', { request: json(data) })).values.get("$n"), "Ada");
  assert.equal((await run('obtenir-json "https://x.test" "items.0.id" "$n"', { request: json(data) })).values.get("$n"), "7");
  assert.equal((await run('obtenir-json "https://x.test" "user.tags.1" "$t"', { request: json(data) })).values.get("$t"), "b");
  assert.equal((await run('obtenir-json "https://x.test" "absent" "$t"', { request: json(data) })).values.get("$t"), "");
});

test("obtenir-formate : JSON indenté, autre texte inchangé", async () => {
  const pretty = (await run('obtenir-formate "https://x.test" "$r"', { request: json({ a: 1, b: [2] }) })).values.get("$r")!;
  assert.ok(pretty.includes("\n"), "indenté sur plusieurs lignes");
  assert.deepEqual(JSON.parse(pretty), { a: 1, b: [2] });
  assert.equal((await run('obtenir-formate "https://x.test" "$r"', { request: async () => "<html>pas du json</html>" })).values.get("$r"), "<html>pas du json</html>");
});

test("champ-ou : valeur par défaut seulement si le champ est absent ou null", async () => {
  const src = 'champ-ou "$rep" "nom" "inconnu" "$n"';
  assert.equal((await run(src, { init: { $rep: '{"nom":"Ada"}' } })).values.get("$n"), "Ada");
  assert.equal((await run(src, { init: { $rep: "{}" } })).values.get("$n"), "inconnu");
  assert.equal((await run(src, { init: { $rep: '{"nom":null}' } })).values.get("$n"), "inconnu");
  assert.equal((await run('champ-ou "$rep" "n" "9" "$n"', { init: { $rep: '{"n":0}' } })).values.get("$n"), "0");
  assert.equal((await run('champ-ou "$rep" "ok" "?" "$n"', { init: { $rep: '{"ok":false}' } })).values.get("$n"), "false");
  // Source qui n'est pas du JSON (page d'erreur HTML, texte) : valeur par défaut, aucune erreur, aucune ancienne valeur conservée.
  const notJson = await run(src, { init: { $rep: "<html>502 Bad Gateway</html>", $n: "ancienne" } });
  assert.equal(notJson.result.ok, true);
  assert.equal(notJson.values.get("$n"), "inconnu");
  assert.equal((await run(src, { init: { $rep: "" } })).values.get("$n"), "inconnu");
});

test("parametre-url : ? puis &, encodage du nom et de la valeur, répétable", async () => {
  const r = await run(['set "$u" "https://api.test/search"', 'parametre-url "$u" "q" "café & thé"', 'parametre-url "$u" "page" "2"', 'parametre-url "$u" "a b" "x=y"']);
  assert.equal(r.values.get("$u"), "https://api.test/search?q=caf%C3%A9%20%26%20th%C3%A9&page=2&a%20b=x%3Dy");
  const withQuery = await run(['set "$u" "https://api.test/s?x=1"', 'parametre-url "$u" "y" "2"']);
  assert.equal(withQuery.values.get("$u"), "https://api.test/s?x=1&y=2");
});

test("parametre-url : nom ou valeur vide = adresse inchangée (filtres facultatifs)", async () => {
  const r = await run(['set "$u" "https://api.test/s"', 'parametre-url "$u" "q" ""', 'parametre-url "$u" "" "x"', 'parametre-url "$u" "page" "2"', 'parametre-url "$u" "tri" "Vide"'], { init: { Vide: "" } });
  assert.equal(r.values.get("$u"), "https://api.test/s?page=2");
});

test("parametre-url lit la valeur dans une variable ou un composant", async () => {
  const r = await run(['set "$u" "https://api.test/s"', 'parametre-url "$u" "q" "Champ"'], { init: { Champ: "bonjour monde" } });
  assert.equal(r.values.get("$u"), "https://api.test/s?q=bonjour%20monde");
});

test("obtenir-cache : une seule requête dans la durée, nouvelle requête après expiration ou vider-cache", async () => {
  const store: Record<string, string> = {};
  let n = 0;
  const request: Fetcher = async () => `réponse ${++n}`;
  const url = "https://x.test/m?ville=Kinshasa";
  const call = (ttl: number) => run(`obtenir-cache "${url}" ${ttl} "$rep"`, { store, request });
  assert.equal((await call(60)).values.get("$rep"), "réponse 1");
  assert.equal((await call(60)).values.get("$rep"), "réponse 1");
  assert.equal(n, 1);
  store[`requeto:${url}:t`] = String(Math.floor(Date.now() / 1000) - 120); // la réponse mémorisée date de 2 minutes
  assert.equal((await call(60)).values.get("$rep"), "réponse 2");
  assert.equal((await call(60)).values.get("$rep"), "réponse 2");
  assert.equal(n, 2);
  await run(`vider-cache "${url}"`, { store });
  assert.deepEqual(Object.keys(store).filter((k) => k.startsWith("requeto:")), []);
  assert.equal((await call(60)).values.get("$rep"), "réponse 3");
});

test("obtenir-cache : une entrée par adresse (jamais la réponse d'une autre adresse) ; interpolation {x} ; durée 0 = pas de cache ; adresse invalide refusée", async () => {
  const store: Record<string, string> = {};
  const seen: string[] = [];
  const request: Fetcher = async (u) => { seen.push(u); return `corps de ${u}`; };
  const a = await run('obtenir-cache "https://x.test/a" 60 "$r"', { store, request });
  const b = await run('obtenir-cache "https://x.test/b" 60 "$r"', { store, request });
  assert.equal(a.values.get("$r"), "corps de https://x.test/a");
  assert.equal(b.values.get("$r"), "corps de https://x.test/b");
  const again = await run('obtenir-cache "https://x.test/a" 60 "$r"', { store, request });
  assert.equal(again.values.get("$r"), "corps de https://x.test/a");
  assert.deepEqual(seen, ["https://x.test/a", "https://x.test/b"]);
  const dyn = await run('obtenir-cache "https://x.test/u/{id}" 60 "$r"', { store, request, init: { id: "7" } });
  assert.equal(dyn.values.get("$r"), "corps de https://x.test/u/7");
  assert.ok("requeto:https://x.test/u/7" in store, "la clé utilise l'adresse interpolée");
  seen.length = 0;
  await run('obtenir-cache "https://x.test/z" 0 "$r"', { store, request });
  await run('obtenir-cache "https://x.test/z" 0 "$r"', { store, request });
  assert.equal(seen.length, 2);
  const bad = await run('obtenir-cache "gopher://x" 60 "$r"', { store, request });
  assert.equal(bad.result.ok, false);
  assert.equal(seen.length, 2);
});

test("age-cache : -1 sans entrée, 0 juste après la requête, puis l'âge réel", async () => {
  const store: Record<string, string> = {};
  const url = "https://x.test/age";
  const age = async () => (await run(`age-cache "${url}" "$a"`, { store })).values.get("$a");
  assert.equal(await age(), "-1");
  await run(`obtenir-cache "${url}" 60 "$r"`, { store, request: async () => "ok" });
  assert.ok(["0", "1"].includes((await age())!), "juste après la requête (±1 s si la seconde change)");
  store[`requeto:${url}:t`] = String(Math.floor(Date.now() / 1000) - 42);
  assert.ok(["42", "43"].includes((await age())!));
  await run(`vider-cache "${url}"`, { store });
  assert.equal(await age(), "-1");
});

test("noms anglais et espagnols équivalents ; forme qualifiée requeto.obtenir", async () => {
  const request = json({ a: 1 });
  assert.equal((await run('get-json "https://x.test" "a" "$r"', { request })).values.get("$r"), "1");
  assert.equal((await run('obtener-json "https://x.test" "a" "$r"', { request })).values.get("$r"), "1");
  assert.equal((await run('requeto.obtenir "https://x.test" "$r"', { request })).values.get("$r"), '{"a":1}');
});
