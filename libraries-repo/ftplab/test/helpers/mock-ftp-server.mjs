/** Faux serveur FTP/FTPS en mémoire, pour les tests (écoute sur 127.0.0.1, ports libres). */
import net from 'node:net';
import tls from 'node:tls';
import path from 'node:path';

export async function startMockFtp(opts = {}) {
  const { user = 'alice', pass = 's3cret', tlsCreds = null, implicit = false, mlsd = true, pasvOnly = false, requireTls = false } = opts;
  const files = new Map(Object.entries(opts.files ?? {}).map(([k, v]) => [k, { data: Buffer.from(v), mtime: new Date('2026-03-04T05:06:07Z') }]));
  const dirs = new Set(['/', ...(opts.dirs ?? [])]);
  const log = []; // commandes reçues (le mot de passe y est masqué)
  const norm = (cwd, p) => path.posix.normalize(p.startsWith('/') ? p : `${cwd}/${p}`).replace(/(.)\/$/, '$1');
  const children = (d) => [...dirs, ...files.keys()].filter((p) => p !== d && path.posix.dirname(p) === d);

  const handle = (raw) => {
    let socket = raw; let secured = implicit; let cwd = '/'; let authed = false; let wantUser = ''; let prot = false; let rnfr = null; let dataSrv = null; let dataSock = null; let dataWait = null;
    const send = (s) => socket.write(`${s}\r\n`);
    const setup = (s) => { socket = s; s.on('data', onData); s.on('error', () => {}); };
    let buf = '';
    const onData = (b) => { buf += b.toString('utf8'); let i; while ((i = buf.indexOf('\r\n')) !== -1) { const l = buf.slice(0, i); buf = buf.slice(i + 2); void command(l); } };
    const openData = (reply) => new Promise((resolve) => {
      const onConn = (s) => { s.on('error', () => {}); dataSock = s; dataWait?.(s); };
      dataSrv?.close();
      dataSrv = (prot ? tls.createServer({ ...tlsCreds }, onConn) : net.createServer(onConn));
      dataSrv.listen(0, '127.0.0.1', () => { resolve(dataSrv.address().port); });
    }).then((port) => { reply(port); });
    const getData = () => new Promise((resolve) => { if (dataSock) resolve(dataSock); else dataWait = resolve; });
    const finishData = (s) => { s.end(); dataSock = null; dataWait = null; dataSrv?.close(); dataSrv = null; };

    async function command(line) {
      const sp = line.indexOf(' '); const verb = (sp < 0 ? line : line.slice(0, sp)).toUpperCase(); const arg = sp < 0 ? '' : line.slice(sp + 1);
      log.push(verb === 'PASS' ? 'PASS ***' : line);
      if (!authed && !['USER', 'PASS', 'AUTH', 'PBSZ', 'PROT', 'QUIT', 'FEAT'].includes(verb)) return send('530 Please login with USER and PASS.');
      switch (verb) {
        case 'AUTH':
          if (!tlsCreds || implicit) return send('504 AUTH not supported');
          send('234 AUTH TLS ok');
          { const t = new tls.TLSSocket(socket, { isServer: true, ...tlsCreds }); secured = true; socket.removeAllListeners('data'); setup(t); }
          return;
        case 'PBSZ': return send('200 PBSZ=0');
        case 'PROT': prot = arg.toUpperCase() === 'P'; return send('200 PROT ok');
        case 'USER':
          if (requireTls && !secured) return send('530 TLS required');
          wantUser = arg; return send('331 Password required');
        case 'PASS':
          if (wantUser === user && arg === pass) { authed = true; return send('230 Logged in'); }
          return send('530 Login incorrect');
        case 'FEAT': return send(`211-Features:\r\n UTF8\r\n EPSV\r\n SIZE\r\n MDTM\r\n${mlsd ? ' MLST type*;size*;modify*;\r\n MLSD\r\n' : ''}211 End`);
        case 'OPTS': return send('200 UTF8 on');
        case 'TYPE': return send('200 Type set');
        case 'NOOP': return send('200 NOOP ok');
        case 'PWD': return send(`257 "${cwd}" is the current directory`);
        case 'CWD': { const t = norm(cwd, arg); if (!dirs.has(t)) return send('550 No such directory'); cwd = t; return send('250 OK'); }
        case 'SIZE': { const f = files.get(norm(cwd, arg)); return f ? send(`213 ${f.data.length}`) : send('550 No such file'); }
        case 'MDTM': { const f = files.get(norm(cwd, arg)); return f ? send('213 20260304050607') : send('550 No such file'); }
        case 'MKD': { const t = norm(cwd, arg); if (dirs.has(t) || files.has(t)) return send('550 Exists'); dirs.add(t); return send(`257 "${t}" created`); }
        case 'RMD': { const t = norm(cwd, arg); if (!dirs.has(t) || children(t).length) return send('550 Cannot remove'); dirs.delete(t); return send('250 Removed'); }
        case 'DELE': { const t = norm(cwd, arg); if (!files.delete(t)) return send('550 No such file'); return send('250 Deleted'); }
        case 'RNFR': { const t = norm(cwd, arg); if (!files.has(t) && !dirs.has(t)) return send('550 No such file'); rnfr = t; return send('350 Ready for RNTO'); }
        case 'RNTO': { if (!rnfr) return send('503 RNFR first'); const t = norm(cwd, arg); if (files.has(rnfr)) { files.set(t, files.get(rnfr)); files.delete(rnfr); } else { dirs.delete(rnfr); dirs.add(t); } rnfr = null; return send('250 Renamed'); }
        case 'EPSV':
          if (pasvOnly) return send('500 EPSV not understood');
          return openData((port) => send(`229 Entering Extended Passive Mode (|||${port}|)`));
        case 'PASV':
          return openData((port) => send(`227 Entering Passive Mode (10,0,0,5,${port >> 8},${port & 255})`)); // 10.0.0.5 : adresse hostile, à ignorer
        case 'LIST': case 'MLSD': {
          const d = arg ? norm(cwd, arg.replace(/^\.\//, '')) : cwd;
          if (!dirs.has(d)) { dataSrv?.close(); return send('550 No such directory'); }
          send('150 Here comes the listing'); const s = await getData();
          const lines = children(d).map((p) => {
            const name = path.posix.basename(p); const f = files.get(p);
            if (verb === 'MLSD') return f ? `type=file;size=${f.data.length};modify=20260304050607; ${name}` : `type=dir;modify=20260101000000; ${name}`;
            return f ? `-rw-r--r--   1 ftp      ftp      ${String(f.data.length).padStart(8)} Mar  4  2026 ${name}` : `drwxr-xr-x   2 ftp      ftp          4096 Jan  1  2026 ${name}`;
          });
          s.write(lines.join('\r\n') + (lines.length ? '\r\n' : '')); finishData(s); return send('226 Transfer complete');
        }
        case 'RETR': {
          const f = files.get(norm(cwd, arg)); if (!f) { dataSrv?.close(); return send('550 No such file'); }
          send('150 Opening data connection'); const s = await getData(); s.write(f.data); finishData(s); return send('226 Transfer complete');
        }
        case 'STOR': {
          send('150 Ok to send data'); const s = await getData(); const parts = [];
          s.on('data', (c) => parts.push(c)); s.on('end', () => { files.set(norm(cwd, arg), { data: Buffer.concat(parts), mtime: new Date() }); dataSock = null; dataSrv?.close(); dataSrv = null; send('226 Transfer complete'); });
          return;
        }
        case 'QUIT': send('221 Bye'); return socket.end();
        default: return send('502 Command not implemented');
      }
    }
    setup(socket);
    send('220 Mock FTP ready');
  };

  const server = implicit ? tls.createServer({ ...tlsCreds }, handle) : net.createServer(handle);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { port: server.address().port, files, dirs, log, close: () => new Promise((r) => { server.close(r); server.closeAllConnections?.(); }) };
}
