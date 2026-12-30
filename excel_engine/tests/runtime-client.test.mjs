import test from 'node:test';
import assert from 'node:assert/strict';
import { RunAppRuntimeClient } from '../src/runtime-client.mjs';

test('cloud client creates and uses a runtime session', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    const payload = url.endsWith('/sessions')
      ? { session_id: 'a'.repeat(32), status: 'ready' }
      : { status: 'ok' };
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const client = RunAppRuntimeClient.cloud({ cloudUrl: 'https://excelpro-api.berkios.online/', token: 'access', fetchImpl });
  const blob = new Blob(['zip']);
  blob.name = 'demo.runapp';
  const created = await client.createSession(blob);
  assert.equal(created.session_id, 'a'.repeat(32));
  await client.executeMacro('Module1.Demo');
  assert.equal(calls[0].url, 'https://excelpro-api.berkios.online/api/v1/runtime/sessions');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer access');
  assert.match(calls[1].url, /macros\/execute$/);
});


test('cloud client creates a .runapp package with the authenticated upload', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    return new Response(new Blob(['runapp-binary']), {
      status: 200,
      headers: { 'content-type': 'application/vnd.berkios.runapp+zip' },
    });
  };
  const client = RunAppRuntimeClient.cloud({
    cloudUrl: 'https://excelpro-api.berkios.online',
    token: 'token-123',
    fetchImpl,
  });
  const workbook = new Blob(['excel']);
  workbook.name = 'gestion.xlsm';
  const result = await client.createPackage(workbook, { title: 'Gestion' });
  assert.equal(result.size, 13);
  assert.equal(calls[0].url, 'https://excelpro-api.berkios.online/api/v1/runtime/packages');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer token-123');
  assert.equal(calls[0].options.body instanceof FormData, true);
});

test('local runner client sends its scoped token and dispatches a macro action', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    return new Response(JSON.stringify({ status: 'ok' }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  };
  const client = RunAppRuntimeClient.local({
    url: 'http://127.0.0.1:49152',
    runnerToken: 'local-secret',
    fetchImpl,
  });
  await client.attachLocalRunner({ url: 'http://127.0.0.1:49152', runnerToken: 'local-secret' });
  await client.executeAction({
    engine: 'berkios-excel-runtime', type: 'macro', entry: 'ModuleStock.Save',
  });
  assert.equal(calls[0].options.headers['x-runner-token'], 'local-secret');
  assert.equal(calls[1].url, 'http://127.0.0.1:49152/api/macro');
  assert.equal(JSON.parse(calls[1].options.body).macro, 'ModuleStock.Save');
});
