import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { itemFields, listItems, parseAssignments, parseInsertData, returnsRows, formatRows, SqlDomainError } from "../src/model/sql-engine.ts";
import { resetLastInsertedId } from "../src/model/sql-commands.ts";

/** Hôte factice avec une vraie base SQLite en mémoire (même normalisation que le Bridge). */
function makeSqlHost(withSql = true) {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE clients (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE, nom TEXT NOT NULL, solde REAL DEFAULT 0)");
  const values = new Map<string, string>();
  const messages: string[] = [];
  const calls: string[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$"),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, open: () => {}, toggleSidebar: () => {},
    notify: (m) => { messages.push(m); },
    ...(withSql ? {
      sql: async (command, args) => {
        calls.push(command);
        const a = args as any[];
        if (command === "sql-lire") {
          const names = Object.keys(a[1] ?? {});
          const where = names.length ? ` WHERE ${names.map((k) => `"${k}" = ?`).join(" AND ")}` : "";
          return { rows: db.prepare(`SELECT * FROM "${a[0]}"${where}`).all(...names.map((k) => a[1][k])) as any };
        }
        if (command === "sql-requete-parametree") return { rows: db.prepare(a[0]).all(...a[1]) as any };
        if (command === "sql-executer") { const r = db.prepare(a[0]).run(...a[1]); return { changes: Number(r.changes), lastInsertRowid: r.lastInsertRowid }; }
        const keys = Object.keys(a[1]);
        const r = db.prepare(`INSERT INTO "${a[0]}" (${keys.map((k) => `"${k}"`).join(",")}) VALUES (${keys.map(() => "?").join(",")})`).run(...keys.map((k) => a[1][k]));
        return { changes: Number(r.changes), lastInsertRowid: r.lastInsertRowid };
      },
      sqlTransaction: async (body) => {
        calls.push("begin");
        db.exec("BEGIN");
        try { await body(); } catch (error) { db.exec("ROLLBACK"); calls.push("rollback"); throw error; }
        db.exec("COMMIT"); calls.push("commit");
      },
    } : {}),
  };
  return { host, values, messages, calls, db };
}

async function run(source: string, host: ScriptHost) {
  const r = runComponentScriptSource(source, "click", host);
  return r.pending ? await r.pending : r;
}

test("sql-inserer, dernier-id et sql : aller-retour avec une vraie base", async () => {
  resetLastInsertedId();
  const { host, values } = makeSqlHost();
  const r = await run(`quand clic
  sql-inserer "clients" "code=0042, nom=Ana Kasa, solde=1500"
  dernier-id "$id"
  sql "$rows" "SELECT id, code, nom FROM clients WHERE nom LIKE ?" "%Ana%"
  json "$rows" "0.code" "$code"`, host);
  assert.equal(r.ok, true, r.error);
  assert.equal(values.get("$id"), "1");
  assert.equal(values.get("$code"), "0042", "les zéros de tête d'un code texte sont conservés");
  assert.deepEqual(JSON.parse(values.get("$rows")!), [{ id: 1, code: "0042", nom: "Ana Kasa" }]);
});

test("les trois formes de sql-inserer et un résultat vide", async () => {
  resetLastInsertedId();
  const { host, values } = makeSqlHost();
  const r = await run(`quand clic
  sql-inserer "clients" '{"code":"A1","nom":"Paul","solde":10}'
  sql-inserer "clients" "code, nom" "B2" "Marie"
  sql-lire "$tous" "clients"
  sql-lire "$un" "clients" "code=B2"
  sql-lire "$aucun" "clients" "code=ZZ"
  dernier-id "$id"`, host);
  assert.equal(r.ok, true, r.error);
  assert.equal(JSON.parse(values.get("$tous")!).length, 2);
  assert.equal(JSON.parse(values.get("$un")!)[0].nom, "Marie");
  assert.equal(values.get("$aucun"), "[]");
  assert.equal(values.get("$id"), "2");
});

