// Bibliothèque « pdfreader » (libraries-repo/libraries/pdfreader.bkl) : validation, absence de conflit et comportement réel des macros.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";

const readLib = (file: string) => JSON.parse(readFileSync(new URL(`../../libraries-repo/libraries/${file}`, import.meta.url), "utf8"));
const pdf = validateLibrary(readLib("pdfreader.bkl")).library!;
const datetime = validateLibrary(readLib("datetime.bkl")).library!;
const systeme = validateLibrary(readLib("systeme.bkl")).library!;
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

function run(lines: string | string[], initial: Record<string, string> = {}, store: Record<string, string> = {}) {
  setActiveLibraries([pdf], isBuiltin);
  const values = new Map<string, string>(Object.entries(initial));
  const messages: string[] = [];
  const opened: string[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {},
    notify: (m) => { messages.push(m); },
    open: (t) => { opened.push(t); },
    store: (k, v) => { store[k] = v; },
    recall: (k) => store[k],
  };
  try {
    const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
    const result = runComponentScriptSource(`quand clic\n${body}`, "click", host);
    return { result, values, messages, opened, store };
  } finally { clearActiveLibraries(); }
}

test("la bibliothèque est valide, déclare exactement ses permissions et ne crée aucun conflit", () => {
  assert.equal(pdf.id, "pdfreader");
  assert.equal(pdf.commands.length, 20);
  assert.deepEqual([...pdf.permissions].sort(), ["stockage"]);
  assert.deepEqual(inferPermissions(pdf.commands.flatMap((c) => c.body)).sort(), ["stockage"]);
  assert.deepEqual(setActiveLibraries([pdf, datetime, systeme], isBuiltin), []);
  clearActiveLibraries();
  for (const c of pdf.commands) assert.equal(c.names.length, 4, `${c.id} : fr, en, es, sw`);
});

test("navigation : suivante, précédente, première, dernière restent entre 1 et le total", () => {
  assert.equal(run('pdf-page-suivante "p" "t"', { p: "3", t: "12" }).values.get("p"), "4");
  assert.equal(run('pdf-page-suivante "p" "t"', { p: "12", t: "12" }).values.get("p"), "12");
  assert.equal(run('pdf-page-suivante "p" "t"', { p: "", t: "5" }).values.get("p"), "1");
  assert.equal(run('pdf-page-precedente "p"', { p: "3" }).values.get("p"), "2");
  assert.equal(run('pdf-page-precedente "p"', { p: "1" }).values.get("p"), "1");
  assert.equal(run('pdf-premiere-page "p"', { p: "9" }).values.get("p"), "1");
  assert.equal(run('pdf-derniere-page "p" "t"', { p: "2", t: "12" }).values.get("p"), "12");
});

test("total inconnu : message d'erreur clair, page inchangée", () => {
  const r = run('pdf-page-suivante "p" "t"', { p: "3", t: "" });
  assert.equal(r.result.ok, false);
  assert.match(String((r.result as any).error ?? (r.result as any).message ?? JSON.stringify(r.result)), /Nombre de pages inconnu/);
  assert.equal(r.values.get("p"), "3");
});

test("aller-page : numéro borné, décimales ignorées", () => {
  assert.equal(run('pdf-aller-page "p" "t" "n"', { p: "1", t: "12", n: "7" }).values.get("p"), "7");
  assert.equal(run('pdf-aller-page "p" "t" "n"', { p: "1", t: "12", n: "99" }).values.get("p"), "12");
  assert.equal(run('pdf-aller-page "p" "t" "n"', { p: "5", t: "12", n: "-4" }).values.get("p"), "1");
  assert.equal(run('pdf-aller-page "p" "t" "n"', { p: "5", t: "12", n: "7.9" }).values.get("p"), "7");
  assert.equal(run('pdf-aller-page "p" "t" 3', { p: "5", t: "12" }).values.get("p"), "3");
});

test("progression, repère, pages et temps restants", () => {
  assert.equal(run('pdf-progression "p" "t" "$r"', { p: "3", t: "12" }).values.get("$r"), "25");
  assert.equal(run('pdf-progression "p" "t" "$r"', { p: "12", t: "12" }).values.get("$r"), "100");
  assert.equal(run('pdf-progression "p" "t" "$r"', { p: "20", t: "12" }).values.get("$r"), "100");
  assert.equal(run('pdf-page-sur "p" "t" "$r"', { p: "3", t: "12" }).values.get("$r"), "3 / 12");
  assert.equal(run('pdf-pages-restantes "p" "t" "$r"', { p: "3", t: "12" }).values.get("$r"), "9");
  assert.equal(run('pdf-pages-restantes "p" "t" "$r"', { p: "15", t: "12" }).values.get("$r"), "0");
  assert.equal(run('pdf-temps-restant "p" "t" 2.5 "$r"', { p: "2", t: "12" }).values.get("$r"), "25");
  assert.equal(run('pdf-temps-restant "p" "t" 1.5 "$r"', { p: "2", t: "5" }).values.get("$r"), "5");
});

