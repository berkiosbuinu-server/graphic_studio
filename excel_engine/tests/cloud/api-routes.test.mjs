import test from 'node:test';
import assert from 'node:assert/strict';
import { registerCloudApiRoutes } from '../../src/cloud/api-routes.mjs';

test('enregistre les routes CRUD avec authentification et autorisations', () => {
  const routes = [];
  const router = Object.fromEntries(['get','post','patch','delete'].map(method => [method, (...args) => routes.push({ method, args })]));
  const auth = (_req, _res, next) => next();
  const authorize = permission => { const fn = (_req, _res, next) => next(); fn.permission = permission; return fn; };
  registerCloudApiRoutes(router, { repositoryForRequest: () => ({}), authenticate: auth, authorize });
  assert.equal(routes.length, 5);
  assert.ok(routes.every(route => route.args[1] === auth));
  assert.deepEqual(routes.map(route => route.args[2].permission), ['excel-cloud:read','excel-cloud:read','excel-cloud:write','excel-cloud:write','excel-cloud:write']);
});

test('refuse une API sans middleware de sécurité', () => {
  const router = { get(){}, post(){}, patch(){}, delete(){} };
  assert.throws(() => registerCloudApiRoutes(router, { repositoryForRequest: () => ({}) }), /obligatoires/);
});

test('ne divulgue pas les erreurs internes PostgreSQL dans la réponse HTTP', async () => {
  const routes = [];
  const router = Object.fromEntries(['get','post','patch','delete'].map(method => [method, (...args) => routes.push({ method, args })]));
  const middleware = (_req, _res, next) => next();
  const authorize = () => middleware;
  registerCloudApiRoutes(router, { repositoryForRequest: () => ({ async list() { throw new Error('secret SQL host and password'); } }), authenticate: middleware, authorize });
  const route = routes.find(item => item.method === 'get' && item.args[0].endsWith('/records'));
  const handler = route.args.at(-1);
  const response = { statusCode: 200, payload: null, status(code) { this.statusCode = code; return this; }, json(payload) { this.payload = payload; return this; } };
  await handler({ query: {}, params: { sourceId: 'sheet_1' } }, response);
  assert.equal(response.statusCode, 500);
  assert.equal(response.payload.error.message, 'Erreur interne du serveur Cloud Engine.');
  assert.doesNotMatch(JSON.stringify(response.payload), /secret SQL/);
});
