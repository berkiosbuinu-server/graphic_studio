// Bibliothèque « fichiers » (libraries-repo/libraries/fichiers.bkl) : validation, absence de conflit et comportement réel des macros.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";

const libDir = new URL("../../libraries-repo/libraries/", import.meta.url);
const readLib = (file: string) => validateLibrary(JSON.parse(readFileSync(new URL(file, libDir), "utf8"))).library!;
const fichiers = readLib("fichiers.bkl");
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

type Store = Record<string, string>;
function run(lines: string | string[], init: Record<string, string> = {}, store: Store = {}) {
  setActiveLibraries([fichiers], isBuiltin);
  const values = new Map<string, string>(Object.entries(init));
  const downloads: [string, string][] = [];
  const host = {
    has: (r: string) => r.startsWith("$") || values.has(r), get: (r: string) => values.get(r) ?? "", set: (r: string, v: string) => { values.set(r, v); },
    visibility() {}, notify() {}, open() {},
    store: (k: string, v: string) => { store[k] = v; }, recall: (k: string) => (k in store ? store[k] : null), forget: (k: string) => { delete store[k]; },
    download: (n: string, c: string) => { downloads.push([n, c]); },
  } as unknown as ScriptHost;
  try {
    const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
    const result = runComponentScriptSource(`quand clic\n${body}`, "click", host);
    return { ok: result.ok, error: result.error ?? "", values, store, downloads, get: (k: string) => values.get(k) };
  } finally { clearActiveLibraries(); }
}
const val = (line: string, init: Record<string, string> = {}, out = "$r") => { const r = run(line, init); assert.equal(r.ok, true, `${line} → ${r.error}`); return r.get(out); };

test("la bibliothèque est valide, déclare exactement ses permissions et ne crée aucun conflit", () => {
  assert.equal(fichiers.commands.length, 35);
  assert.deepEqual([...fichiers.permissions].sort(), ["fichiers", "stockage"]);
  assert.deepEqual(inferPermissions(fichiers.commands.flatMap((c) => c.body)).sort(), ["fichiers", "stockage"]);
  const all = readdirSync(libDir).filter((f) => f.endsWith(".bkl")).map(readLib);
  // Exceptions documentées : Randomy définit « random » comme Python, et numLib garde les noms NumPy (sum, min, abs, round…) déjà pris
  // par des commandes intégrées (usage : randomy.random, numlib.sum ou l'alias np_sum).
  assert.deepEqual(setActiveLibraries(all, isBuiltin).filter((note) => !note.startsWith("« random » (randomy)") && !note.includes("numlib")), []);
  clearActiveLibraries();
  for (const c of fichiers.commands) { assert.equal(c.names.length, 2, `${c.id} : fr + en`); assert.ok(c.body.length <= 40); }
});


test("les macros de bibliothèque peuvent être imbriquées après si et dans les boucles", () => {
  const conditional = run('si "$go" = "true" alors nom-fichier-sur "Rapport:2026?.csv" "$resultat"', { "$go": "true" });
  assert.equal(conditional.ok, true, conditional.error);
  assert.equal(conditional.get("$resultat"), "Rapport-2026-.csv");

  const skipped = run('si "$go" = "false" alors nom-fichier-sur "Rapport:2026?.csv" "$resultat"', { "$go": "true" });
  assert.equal(skipped.ok, true, skipped.error);
  assert.equal(skipped.get("$resultat"), undefined);

  const each = run('pour-chaque "$element" dans "premier.txt,deuxieme?.txt" alors nom-fichier-sur "$element" "$resultat"');
  assert.equal(each.ok, true, each.error);
  assert.equal(each.get("$resultat"), "deuxieme-.txt");

  const repeat = run('repeter 2 fois nom-fichier-sur "rapport?.txt" "$resultat"');
  assert.equal(repeat.ok, true, repeat.error);
  assert.equal(repeat.get("$resultat"), "rapport-.txt");
});