test("mémoriser / reprendre : la page survit, page 1 par défaut", () => {
  const store: Record<string, string> = {};
  run('pdf-memoriser "pdf-manuel" "p"', { p: "8" }, store);
  assert.equal(store["pdf-manuel"], "8");
  assert.equal(run('pdf-reprendre "pdf-manuel" "p"', { p: "" }, store).values.get("p"), "8");
  assert.equal(run('pdf-reprendre "pdf-autre" "p"', { p: "" }, store).values.get("p"), "1");
});

test("signets : ajout sans doublon et trié, retrait, présence, nombre", () => {
  const add = (s: string, page: string) => run('pdf-signet-ajouter "s" "p"', { s, p: page }).values.get("s");
  assert.equal(add("", "7"), "7");
  assert.equal(add("7", "3"), "3, 7");
  assert.equal(add("3, 7", "7"), "3, 7");
  assert.equal(add("3, 7", "12"), "3, 7, 12");
  assert.equal(run('pdf-signet-retirer "s" "p"', { s: "3, 7, 12", p: "7" }).values.get("s"), "3, 12");
  assert.equal(run('pdf-signet-existe "s" "p" "$r"', { s: "3, 7", p: "7" }).values.get("$r"), "true");
  assert.equal(run('pdf-signet-existe "s" "p" "$r"', { s: "3, 7", p: "8" }).values.get("$r"), "false");
  assert.equal(run('pdf-signets-nombre "s" "$r"', { s: "3, 7, 12" }).values.get("$r"), "3");
});

test("est-pdf reconnaît l'extension sans tenir compte des majuscules", () => {
  assert.equal(run('pdf-est-pdf "n" "$r"', { n: "Manuel.PDF" }).values.get("$r"), "true");
  assert.equal(run('pdf-est-pdf "n" "$r"', { n: "notes.txt" }).values.get("$r"), "false");
});

test("ouvrir-lien : n'ouvre qu'une adresse http(s) écrite dans le script et qui désigne un .pdf", () => {
  assert.deepEqual(run('pdf-ouvrir-lien "https://exemple.org/guide.pdf"').opened, ["https://exemple.org/guide.pdf"]);
  assert.deepEqual(run('pdf-ouvrir-lien "https://exemple.org/GUIDE.PDF"').opened, ["https://exemple.org/GUIDE.PDF"]);
  for (const bad of ["guide.pdf", "https://exemple.org/page.html", "javascript:alert(1)", "ftp://exemple.org/a.pdf"]) {
    const r = run(`pdf-ouvrir-lien "${bad}"`);
    assert.equal(r.result.ok, false, bad);
    assert.deepEqual(r.opened, [], bad);
  }
});

test("citation : extrait, document et page assemblés ; extrait vide refusé", () => {
  assert.equal(run('pdf-citation "c" "d" "p" "e"', { c: "", d: "Guide", p: "4", e: "Bonjour" }).values.get("c"), "« Bonjour » — Guide, p. 4");
  assert.equal(run('pdf-citation "c" "d" "p" "e"', { c: "", d: "Guide", p: "4", e: "" }).result.ok, false);
});

test("zoom : pas de 25, bornes 25 à 400, 100 si vide", () => {
  assert.equal(run('pdf-zoom-avant "z"', { z: "100" }).values.get("z"), "125");
  assert.equal(run('pdf-zoom-avant "z"', { z: "" }).values.get("z"), "125");
  assert.equal(run('pdf-zoom-avant "z"', { z: "400" }).values.get("z"), "400");
  assert.equal(run('pdf-zoom-arriere "z"', { z: "100" }).values.get("z"), "75");
  assert.equal(run('pdf-zoom-arriere "z"', { z: "25" }).values.get("z"), "25");
});

test("les noms existent en français, anglais, espagnol et swahili, ainsi que la forme qualifiée", () => {
  assert.equal(run('pdf-next-page "p" "t"', { p: "1", t: "3" }).values.get("p"), "2");
  assert.equal(run('pdf-pagina-siguiente "p" "t"', { p: "1", t: "3" }).values.get("p"), "2");
  assert.equal(run('pdf-ukurasa-unaofuata "p" "t"', { p: "1", t: "3" }).values.get("p"), "2");
  assert.equal(run('pdfreader.pdf-page-suivante "p" "t"', { p: "1", t: "3" }).values.get("p"), "2");
});

