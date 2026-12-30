// Commandes BERKIOS CODE « Base de données SQL » : sql-lire, sql, sql-inserer, dernier-id.
// Le résultat d'une lecture est un texte JSON (tableau d'objets) utilisable par dt-remplir, pour-chaque et « cartes … dans ».
// Le moteur Dart (bridge/runtime/berkios_script.dart) applique la même logique : gardez-les synchronisés.
import type { CommandContext, CommandDef } from "./component-script-commands.ts";
import {
  SqlDomainError, checkIdentifier, formatRows, normalizeRowId, parseAssignments, parseInsertData, returnsRows,
  type SqlHostCommand, type SqlResponse,
} from "./sql-engine.ts";

export const SQL_CATEGORY = "Base de données SQL";

/** Dernier identifiant inséré par ce programme (un seul utilisateur par application). */
let lastRowId = "";
export function lastInsertedId(): string { return lastRowId; }
export function resetLastInsertedId(): void { lastRowId = ""; }

const def = (id: string, names: string[], usage: string, summary: string, run: CommandDef["run"]): CommandDef => ({ id, names, category: SQL_CATEGORY, usage, summary, run });

async function callHost(c: CommandContext, command: SqlHostCommand, args: unknown[]): Promise<SqlResponse> {
  if (!c.host.sql) c.fail("Aucune base SQL n'est disponible ici : lancez l'aperçu avec le Bridge, ou utilisez l'application exportée.");
  try { return (await c.host.sql(command, args)) ?? {}; }
  catch (error) {
    if (error instanceof SqlDomainError) c.fail(error.message);
    c.fail(`SQL : ${error instanceof Error ? error.message : String(error)}`);
  }
}

const run = (fn: (c: CommandContext) => Promise<void>): CommandDef["run"] => (c) => fn(c).catch((error) => {
  if (error instanceof SqlDomainError) c.fail(error.message);
  throw error;
});

export const SQL_COMMANDS: CommandDef[] = [
  def("sql-read", ["sql-lire", "sql-read"], 'sql-lire "$resultat" "table" ["colonne=valeur, colonne2=valeur2"]',
    "Lit les lignes d'une table (filtres d'égalité facultatifs) : le résultat est une liste JSON de lignes.",
    run(async (c) => {
      c.need(2);
      const table = checkIdentifier(c.value(1), "Nom de table");
      const filters = c.args.length > 2 ? parseAssignments(c.value(2), "Filtres") : {};
      const response = await callHost(c, "sql-lire", [table, filters]);
      c.write(0, formatRows(response.rows ?? []));
    })),
  def("sql-query", ["sql", "sql-requete", "sql-query"], 'sql "$resultat" "SELECT … WHERE nom LIKE ? AND age > ?" valeur1 valeur2 …',
    "Exécute une requête SQL paramétrée (? = valeur). SELECT : liste JSON de lignes ; INSERT/UPDATE/DELETE : nombre de lignes modifiées.",
    run(async (c) => {
      c.need(2);
      const statement = c.value(1).trim();
      if (statement === "") c.fail("La requête SQL est vide.");
      const params = c.values(2);
      const expected = (statement.match(/\?/g) ?? []).length;
      if (params.length !== expected) c.fail(`La requête contient ${expected} « ? » mais ${params.length} valeur(s) sont fournies.`);
      if (returnsRows(statement)) {
        const response = await callHost(c, "sql-requete-parametree", [statement, params]);
        c.write(0, formatRows(response.rows ?? []));
        return;
      }
      const response = await callHost(c, "sql-executer", [statement, params]);
      if (response.lastInsertRowid !== undefined && response.lastInsertRowid !== null) lastRowId = normalizeRowId(response.lastInsertRowid);
      c.write(0, String(response.changes ?? 0));
    })),
  def("sql-insert", ["sql-inserer", "sql-insert"], 'sql-inserer "table" \'{"nom":"Ana","solde":0}\'  |  "nom=Ana, solde=0"  |  "nom, solde" "Ana" 0',
    "Insère une ligne (objet JSON, « colonne=valeur », ou colonnes puis valeurs). L'identifiant créé se lit avec dernier-id.",
    run(async (c) => {
      c.need(2);
      const table = checkIdentifier(c.value(0), "Nom de table");
      const data = parseInsertData(c.value(1), c.values(2));
      const response = await callHost(c, "sql-inserer", [table, data]);
      lastRowId = normalizeRowId(response.lastInsertRowid);
    })),
  def("transaction", ["transaction", "begin-transaction"], 'transaction … fin-transaction',
    "Exécute les commandes du bloc en tout ou rien : si « verifier » échoue ou si une erreur survient, toutes les écritures SQL du bloc sont annulées. « quitter » valide et termine le bloc.",
    (c) => {
      const transaction = c.host.sqlTransaction?.bind(c.host);
      if (!transaction) { c.fail("Aucune base SQL n'est disponible ici : lancez l'aperçu avec le Bridge, ou utilisez l'application exportée."); return; }
      const before = lastRowId;
      return transaction(async () => { await c.runBody(); }).catch((error) => {
        lastRowId = before; // les identifiants insérés dans une transaction annulée n'existent plus
        throw error;
      });
    }),
  def("end-transaction", ["fin-transaction", "end-transaction"], "fin-transaction",
    "Termine un bloc « transaction » (obligatoire, sur sa propre ligne).",
    (c) => c.fail("« fin-transaction » sans « transaction » ouverte.")),
  def("sql-last-id", ["dernier-id", "last-id", "sql-dernier-id"], 'dernier-id "$id"',
    "Écrit l'identifiant de la dernière ligne insérée par sql-inserer (texte vide si aucune).",
    (c) => { c.need(1); c.write(0, lastRowId); }),
];