test("les macros fichiers sur disque délèguent aux opérations natives sécurisées", async () => {
  setActiveLibraries([fichiers], isBuiltin);
  const values = new Map<string, string>();
  const writes: Array<[string, string]> = [];
  const host = {
    has: (r: string) => r.startsWith("$") || values.has(r),
    get: (r: string) => values.get(r) ?? "",
    set: (r: string, v: string) => { values.set(r, v); },
    visibility() {}, notify() {}, open() {},
    workspaceReadFile: async (path: string) => ["existant.txt", "compteur.txt"].includes(path) ? "contenu déjà présent" : Promise.reject(new Error("introuvable")),
    workspaceWriteFile: async (path: string, content: string) => { writes.push([path, content]); },
    workspaceListFolder: async () => "existant.txt",
    workspaceCreateFolder: async () => {},
    workspaceDeleteFolder: async () => {},
  } as unknown as ScriptHost;
  try {
    const read = runComponentScriptSource('quand clic\n  fichier-lire-disque "existant.txt" "$contenu"', "click", host);
    assert.equal(read.ok, true, read.error);
    await (read as unknown as { pending?: Promise<unknown> }).pending;
    assert.equal(values.get("$contenu"), "contenu déjà présent");

    const write = runComponentScriptSource('quand clic\n  fichier-ecrire-disque "rapports/sortie.txt" "nouveau texte"', "click", host);
    assert.equal(write.ok, true, write.error);
    await (write as unknown as { pending?: Promise<unknown> }).pending;
    assert.deepEqual(writes, [["rapports/sortie.txt", "nouveau texte"]]);

    values.set("$i", "0");
    const whileRun = runComponentScriptSource('quand clic\n  pendant-que "$i" = "0" alors fichier-lire-disque "compteur.txt" "$i"', "click", host);
    assert.equal(whileRun.ok, true, whileRun.error);
    await (whileRun as unknown as { pending?: Promise<unknown> }).pending;
    assert.equal(values.get("$i"), "contenu déjà présent", "la macro imbriquée a été exécutée dans pendant-que");

    let deleted = "";
    const deletionHost = { ...host, workspaceDeleteFolder: async (path: string) => { deleted = path; } } as unknown as ScriptHost;
    const deletion = runComponentScriptSource('quand clic\n  dossier-supprimer-disque "archives/ancien"', "click", deletionHost);
    assert.equal(deletion.ok, true, deletion.error);
    await (deletion as unknown as { pending?: Promise<unknown> }).pending;
    assert.equal(deleted, "archives/ancien");
  } finally { clearActiveLibraries(); }
});

test("nom-fichier-sur remplace les caractères interdits et garde les accents", () => {
  assert.equal(val('nom-fichier-sur "Rapport: ventes/2026?.csv" "$r"'), "Rapport- ventes-2026-.csv");
  assert.equal(val('nom-fichier-sur "x<y>z|w*q" "$r"'), "x-y-z-w-q");
  assert.equal(val('nom-fichier-sur "n" "$r"', { n: "a\\b" }), "a-b");
  assert.equal(val('nom-fichier-sur "a..b" "$r"'), "a-b");
  assert.equal(val('nom-fichier-sur "a(1),b;c&d#e%f@g!h+i=j[k]l{m}n$o^p~q`r" "$r"'), "a-1--b-c-d-e-f-g-h-i-j-k-l-m-n-o-p-q-r");
  assert.equal(val('nom-fichier-sur "Rapport été.txt" "$r"'), "Rapport été.txt");
  assert.equal(val('nom-fichier-sur "n" "$r"', { n: "" }), "sans-nom");
  assert.equal(val('nom-fichier-sur "   " "$r"'), "sans-nom");
});

test("nom-fichier-valide suit exactement la règle de la création de fichier", () => {
  const v = (name: string) => val('nom-fichier-valide "n" "$r"', { n: name });
  for (const ok of ["rapport.txt", "Rapport été.csv", "a-b_c.json", "x".repeat(80) + ".txt", "a.b.txt"]) assert.equal(v(ok), "true", ok);
  for (const bad of ["rapport", "a/b.txt", "a:b.txt", "a..b.txt", "x".repeat(81) + ".txt", "a.motlong", "é€.txt", "a,b.txt", ""]) assert.equal(v(bad), "false", bad);
  assert.equal(val('nom-fichier-valide "n" "$r"', { n: val('nom-fichier-sur "Rapport: ventes/2026?.csv" "$r"') }), "true");
});

