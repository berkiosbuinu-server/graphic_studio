// Plateforme SIMULÉE pour la démo et les tests : remplace le Bridge (réseau, SQLite, disque).
// Elle reproduit les FORMES de réponse des vraies commandes (ex. reseau-connecte → { value }),
// pour que les modules .bk soient écrits une seule fois et tournent tels quels sur le vrai Bridge.
// Rien ici n'est du code de l'application : en production, ces commandes viennent du Bridge / du runtime mobile.
import { createHmac } from 'node:crypto';
import { executeBrowserSystemCommand } from '../../../compiler/web/system-commands.mjs';

export const DEMO_SECRET = 'demo-secret-a-remplacer-par-une-cle-publique';
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };

export function createSimulatedPlatform({ now = () => new Date(), secret = DEMO_SECRET } = {}) {
  const world = { internet: true, serveur: true, plateforme: 'win32', baux: 0, serveurVersions: new Map(), recus: [] };
  const tables = new Map();
  const folders = [];
  const storage = store();
  const table = (name) => { if (!tables.has(name)) tables.set(name, { rows: [], auto: 1 }); return tables.get(name); };
  const matches = (row, filters = {}) => Object.entries(filters).every(([k, v]) => row[k] === v);
  const json = (value) => JSON.stringify(value);

  /** Le « serveur » simulé : bail de licence signé (24 h, grâce 48 h) et réception des écritures avec versionnement par ligne. */
  function serveur(path, body) {
    if (path === '/health') return { status: 200, body: '{}' };
    if (path === '/abonnement/bail') {
      world.baux++;
      const t = now().getTime();
      const charge = json({ statut: 'actif', emisLe: new Date(t).toISOString() });
      return { status: 200, body: json({ charge, signature: createHmac('sha256', secret).update(charge).digest('hex'), expireLe: new Date(t + 24 * 3600e3).toISOString(), graceFinLe: new Date(t + 72 * 3600e3).toISOString() }) };
    }
    if (path === '/sync') {
      const data = JSON.parse(body); const key = `${data.table}`; const current = world.serveurVersions.get(key) ?? 0;
      if (data.version < current) return { status: 409, body: json({ versionServeur: current }) };
      world.serveurVersions.set(key, data.version); world.recus.push(data);
      return { status: 200, body: '{"ok":true}' };
    }
    return { status: 404, body: '{}' };
  }

  function commands(command, args) {
    switch (command) {
      case 'systeme-plateforme': return { value: world.plateforme };
      case 'disque-creer-dossier': folders.push(args[0]); return { created: true };
      case 'chemin-securise': return { value: String(args[0]).includes('..') ? false : String(args[0]) };
      case 'reseau-connecte': return { value: world.internet };
      case 'reseau-url-accessible': return { value: world.internet && world.serveur, status: world.internet && world.serveur ? 200 : 0 };
      case 'reseau-latence': if (!(world.internet && world.serveur)) throw new Error('Serveur injoignable'); return { value: 42, status: 200 };
      case 'reseau-http-post': {
        if (!(world.internet && world.serveur)) throw new Error('Serveur injoignable');
        const r = serveur(new URL(args[0]).pathname, args[1]);
        return { status: r.status, contentType: 'application/json', body: r.body };
      }
      case 'date-maintenant': return now().toISOString();
      case 'verifier-signature': return { value: createHmac('sha256', secret).update(String(args[0])).digest('hex') === args[1] && args[2] === secret, algorithme: 'hmac-sha256' };
      case 'sql-executer': { const m = /CREATE TABLE IF NOT EXISTS (\w+)/i.exec(String(args[0])); if (m) table(m[1]); return { result: { changes: 0 } }; }
      case 'sql-lire': return { rows: table(args[0]).rows.filter((r) => matches(r, args[1] ?? {})).map((r) => ({ ...r })) };
      case 'sql-inserer': { const t = table(args[0]); const row = { ...args[1] }; if (row.id === undefined) row.id = t.auto++; t.rows.push(row); return { changes: 1, lastInsertRowid: row.id }; }
      case 'sql-mettre-a-jour': { let n = 0; for (const r of table(args[0]).rows) if (matches(r, args[2])) { Object.assign(r, args[1]); n++; } return { changes: n }; }
      case 'sql-supprimer': { const t = table(args[0]); const before = t.rows.length; t.rows = t.rows.filter((r) => !matches(r, args[1])); return { changes: before - t.rows.length }; }
      default: return executeBrowserSystemCommand(command, args, storage);
    }
  }
  return { commands, world, tables, folders };
}