// ───── exemples 03 et 04 : exécution réelle des scripts ─────
import { parseProject } from "../src/model/project.ts";

function openExample(file: string) {
  const project: any = (parseProject(JSON.parse(readFileSync(new URL(`../../examples/Library/${file}`, import.meta.url), "utf8"))) as any).project;
  setActiveLibraries(project.libraries, isBuiltin);
  const values = new Map<string, string>(project.widgets.filter((w: any) => w.type === "input").map((w: any) => [w.id, ""]));
  const store: Record<string, string> = {};
  const copied: string[] = [];
  const downloads: Array<[string, string]> = [];
  const opened: string[] = [];
  const host: ScriptHost = {
    has: (r) => r.startsWith("$") || values.has(r), get: (r) => values.get(r) ?? "", set: (r, v) => { values.set(r, v); },
    visibility: () => {}, notify: () => {}, open: (t) => { opened.push(t); },
    store: (k, v) => { store[k] = v; }, recall: (k) => store[k], clipboard: async (t) => { copied.push(t); },
    download: (n: string, c: string) => { downloads.push([n, c]); },
  } as ScriptHost;
  const press = (id: string, event: "click" | "load" = "click") => runComponentScriptSource(project.widgets.find((w: any) => w.id === id).script.source, event, host);
  return { values, store, copied, downloads, opened, press };
}

test("exemple 03 : navigation, progression, signets, mémorisation puis reprise", () => {
  const app = openExample("pdfreader/03-liseuse-pdf.berkios.json");
  try {
    assert.equal(app.press("titre", "load").ok, true);
    assert.equal(app.values.get("total"), "12");
    assert.equal(app.values.get("page"), "1");
    assert.equal(app.values.get("repere"), "1 / 12");
    for (let i = 0; i < 3; i++) assert.equal(app.press("suivante").ok, true);
    assert.equal(app.values.get("page"), "4");
    assert.equal(app.values.get("progression"), "33");
    assert.equal(app.values.get("restantes"), "8");
    assert.equal(app.press("precedente").ok, true);
    assert.equal(app.values.get("repere"), "3 / 12");
    app.press("signetplus"); app.values.set("page", "9"); app.press("signetplus"); app.values.set("page", "3"); app.press("signetplus");
    assert.equal(app.values.get("signets"), "3, 9");
    assert.equal(app.values.get("nbsignets"), "2");
    app.values.set("page", "7"); app.press("memoriser"); app.values.set("page", "1");
    app.press("reprendre"); assert.equal(app.values.get("page"), "7");
    app.values.set("aller", "50"); app.press("allerbtn"); assert.equal(app.values.get("page"), "12");
    app.press("derniere"); assert.equal(app.values.get("progression"), "100");
    app.press("zplus"); app.press("zplus"); assert.equal(app.values.get("zoom"), "150");
    app.press("zmoins"); assert.equal(app.values.get("zoom"), "125");
    app.values.set("document", "Guide.PDF"); app.press("verifier"); assert.equal(app.values.get("estpdf"), "true");
    app.press("ouvrir"); assert.equal(app.opened.length, 1); assert.match(app.opened[0], /^https:\/\/.+\.pdf$/);
  } finally { clearActiveLibraries(); }
});

test("exemple 04 : temps restant, citation, copie et export", async () => {
  const app = openExample("pdfreader/04-fiche-lecture-pdf.berkios.json");
  try {
    assert.equal(app.press("titre", "load").ok, true);
    assert.equal(app.values.get("total"), "40");
    assert.equal(app.values.get("minutes"), "2");
    app.values.set("page", "10"); assert.equal(app.press("calculer").ok, true);
    assert.equal(app.values.get("restant"), "60");
    assert.equal(app.values.get("heures"), "01:00:00");
    app.values.set("document", "Guide"); app.values.set("extrait", "Bonjour");
    assert.equal(app.press("citer").ok, true);
    assert.equal(app.values.get("citation"), "« Bonjour » — Guide, p. 10");
    await app.press("copier"); assert.deepEqual(app.copied, ["« Bonjour » — Guide, p. 10"]);
    app.press("exporter"); assert.deepEqual(app.downloads, [["citation-pdf.txt", "« Bonjour » — Guide, p. 10"]]);
    app.press("memoriser"); assert.equal(app.store["fiche-pdf"], "10");
  } finally { clearActiveLibraries(); }
});