test("nom-fichier-horodate et nom-fichier-numero", () => {
  const h = val('nom-fichier-horodate "rapport" "csv" "$r"')!;
  assert.match(h, /^rapport_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.csv$/);
  assert.equal(val('nom-fichier-valide "n" "$r"', { n: h }), "true");
  assert.equal(val('nom-fichier-numero "facture" 7 "pdf" "$r"'), "facture-007.pdf");
  assert.equal(val('nom-fichier-numero "facture" "12.9" "pdf" "$r"'), "facture-012.pdf");
  assert.equal(val('nom-fichier-numero "facture" 1234 "pdf" "$r"'), "facture-1234.pdf");
});

test("extension-fichier et changer-extension", () => {
  const e = (n: string) => val('extension-fichier "n" "$r"', { n });
  assert.equal(e("Photo.JPG"), "jpg"); assert.equal(e("readme"), ""); assert.equal(e("a.tar.gz"), "gz"); assert.equal(e("fin."), ""); assert.equal(e("mon fichier.Txt"), "txt");
  const c = (n: string, x: string) => val('changer-extension "n" "x" "$r"', { n, x });
  assert.equal(c("rapport.txt", "csv"), "rapport.csv"); assert.equal(c("rapport", "csv"), "rapport.csv");
  assert.equal(c("a.tar.gz", "zip"), "a.tar.zip"); assert.equal(c("Mon Fichier.docx", "pdf"), "Mon Fichier.pdf");
});

test("chemin-joindre, chemin-nom et chemin-dossier", () => {
  const j = (a: string, b: string) => val('chemin-joindre "a" "b" "$r"', { a, b });
  assert.equal(j("Rapports", "2026"), "Rapports/2026"); assert.equal(j("Rapports/", "/2026"), "Rapports/2026");
  assert.equal(j("", "x.txt"), "x.txt"); assert.equal(j("a", ""), "a"); assert.equal(j("a\\b", "c"), "a/b/c"); assert.equal(j("a//", "//b"), "a/b");
  const n = (p: string) => val('chemin-nom "p" "$r"', { p }); const d = (p: string) => val('chemin-dossier "p" "$r"', { p });
  assert.equal(n("a/b/c.txt"), "c.txt"); assert.equal(n("c.txt"), "c.txt"); assert.equal(n("a\\b\\c"), "c");
  assert.equal(d("a/b/c.txt"), "a/b"); assert.equal(d("c.txt"), ""); assert.equal(d("a/c"), "a");
});

test("fichier-creer : nom assaini, extension par défaut, contenu transmis", () => {
  let r = run('fichier-creer "Rapport: 1.csv" "src"', { src: "a;b" });
  assert.equal(r.ok, true, r.error); assert.deepEqual(r.downloads, [["Rapport- 1.csv", "a;b"]]);
  r = run('fichier-creer "notes" "src"', { src: "x" }); assert.deepEqual(r.downloads, [["notes.txt", "x"]]);
  r = run('fichier-creer "../x.txt" "src"', { src: "x" }); assert.deepEqual(r.downloads, [["--x.txt", "x"]], "pas de sortie du dossier");
  r = run('fichier-creer "" "src"', { src: "x" }); assert.deepEqual(r.downloads, [["sans-nom.txt", "x"]]);
  r = run('fichier-creer "été€.txt" "src"', { src: "x" }); assert.equal(r.ok, false); assert.match(r.error, /Nom de fichier invalide/); assert.deepEqual(r.downloads, []);
  r = run(`fichier-creer "${"x".repeat(81)}.txt" "src"`, { src: "x" }); assert.equal(r.ok, false);
  r = run('fichier-creer-vide "vide.log"'); assert.deepEqual(r.downloads, [["vide.log", ""]]);
  r = run('fichier-creer-horodate "journal" "csv" "src"', { src: "1;2" });
  assert.equal(r.downloads.length, 1); assert.match(r.downloads[0][0], /^journal_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.csv$/); assert.equal(r.downloads[0][1], "1;2");
});