test("pour-chaque parcourt le résultat SQL et expose {$ligne.champ}", async () => {
  const { host, values, messages } = makeSqlHost();
  const r = await run(`quand clic
  sql-inserer "clients" "code=1, nom=Ana, solde=5"
  sql-inserer "clients" "code=2, nom=Bob, solde=7"
  sql "$rows" "SELECT nom, solde FROM clients ORDER BY id"
  pour-chaque "$c" dans "$rows" alors message "{$c.nom} : {$c.solde}"`, host);
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(messages, ["Ana : 5", "Bob : 7"]);
  assert.equal(values.get("$c.nom"), "Bob");
});

test("sql avec INSERT/UPDATE renvoie le nombre de lignes ; RETURNING renvoie les lignes", async () => {
  const { host, values } = makeSqlHost();
  const r = await run(`quand clic
  sql "$n" "INSERT INTO clients (code, nom) VALUES (?, ?)" "9" "Zoé"
  sql "$m" "UPDATE clients SET solde = solde + ? WHERE code = ?" "250" "9"
  sql "$ret" "INSERT INTO clients (code, nom) VALUES (?, ?) RETURNING id" "10" "Yan"`, host);
  assert.equal(r.ok, true, r.error);
  assert.equal(values.get("$n"), "1");
  assert.equal(values.get("$m"), "1");
  assert.deepEqual(JSON.parse(values.get("$ret")!), [{ id: 2 }]);
});

test("erreurs claires : nombre de ?, identifiant invalide, contrainte SQL, hôte sans SQL", async () => {
  const { host } = makeSqlHost();
  let r = await run(`quand clic
  sql "$r" "SELECT * FROM clients WHERE code = ? AND nom = ?" "1"`, host);
  assert.equal(r.ok, false); assert.match(r.error ?? "", /2 « \? » mais 1 valeur/);
  r = await run(`quand clic
  sql-lire "$r" "clients; DROP TABLE clients"`, host);
  assert.equal(r.ok, false); assert.match(r.error ?? "", /Nom de table invalide/);
  r = await run(`quand clic
  sql-inserer "clients" "code=1"`, host);
  assert.equal(r.ok, false); assert.match(r.error ?? "", /^.*SQL : /);
  const none = makeSqlHost(false);
  r = await run(`quand clic
  sql-lire "$r" "clients"`, none.host);
  assert.equal(r.ok, false); assert.match(r.error ?? "", /Aucune base SQL/);
});

test("injection : les valeurs sont toujours des paramètres", async () => {
  const { host, db } = makeSqlHost();
  const r = await run(`quand clic
  sql-inserer "clients" "code, nom" "1" "x'); DROP TABLE clients; --"
  sql "$r" "SELECT nom FROM clients WHERE nom = ?" "x'); DROP TABLE clients; --"`, host);
  assert.equal(r.ok, true, r.error);
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM clients").get() as any).n, 1);
});

test("sql-engine : listes, champs, assignations", () => {
  assert.deepEqual(listItems("a, b ,c"), ["a", "b", "c"]);
  assert.deepEqual(listItems(" "), []);
  assert.deepEqual(listItems('[1,"x",{"a":2}]'), ["1", "x", '{"a":2}']);
  assert.deepEqual(listItems("[pas du json"), ["[pas du json"]);
  assert.deepEqual(itemFields('{"nom":"Ana","n":3,"v":null}'), { nom: "Ana", n: "3", v: "" });
  assert.deepEqual(itemFields("simple"), {});
  assert.deepEqual(parseAssignments('a=1, b="x, y"', "F"), { a: "1", b: "x, y" });
  assert.deepEqual(parseAssignments('{"ok":true}', "F"), { ok: 1 });
  assert.throws(() => parseAssignments("a", "F"), SqlDomainError);
  assert.throws(() => parseAssignments('{"a b":1}', "F"), SqlDomainError);
  assert.throws(() => parseInsertData("a, b", ["1"]), SqlDomainError);
  assert.equal(returnsRows("  -- note\n SELECT 1"), true);
  assert.equal(returnsRows("UPDATE t SET a=1"), false);
  assert.equal(formatRows([{ a: 1n, b: new Uint8Array([1, 255]) }]), '[{"a":1,"b":"01ff"}]');
});

