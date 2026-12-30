import { loadConfig } from './config/env.mjs';
import { createDatabasePool } from './database/pool.mjs';
import { createApp } from './app.mjs';

const config = loadConfig();
const pool = createDatabasePool(config);
const app = createApp({ pool, config });
const server = app.listen(config.port, config.host, () => {
  console.log(`BERKIOS Excel Sync écoute sur http://${config.host}:${config.port}`);
});

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`${signal} reçu : arrêt du serveur...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
