import test from "node:test";
import assert from "node:assert/strict";
import { compile } from "../src/parser.mjs";

test("création base français",()=>assert.equal(compile('CREER "ecole_db" COMME BASEDEDONNEES;')[0].sql,'CREATE DATABASE "ecole_db"'));
test("création table",()=>assert.equal(compile('CREER eleves COMME TABLE DANS ecole_db (id SERIAL PRIMAIRE CLE, nom TEXTE NON NULL);')[0].sql,'CREATE TABLE "eleves" ("id" SERIAL PRIMARY KEY, "nom" TEXT NOT NULL)'));
test("ajouter une colonne",()=>assert.equal(compile('MODIFIER TABLE eleves DANS ecole_db AJOUTER colonne email TEXTE UNIQUE;')[0].sql,'ALTER TABLE "eleves" ADD COLUMN "email" TEXT UNIQUE'));
test("modifier le type d'une colonne",()=>assert.equal(compile('MODIFIER TABLE eleves DANS ecole_db ALTER age TYPE GRANDENTIER;')[0].sql,'ALTER TABLE "eleves" ALTER COLUMN "age" TYPE BIGINT'));
test("supprimer une colonne",()=>assert.equal(compile('MODIFIER TABLE eleves DANS ecole_db SUPPRIMER COLONNE age;')[0].sql,'ALTER TABLE "eleves" DROP COLUMN "age"'));
test("supprimer une table",()=>assert.equal(compile('SUPPRIMER TABLE eleves DANS ecole_db;')[0].sql,'DROP TABLE "eleves"'));
test("créer un index simple et composite",()=>assert.equal(compile('CREER INDEX idx_eleves_nom SUR eleves DANS ecole_db (nom, postnom);')[0].sql,'CREATE INDEX "idx_eleves_nom" ON "eleves" ("nom", "postnom")'));
test("échappe les valeurs DEFAULT",()=>assert.match(compile("CREATE TABLE t (nom TEXT DEFAULT 'O''Brien');")[0].sql,/DEFAULT 'O''Brien'/));
test("refuse identifiant invalide",()=>assert.throws(()=>compile('CREATE TABLE t (id MAGIC);'),/Type non pris en charge/));
test("refuse action ALTER incomplète",()=>assert.throws(()=>compile('MODIFIER TABLE t AJOUTER x;'),/type de donnée est attendu/));

test("ignore les commentaires SQL", () => {
  assert.equal(compile(`-- commentaire
CREATE DATABASE test_db;`)[0].sql, 'CREATE DATABASE "test_db"');
});

test("INSERT accepte plusieurs lignes", () => {
  assert.equal(
    compile("INSERER DANS clients DANS app (nom, age) VALEURS ('Ada', 20), ('Bob', 25);")[0].sql,
    `INSERT INTO "clients" ("nom", "age") VALUES ('Ada', 20), ('Bob', 25)`
  );
});
test("SELECT gère WHERE, AND, OR, LIMIT et OFFSET", () => {
  assert.equal(
    compile("SELECT nom FROM clients DANS app WHERE age >= 18 OR actif = TRUE LIMIT 10 OFFSET 5;")[0].sql,
    `SELECT "nom" FROM "clients" WHERE "age" >= 18 OR "actif" = TRUE LIMIT 10 OFFSET 5`
  );
});
test("UPDATE exige une condition WHERE", () => {
  assert.equal(
    compile("UPDATE clients DANS app SET age = 21 WHERE id = 1;")[0].sql,
    `UPDATE "clients" SET "age" = 21 WHERE "id" = 1`
  );
  assert.throws(() => compile("UPDATE clients DANS app SET age = 21;"), /condition SI/);
});
test("DELETE exige une condition WHERE", () => {
  assert.equal(
    compile("DELETE FROM clients DANS app WHERE id = 3;")[0].sql,
    `DELETE FROM "clients" WHERE "id" = 3`
  );
  assert.throws(() => compile("DELETE FROM clients DANS app;"), /condition SI/);
});
test("clé étrangère composite et ON DELETE CASCADE", () => {
  assert.equal(
    compile("CREATE TABLE commandes DANS app (id SERIAL PRIMARY KEY, client_id INTEGER, FOREIGN KEY (client_id) REFERENCES clients (id) ON DELETE CASCADE);")[0].sql,
    `CREATE TABLE "commandes" ("id" SERIAL PRIMARY KEY, "client_id" INTEGER, FOREIGN KEY ("client_id") REFERENCES "clients" ("id") ON DELETE CASCADE)`
  );
});
test("transaction et rôles PostgreSQL", () => {
  const sql = compile("BEGIN TRANSACTION; CREATE ROLE lecteur; GRANT SELECT ON TABLE clients DANS app TO lecteur; COMMIT;");
  assert.deepEqual(sql.map(item => item.sql), [
    "BEGIN", 'CREATE ROLE "lecteur"', 'GRANT SELECT ON TABLE "clients" TO "lecteur"', "COMMIT"
  ]);
});

test("syntaxe française pour modifier et supprimer des lignes", () => {
  assert.equal(
    compile("MODIFIER clients DANS app DEFINIR actif = FAUX SI id = 7;")[0].sql,
    `UPDATE "clients" SET "actif" = FALSE WHERE "id" = 7`
  );
  assert.equal(
    compile("SUPPRIMER DE clients DANS app SI id = 7;")[0].sql,
    `DELETE FROM "clients" WHERE "id" = 7`
  );
});


test("syntaxe française complète : types, valeurs, lecture, modification et suppression", () => {
  const sql = compile(`
    CREER BASE app;
    CREER TABLE utilisateurs DANS app (id AUTOENTIER PRIMAIRE CLE, nom TEXTE, actif BOOLEEN DEFAUT VRAI);
    INSERER DANS utilisateurs DANS app (nom, actif) VALEURS ('Ada', VRAI);
    LIRE nom DE utilisateurs DANS app SI actif = VRAI ET id >= 1 OU nom = 'Bob' LIMITE 20 DECALAGE 0;
    MODIFIER utilisateurs DANS app DEFINIR actif = FAUX SI id = 1;
    SUPPRIMER DE utilisateurs DANS app SI id = 2;
    DEBUT TRANSACTION;
    VALIDER;
  `).map(item => item.sql);
  assert.deepEqual(sql, [
    'CREATE DATABASE "app"',
    'CREATE TABLE "utilisateurs" ("id" SERIAL PRIMARY KEY, "nom" TEXT, "actif" BOOLEAN DEFAULT TRUE)',
    `INSERT INTO "utilisateurs" ("nom", "actif") VALUES ('Ada', TRUE)`,
    `SELECT "nom" FROM "utilisateurs" WHERE "actif" = TRUE AND "id" >= 1 OR "nom" = 'Bob' LIMIT 20 OFFSET 0`,
    'UPDATE "utilisateurs" SET "actif" = FALSE WHERE "id" = 1',
    'DELETE FROM "utilisateurs" WHERE "id" = 2',
    'BEGIN',
    'COMMIT',
  ]);
});


test("clé étrangère en syntaxe française CLE ETRANGERE", () => {
  const command = compile("CREER commandes COMME TABLE DANS app (id AUTOENTIER PRIMAIRE CLE, client_id ENTIER, CLE ETRANGERE (client_id) REFERENCE clients (id) SUR SUPPRESSION CASCADE);")[0];
  assert.deepEqual(command.foreignKeys, [{ local: ["client_id"], table: "clients", remote: ["id"], onDelete: "CASCADE" }]);
});
