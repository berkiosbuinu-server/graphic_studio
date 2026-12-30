import net from 'node:net';

/**
 * Client PostgreSQL minimal (protocole v3, authentification « trust », requêtes étendues en texte)
 * réservé aux TESTS : le paquet `pg` n'est pas une dépendance d'Excel Engine et n'est pas installable
 * hors-ligne. Expose la même surface que `pg.Pool` : connect() → { query, release }.
 */
const int32 = n => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
const int16 = n => { const b = Buffer.alloc(2); b.writeInt16BE(n); return b; };
const cstr = s => Buffer.concat([Buffer.from(String(s), 'utf8'), Buffer.from([0])]);
const message = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([Buffer.from(type), int32(body.length + 4), body]); };

function parseValue(oid, text) {
  if (text === null) return null;
  if (oid === 16) return text === 't';
  if (oid === 21 || oid === 23) return Number(text);
  if (oid === 114 || oid === 3802) return JSON.parse(text);
  return text;
}
const toText = v => v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);

class MiniClient {
  constructor(socket, pool) { this.socket = socket; this.pool = pool; this.buffer = Buffer.alloc(0); this.waiters = []; this.closed = false;
    socket.on('data', chunk => { this.buffer = Buffer.concat([this.buffer, chunk]); this.#pump(); });
    socket.on('close', () => { this.closed = true; this.#pump(); });
    socket.on('error', () => { this.closed = true; this.#pump(); });
  }
  #pump() { while (this.waiters.length) { const msg = this.#take(); if (msg) this.waiters.shift().resolve(msg); else if (this.closed) this.waiters.shift().reject(new Error('Connexion PostgreSQL fermée.')); else break; } }
  #take() {
    if (this.buffer.length < 5) return null;
    const length = this.buffer.readInt32BE(1);
    if (this.buffer.length < length + 1) return null;
    const msg = { type: String.fromCharCode(this.buffer[0]), body: this.buffer.subarray(5, length + 1) };
    this.buffer = this.buffer.subarray(length + 1);
    return msg;
  }
  next() { return new Promise((resolve, reject) => { this.waiters.push({ resolve, reject }); this.#pump(); }); }
  async startup(user, database) {
    const startup = Buffer.concat([int32(196608), cstr('user'), cstr(user), cstr('database'), cstr(database), Buffer.from([0])]);
    this.socket.write(Buffer.concat([int32(startup.length + 4), startup]));
    for (;;) {
      const m = await this.next();
      if (m.type === 'R' && m.body.readInt32BE(0) !== 0) throw new Error('Seule l’authentification « trust » est prise en charge par le client de test.');
      if (m.type === 'E') throw this.#error(m.body);
      if (m.type === 'Z') return;
    }
  }
  #error(body) { const f = {}; let i = 0; while (body[i]) { const code = String.fromCharCode(body[i]); const end = body.indexOf(0, i + 1); f[code] = body.toString('utf8', i + 1, end); i = end + 1; } const e = new Error(f.M); e.code = f.C; e.detail = f.D; return e; }
  async query(sql, params) {
    if (this.closed) throw new Error('Connexion PostgreSQL fermée.');
    if (params === undefined) this.socket.write(message('Q', cstr(sql)));
    else {
      const bind = [cstr(''), cstr(''), int16(0), int16(params.length)];
      for (const p of params) { const t = toText(p); if (t === null) bind.push(int32(-1)); else { const b = Buffer.from(t, 'utf8'); bind.push(int32(b.length), b); } }
      bind.push(int16(0));
      this.socket.write(Buffer.concat([message('P', cstr(''), cstr(sql), int16(0)), message('B', ...bind), message('D', Buffer.from('P'), cstr('')), message('E', cstr(''), int32(0)), message('S')]));
    }
    let fields = []; const rows = []; let rowCount = 0; let failure = null;
    for (;;) {
      const m = await this.next();
      if (m.type === 'T') { const n = m.body.readInt16BE(0); fields = []; let o = 2; for (let k = 0; k < n; k++) { const end = m.body.indexOf(0, o); const name = m.body.toString('utf8', o, end); o = end + 1; const oid = m.body.readInt32BE(o + 6); o += 18; fields.push({ name, oid }); } }
      else if (m.type === 'D') { const n = m.body.readInt16BE(0); let o = 2; const row = {}; for (let k = 0; k < n; k++) { const len = m.body.readInt32BE(o); o += 4; if (len === -1) row[fields[k].name] = null; else { row[fields[k].name] = parseValue(fields[k].oid, m.body.toString('utf8', o, o + len)); o += len; } } rows.push(row); }
      else if (m.type === 'C') { const tag = m.body.toString('utf8', 0, m.body.length - 1); const last = Number(tag.split(' ').at(-1)); rowCount = Number.isFinite(last) ? last : rows.length; }
      else if (m.type === 'E') failure = failure || this.#error(m.body);
      else if (m.type === 'Z') break;
    }
    if (failure) throw failure;
    return { rows, rowCount, fields: fields.map(f => f.name) };
  }
  release() { this.pool._release(this); }
  destroy() { this.socket.destroy(); }
}

export function createMiniPool({ host = '127.0.0.1', port = 54329, user = 'postgres', database = 'postgres' } = {}) {
  const idle = []; const all = new Set();
  return {
    async connect() {
      const reuse = idle.pop(); if (reuse && !reuse.closed) return reuse;
      const socket = net.connect({ host, port }); await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('error', reject); });
      const client = new MiniClient(socket, this); await client.startup(user, database); all.add(client); return client;
    },
    _release(client) { if (!client.closed) idle.push(client); },
    async end() { for (const c of all) c.destroy(); idle.length = 0; },
  };
}