const count = (db: DatabaseSync) => Number((db.prepare("SELECT COUNT(*) AS n FROM clients").get() as any).n);

test("transaction … fin-transaction : lectures, conditions et validation", async () => {
  resetLastInsertedId();
  const { host, values, db, calls } = makeSqlHost();
  const r = await run(`quand clic
  transaction
    sql-inserer "clients" "code, nom, solde" "T1" "Ana" 100
    dernier-id "$a"
    sql "$rows" "SELECT solde FROM clients WHERE id = ?" "$a"
    json "$rows" "0.solde" "$solde"
    si "$solde" >= 100 alors sql-inserer "clients" "code, nom" "T2" "Bob"
    verifier "$solde" >= 100 "Solde insuffisant"
  fin-transaction
  message "fini"`, host);
  assert.equal(r.ok, true, r.error);
  assert.equal(count(db), 2);
  assert.deepEqual(calls.filter((x) => x === "begin" || x === "commit" || x === "rollback"), ["begin", "commit"]);
  assert.equal(values.get("$a"), "1");
});

test("transaction : verifier qui échoue annule toutes les écritures du bloc et arrête le script", async () => {
  resetLastInsertedId();
  const { host, db, messages, calls } = makeSqlHost();
  db.exec("INSERT INTO clients (code, nom) VALUES ('AVANT', 'Existant')");
  const r = await run(`quand clic
  transaction
    sql-inserer "clients" "code, nom" "X1" "Un"
    sql-inserer "clients" "code, nom" "X2" "Deux"
    verifier 1 > 2 "Refusé"
    sql-inserer "clients" "code, nom" "X3" "Trois"
  fin-transaction
  message "jamais"`, host);
  assert.equal(r.ok, false);
  assert.equal(count(db), 1, "seule la ligne d'avant subsiste");
  assert.deepEqual(calls.filter((x) => x === "begin" || x === "commit" || x === "rollback"), ["begin", "rollback"]);
  assert.ok(messages.some((m) => m.includes("Refusé")));
  assert.ok(!messages.includes("jamais"), "le script s'arrête après l'annulation");
});

test("transaction : une erreur SQL annule le bloc et « dernier-id » retrouve sa valeur d'avant", async () => {
  resetLastInsertedId();
  const { host, db, values } = makeSqlHost();
  await run(`quand clic
  sql-inserer "clients" "code, nom" "OK" "Premier"`, host);
  const r = await run(`quand clic
  transaction
    sql-inserer "clients" "code, nom" "Z1" "Zed"
    sql-inserer "clients" "code, nom" "OK" "Doublon"
  fin-transaction`, host);
  assert.equal(r.ok, false);
  assert.equal(count(db), 1);
  await run(`quand clic
  dernier-id "$id"`, host);
  assert.equal(values.get("$id"), "1");
});

test("transaction : erreurs de syntaxe et hôte sans SQL", async () => {
  const { host } = makeSqlHost();
  for (const [source, expected] of [
    [`quand clic\n  transaction\n    message "a"`, "jamais fermée"],
    [`quand clic\n  fin-transaction`, "sans « transaction »"],
    [`quand clic\n  transaction\n    transaction\n    fin-transaction\n  fin-transaction`, "ne peut pas en contenir"],
    [`quand clic\n  transaction\n    cartes "x" pour "$c" dans "$l"\n      label "a"\n  fin-transaction`, "ne se place pas dans une « transaction »"],
    [`quand clic\n  si "$a" >= 1 alors transaction`, "Syntaxe"],
  ] as const) {
    const r = await run(source.replaceAll("\\n", "\n"), host);
    assert.equal(r.ok, false, source);
    assert.ok(r.error?.includes(expected), `${source} → ${r.error}`);
  }
  const none = makeSqlHost(false);
  const r = await run(`quand clic\n  transaction\n    message "a"\n  fin-transaction`, none.host);
  assert.equal(r.ok, false);
  assert.ok(r.error?.includes("Aucune base SQL"));
});