// ───── espace de fichiers de l'application : scénario complet sur un stockage persistant partagé ─────
const fail = (store: Store, line: string, re: RegExp, init: Record<string, string> = {}) => { const r = run(line, init, store); assert.equal(r.ok, false, `${line} aurait dû échouer`); assert.match(r.error, re, line); };
const okRun = (store: Store, line: string, init: Record<string, string> = {}) => { const r = run(line, init, store); assert.equal(r.ok, true, `${line} → ${r.error}`); return r; };
const list = (store: Store, path: string) => okRun(store, `dossier-lister "${path}" "$l"`).get("$l");

test("dossiers : création, parent obligatoire, doublons, casse, chemins invalides", () => {
  const s: Store = {};
  okRun(s, 'dossier-creer "Rapports"'); okRun(s, 'dossier-creer "Rapports/2026"');
  fail(s, 'dossier-creer "A/B"', /parent n'existe pas/);
  fail(s, 'dossier-creer "Rapports"', /porte déjà ce nom/); fail(s, 'dossier-creer "rapports"', /porte déjà ce nom/);
  for (const bad of ["../x", "/abs", "a//b", "a/./b", "a/b/", "C:/x", "x?", "a/../b", "a..b"]) fail(s, `dossier-creer "${bad}"`, /Chemin invalide/);
  assert.equal(list(s, "/"), "Rapports/"); assert.equal(list(s, "Rapports"), "2026/");
  assert.equal(okRun(s, 'dossier-existe "p" "$r"', { p: "Rapports/2026" }).get("$r"), "true");
  assert.equal(okRun(s, 'dossier-existe "/" "$r"').get("$r"), "true");
  for (const p of ["Nope", "../x", "Rapports/2027"]) assert.equal(okRun(s, 'dossier-existe "p" "$r"', { p }).get("$r"), "false", p);
});

test("fichiers : écrire, lire, taille, remplacer, insensible à la casse, persistant après redémarrage", () => {
  let s: Store = {};
  okRun(s, 'dossier-creer "Rapports"'); okRun(s, 'dossier-creer "Rapports/2026"');
  okRun(s, 'fichier-ecrire "Rapports/2026/ventes.csv" "src"', { src: "a;b" }); okRun(s, 'fichier-ecrire "notes.txt" "src"', { src: "bonjour" });
  fail(s, 'fichier-ecrire "Inconnu/x.txt" "src"', /parent n'existe pas/, { src: "x" });
  fail(s, 'fichier-ecrire "Rapports" "src"', /dossier porte déjà/, { src: "x" });
  assert.equal(list(s, "/"), "Rapports/, notes.txt"); assert.equal(list(s, "Rapports/2026"), "ventes.csv");
  s = JSON.parse(JSON.stringify(s)); // redémarrage de l'application : seul le stockage persiste
  assert.equal(okRun(s, 'fichier-lire "Rapports/2026/ventes.csv" "$r"').get("$r"), "a;b");
  assert.equal(okRun(s, 'fichier-lire "RAPPORTS/2026/VENTES.CSV" "$r"').get("$r"), "a;b");
  assert.equal(okRun(s, 'fichier-taille "Rapports/2026/ventes.csv" "$r"').get("$r"), "3");
  fail(s, 'fichier-lire "Rapports/2026/nope.csv" "$r"', /Fichier introuvable/); fail(s, 'fichier-lire "Rapports" "$r"', /Fichier introuvable/);
  okRun(s, 'fichier-ecrire "notes.txt" "src"', { src: "salut" });
  assert.equal(okRun(s, 'fichier-lire "notes.txt" "$r"').get("$r"), "salut"); assert.equal(list(s, "/"), "Rapports/, notes.txt", "pas de doublon dans l'index");
  const ex = (p: string) => okRun(s, 'fichier-existe "p" "$r"', { p }).get("$r");
  assert.equal(ex("notes.txt"), "true"); assert.equal(ex("Notes.TXT"), "true"); assert.equal(ex("nope.txt"), "false"); assert.equal(ex("Rapports"), "false"); assert.equal(ex("../x"), "false");
  assert.equal(okRun(s, 'dossier-existe "p" "$r"', { p: "notes.txt" }).get("$r"), "false");
});

test("fichier-ajouter : création, séparateur facultatif, pas de doublon d'index", () => {
  const s: Store = {};
  okRun(s, 'dossier-creer "Logs"');
  okRun(s, 'fichier-ajouter "Logs/j.txt" "un"'); assert.equal(okRun(s, 'fichier-lire "Logs/j.txt" "$r"').get("$r"), "un");
  okRun(s, 'fichier-ajouter "Logs/j.txt" "deux" " | "'); okRun(s, 'fichier-ajouter "Logs/j.txt" "trois"');
  assert.equal(okRun(s, 'fichier-lire "Logs/j.txt" "$r"').get("$r"), "un | deuxtrois"); assert.equal(list(s, "Logs"), "j.txt");
  fail(s, 'fichier-ajouter "Logs" "x"', /dossier porte déjà/); fail(s, 'fichier-ajouter "Nope/j.txt" "x"', /parent n'existe pas/);
});

test("fichier-renommer et fichier-copier", () => {
  const s: Store = {};
  okRun(s, 'dossier-creer "D"'); okRun(s, 'fichier-ecrire "D/a.txt" "src"', { src: "AAA" }); okRun(s, 'fichier-ecrire "D/b.txt" "src"', { src: "BBB" }); okRun(s, 'fichier-ecrire "racine.txt" "src"', { src: "RRR" });
  okRun(s, 'fichier-renommer "D/a.txt" "z.txt"');
  assert.equal(okRun(s, 'fichier-lire "D/z.txt" "$r"').get("$r"), "AAA"); fail(s, 'fichier-lire "D/a.txt" "$r"', /introuvable/); assert.equal(list(s, "D"), "b.txt, z.txt");
  fail(s, 'fichier-renommer "D/z.txt" "b.txt"', /porte déjà ce nom/); fail(s, 'fichier-renommer "D/z.txt" "B.TXT"', /porte déjà ce nom/);
  fail(s, 'fichier-renommer "D/z.txt" "x/y.txt"', /Nouveau nom invalide/); fail(s, 'fichier-renommer "D/z.txt" "..x"', /Nouveau nom invalide/); fail(s, 'fichier-renommer "D/nope.txt" "q.txt"', /introuvable/);
  okRun(s, 'fichier-renommer "D/z.txt" "Z.txt"'); assert.equal(okRun(s, 'fichier-lire "D/z.txt" "$r"').get("$r"), "AAA"); assert.equal(list(s, "D"), "b.txt, Z.txt", "changement de casse seul");
  okRun(s, 'fichier-renommer "racine.txt" "memo.txt"'); assert.equal(okRun(s, 'fichier-lire "memo.txt" "$r"').get("$r"), "RRR"); assert.equal(list(s, "/"), "D/, memo.txt");
  okRun(s, 'fichier-copier "memo.txt" "D/memo-copie.txt"'); assert.equal(okRun(s, 'fichier-lire "D/memo-copie.txt" "$r"').get("$r"), "RRR"); assert.equal(okRun(s, 'fichier-lire "memo.txt" "$r"').get("$r"), "RRR");
  okRun(s, 'fichier-copier "D/b.txt" "b-racine.txt"'); assert.equal(okRun(s, 'fichier-lire "b-racine.txt" "$r"').get("$r"), "BBB"); assert.equal(list(s, "/"), "D/, memo.txt, b-racine.txt");
  fail(s, 'fichier-copier "memo.txt" "D/memo-copie.txt"', /porte déjà ce nom/); fail(s, 'fichier-copier "memo.txt" "memo.txt"', /porte déjà ce nom/);
  fail(s, 'fichier-copier "memo.txt" "Nope/x.txt"', /parent n'existe pas/); fail(s, 'fichier-copier "nope.txt" "x.txt"', /introuvable/);
});

test("suppression récursive virtuelle : dossiers, fichiers, index et contenu nettoyés", () => {
  const s: Store = {};
  okRun(s, 'dossier-creer "D"'); okRun(s, 'dossier-creer "D/E"'); okRun(s, 'fichier-ecrire "D/E/f.txt" "src"', { src: "x" });
  fail(s, 'dossier-supprimer "Nope"', /Dossier introuvable/); fail(s, 'dossier-supprimer "D/E/f.txt"', /Dossier introuvable/);
  fail(s, 'fichier-supprimer "D/E"', /Fichier introuvable/); fail(s, 'fichier-supprimer "D/E/nope.txt"', /Fichier introuvable/);
  okRun(s, 'dossier-creer "D/E/Profond"'); okRun(s, 'fichier-ecrire "D/E/Profond/g.txt" "src"', { src: "y" });
  okRun(s, 'dossier-supprimer "D"'); assert.equal(list(s, "/"), "");
  assert.deepEqual(Object.keys(s).filter((k) => k.startsWith("fs:e:") || k.startsWith("fs:c:") || k.startsWith("fs:i:")).filter((k) => s[k] !== ""), [], "aucun marqueur, index ni contenu résiduel");
  fail(s, 'dossier-lister "D" "$l"', /Dossier introuvable/);
});

test("fichier-exporter écrit un vrai fichier avec le nom d'origine (.txt par défaut)", () => {
  const s: Store = {};
  okRun(s, 'dossier-creer "Rapports"'); okRun(s, 'fichier-ecrire "Rapports/ventes.csv" "src"', { src: "a;b" }); okRun(s, 'fichier-ecrire "Rapports/lisez-moi" "src"', { src: "hello" });
  assert.deepEqual(okRun(s, 'fichier-exporter "Rapports/ventes.csv"').downloads, [["ventes.csv", "a;b"]]);
  assert.deepEqual(okRun(s, 'fichier-exporter "Rapports/lisez-moi"').downloads, [["lisez-moi.txt", "hello"]]);
  fail(s, 'fichier-exporter "Rapports/nope.csv"', /Fichier introuvable/);
});

test("noms anglais et forme qualifiée", () => {
  const s: Store = {};
  okRun(s, 'create-folder "docs"'); okRun(s, 'fichiers.write-file "docs/a.txt" "src"', { src: "hi" });
  assert.equal(okRun(s, 'read-file "docs/a.txt" "$r"').get("$r"), "hi"); assert.equal(okRun(s, 'list-folder "docs" "$r"').get("$r"), "a.txt");
  assert.equal(okRun(s, 'file-size "docs/a.txt" "$r"').get("$r"), "2"); assert.equal(val('safe-filename "a:b" "$r"'), "a-b");
  okRun(s, 'rename-file "docs/a.txt" "b.txt"'); okRun(s, 'copy-file "docs/b.txt" "c.txt"'); okRun(s, 'delete-file "docs/b.txt"'); okRun(s, 'delete-folder "docs"'.replace("docs", "docs")).ok;
});

test("dossier-assurer et fichier-supprimer-si-existe ne plantent pas (idempotents)", () => {
  const s: Store = {};
  okRun(s, 'dossier-assurer "D"'); okRun(s, 'dossier-assurer "D"'); okRun(s, 'dossier-assurer "d"');
  assert.equal(list(s, "/"), "D/", "un seul exemplaire dans l'index");
  okRun(s, 'dossier-assurer "D/E"'); okRun(s, 'dossier-assurer "D/E"'); assert.equal(list(s, "D"), "E/");
  fail(s, 'dossier-assurer "X/Y"', /parent n'existe pas/); fail(s, 'dossier-assurer "../x"', /Chemin invalide/);
  okRun(s, 'fichier-ecrire "f.txt" "src"', { src: "x" }); fail(s, 'dossier-assurer "f.txt"', /Un fichier porte déjà/);
  okRun(s, 'fichier-ecrire "D/g.txt" "src"', { src: "y" });
  okRun(s, 'fichier-supprimer-si-existe "D/g.txt"'); okRun(s, 'fichier-supprimer-si-existe "D/g.txt"'); okRun(s, 'fichier-supprimer-si-existe "D/jamais-cree.txt"');
  assert.equal(list(s, "D"), "E/"); assert.equal(okRun(s, 'fichier-existe "D/g.txt" "$r"').get("$r"), "false");
  fail(s, 'fichier-supprimer-si-existe "D/E"', /désigne un dossier/); assert.equal(okRun(s, 'dossier-existe "D/E" "$r"').get("$r"), "true");
  okRun(s, 'fichier-supprimer-si-existe "f.txt"'); assert.equal(list(s, "/"), "D/");
  assert.deepEqual(Object.keys(s).filter((k) => k.startsWith("fs:c:")), [], "aucun contenu résiduel");
});

test("fichier-ajouter-ligne : une ligne par appel, avec un vrai retour à la ligne (BERKIOS 0.7.100)", () => {
  const s: Store = {};
  okRun(s, 'dossier-creer "Logs"');
  okRun(s, 'fichier-ajouter-ligne "Logs/j.txt" "un"'); okRun(s, 'fichier-ajouter-ligne "Logs/j.txt" "deux"'); okRun(s, 'fichier-ajouter-ligne "Logs/j.txt" "trois"');
  assert.equal(okRun(s, 'fichier-lire "Logs/j.txt" "$r"').get("$r"), "un\ndeux\ntrois");
  assert.equal(okRun(s, 'fichier-taille "Logs/j.txt" "$r"').get("$r"), "13"); assert.equal(list(s, "Logs"), "j.txt", "pas de doublon d'index");
  assert.deepEqual(okRun(s, 'fichier-exporter "Logs/j.txt"').downloads, [["j.txt", "un\ndeux\ntrois"]]);
  okRun(s, 'fichier-ajouter-ligne "Logs/j.txt" "src"', { src: "quatre" }); assert.equal(okRun(s, 'fichier-lire "Logs/j.txt" "$r"').get("$r"), "un\ndeux\ntrois\nquatre");
  okRun(s, 'append-line "Logs/k.txt" "a"'); okRun(s, 'fichiers.append-line "Logs/k.txt" "b"'); assert.equal(okRun(s, 'read-file "Logs/k.txt" "$r"').get("$r"), "a\nb");
  fail(s, 'fichier-ajouter-ligne "Logs" "x"', /dossier porte déjà/); fail(s, 'fichier-ajouter-ligne "Nope/j.txt" "x"', /parent n'existe pas/);
});

test("fichier-ajouter-ligne refuse de s'exécuter si « \\n » n'est pas décodé (ancien moteur) : erreur claire, rien d'écrit", () => {
  // Un moteur sans décodage donne la lettre « n » pour « \n » : on simule ce comportement en changeant la ligne de la garde.
  const old = structuredClone(fichiers);
  const cmd = old.commands.find((c) => c.id === "fichier-ajouter-ligne")!;
  const at = cmd.body.findIndex((l) => l.startsWith('set "$fsnl"'));
  assert.equal(cmd.body[at], 'set "$fsnl" "\\n"', "la garde affecte bien le texte \\n");
  cmd.body[at] = 'set "$fsnl" "n"';
  const store: Store = {}; okRun(store, 'dossier-creer "Logs"');
  setActiveLibraries([old], isBuiltin);
  const values = new Map<string, string>();
  const host = { has: (r: string) => r.startsWith("$") || values.has(r), get: (r: string) => values.get(r) ?? "", set: (r: string, v: string) => { values.set(r, v); }, visibility() {}, notify() {}, open() {},
    store: (k: string, v: string) => { store[k] = v; }, recall: (k: string) => (k in store ? store[k] : null), forget: (k: string) => { delete store[k]; }, download() {} } as unknown as ScriptHost;
  let result;
  try { result = runComponentScriptSource('quand clic\n  fichier-ajouter-ligne "Logs/j.txt" "un"', "click", host); } finally { clearActiveLibraries(); }
  assert.equal(result.ok, false); assert.match(result.error ?? "", /demande BERKIOS 0\.7\.100/);
  assert.equal(okRun(store, 'fichier-existe "Logs/j.txt" "$r"').get("$r"), "false", "rien n'a été écrit");
  assert.equal(list(store, "Logs"), "");
});
