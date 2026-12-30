import pg from 'pg';
const { Pool } = pg;

export function createDatabasePool(config) {
  return new Pool({
    connectionString: config.databaseUrl,
    max: config.poolMax,
    ssl: config.dbSsl ? { rejectUnauthorized: true } : false,
    application_name: 'berkios-excel-sync',
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
  });
}
