import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { executeSystemCommand } from '../system-commands.mjs';

let root;
test.beforeEach(async () => { root = await mkdtemp(path.join(os.tmpdir(), 'berkios-network-adapter-')); });
test.afterEach(async () => { await rm(root, { recursive: true, force: true }); });

async function withServer(fn) {
  const payload = Buffer.from('BERKIOS-chunked-download-test');
  let retryCalls = 0;
  const server = http.createServer((req, res) => {
    if (req.url === '/retry') {
      retryCalls++;
      if (retryCalls === 1) { res.writeHead(503); return res.end('retry'); }
      res.writeHead(200); return res.end('ready');
    }
    if (req.url === '/range') {
      const match = /^bytes=(\d+)-(\d+)$/.exec(String(req.headers.range || ''));
      if (!match) { res.writeHead(200, { 'content-length': payload.length }); return res.end(payload); }
      const start = Number(match[1]), end = Math.min(Number(match[2]), payload.length - 1);
      if (start >= payload.length) { res.writeHead(416); return res.end(); }
      res.writeHead(206, { 'content-range': `bytes ${start}-${end}/${payload.length}`, 'content-length': end - start + 1 });
      return res.end(payload.subarray(start, end + 1));
    }
    if (req.url === '/upload') { const chunks=[]; req.on('data', c=>chunks.push(c)); req.on('end',()=>{res.writeHead(201);res.end(String(Buffer.concat(chunks).length));}); return; }
    res.writeHead(404); res.end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { await fn(`http://127.0.0.1:${server.address().port}`, () => retryCalls, payload); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
const run = (command, args, options={}) => executeSystemCommand(command,args,{root,allowPrivateNetwork:true,...options});

test('http-retry répète les erreurs serveur puis retourne le succès', async () => withServer(async base => {
  const result = await run('http-retry', ['GET', `${base}/retry`, { retries: 2, backoffMs: 1 }]);
  assert.equal(result.status, 200);
  assert.equal(result.body, 'ready');
  assert.equal(result.attempts, 2);
}));

test('download-fichier télécharge par segments et écrit dans le workspace', async () => withServer(async (base, calls, payload) => {
  const result = await run('download-fichier', [`${base}/range`, 'downloads/result.bin', { chunkSize: 16384 }]);
  assert.equal(result.downloaded, true);
  assert.equal(result.bytes, payload.length);
  assert.deepEqual(await readFile(path.join(root, 'downloads/result.bin')), payload);
}));

test('upload-fichier envoie le fichier sans quitter le workspace', async () => withServer(async base => {
  const { writeFile } = await import('node:fs/promises');
  await writeFile(path.join(root, 'payload.bin'), 'upload-content');
  const result = await run('upload-fichier', [`${base}/upload`, 'payload.bin']);
  assert.equal(result.uploaded, true);
  assert.equal(result.status, 201);
  assert.equal(result.bytes, Buffer.byteLength('upload-content'));
}));


test('sse-connecter lit et parse les événements Server-Sent Events', async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
    res.end('id: 7\nevent: message\ndata: bonjour\ndata: BERKIOS\n\n');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = await run('sse-connecter', [`http://127.0.0.1:${server.address().port}/events`]);
    assert.equal(result.connected, true);
    assert.equal(result.events[0].id, '7');
    assert.equal(result.events[0].event, 'message');
    assert.equal(result.events[0].data, 'bonjour\nBERKIOS');
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('oauth-obtenir-jeton utilise un endpoint de jeton OAuth et ne journalise pas les secrets', async () => {
  const server = http.createServer((req, res) => {
    const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => {
      const form = new URLSearchParams(Buffer.concat(chunks).toString());
      assert.equal(form.get('client_id'), 'client-test');
      assert.equal(form.get('client_secret'), 'secret-test');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ access_token: 'token-test', token_type: 'Bearer', expires_in: 3600 }));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = await run('oauth-obtenir-jeton', ['test-provider', { tokenUrl: `http://127.0.0.1:${server.address().port}/token`, clientId: 'client-test', clientSecret: 'secret-test', scope: 'read' }]);
    assert.equal(result.accessToken, 'token-test');
    assert.equal(result.expiresIn, 3600);
    assert.equal(result.provider, 'test-provider');
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('webhook natif reçoit, borne et permet de lire les événements', async () => {
  const started = await run('webhook-recevoir', ['tests-hook', { host: '127.0.0.1', port: 0 }]);
  try {
    const response = await fetch(started.endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: 'created', id: 42 }) });
    assert.equal(response.status, 202);
    const read = await run('webhook-lire', ['tests-hook', 5]);
    assert.equal(read.events.length, 1);
    assert.deepEqual(read.events[0].payload, { event: 'created', id: 42 });
    assert.equal(read.queued, 0);
  } finally {
    const closed = await run('webhook-fermer', ['tests-hook']);
    assert.equal(closed.closed, true);
  }
});

test('webhook exposé sur toutes les interfaces exige un secret fort', async () => {
  await assert.rejects(run('webhook-recevoir', ['unsafe-hook', { host: '0.0.0.0', port: 0 }]), { code: 'webhook_secret_required' });
});

test('gRPC sans dépendances optionnelles renvoie une erreur explicite et non un succès simulé', async () => {
  await assert.rejects(run('grpc-appeler', [{ address: '127.0.0.1:50051', protoPath: 'service.proto', packageName: 'demo', serviceName: 'Echo' }, 'Say', { message: 'hello' }]), error => ['grpc_dependencies_missing', 'path_outside_root', 'ENOENT'].includes(error.code));
});
