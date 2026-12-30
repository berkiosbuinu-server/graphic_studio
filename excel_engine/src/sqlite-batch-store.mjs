/**
 * Persistance SQLite par lots. API compatible avec better-sqlite3 et wrappers
 * similaires : db.prepare(sql), statement.run(...), db.transaction(fn).
 */
export class SqliteBatchStore {
  constructor(db, { table = 'workbook_cells', batchSize = 1000 } = {}) {
    if (!db?.prepare) throw new TypeError('Une connexion SQLite avec prepare() est requise');
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) throw new TypeError('Nom de table invalide');
    if (!Number.isInteger(batchSize) || batchSize < 1) throw new RangeError('batchSize doit être positif');
    this.db = db; this.table = table; this.batchSize = batchSize;
    db.exec?.(`CREATE TABLE IF NOT EXISTS ${table} (workbook_id TEXT NOT NULL, sheet_name TEXT NOT NULL, cell_address TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(workbook_id,sheet_name,cell_address))`);
    this.upsert = db.prepare(`INSERT INTO ${table}(workbook_id,sheet_name,cell_address,payload) VALUES(?,?,?,?) ON CONFLICT(workbook_id,sheet_name,cell_address) DO UPDATE SET payload=excluded.payload`);
    this.select = db.prepare(`SELECT cell_address, payload FROM ${table} WHERE workbook_id=? AND sheet_name=? ORDER BY cell_address LIMIT ? OFFSET ?`);
  }
  writeCells(workbookId, sheetName, entries) {
    const rows = Array.from(entries, ([address, payload]) => [workbookId, sheetName, address, JSON.stringify(payload)]);
    let written = 0;
    const writeBatch = batch => { for (const row of batch) { this.upsert.run(...row); written++; } };
    const tx = this.db.transaction ? this.db.transaction(writeBatch) : writeBatch;
    for (let i=0; i<rows.length; i+=this.batchSize) tx(rows.slice(i, i+this.batchSize));
    return written;
  }
  readCells(workbookId, sheetName, { offset = 0, limit = this.batchSize } = {}) {
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1) throw new RangeError('offset/limit invalides');
    return this.select.all(workbookId, sheetName, limit, offset).map(row => [row.cell_address, JSON.parse(row.payload)]);
  }
  *iterateCells(workbookId, sheetName, { pageSize = this.batchSize } = {}) {
    if (!Number.isSafeInteger(pageSize) || pageSize < 1) throw new RangeError('pageSize invalide');
    for (let offset=0;;offset+=pageSize) {
      const page = this.readCells(workbookId, sheetName, { offset, limit: pageSize });
      yield* page;
      if (page.length < pageSize) break;
    }
  }
}
