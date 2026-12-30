import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config/env.mjs';
const base = { DATABASE_URL: 'postgresql://user:pass@localhost:5432/db', JWT_SECRET: 'secret-de-test-qui-depasse-trente-deux-caracteres' };
test('configuration valide', () => { const c = loadConfig(base); assert.equal(c.port, 9200); assert.equal(c.accessTokenTtlSeconds, 900); });
test('DATABASE_URL obligatoire', () => assert.throws(() => loadConfig({ JWT_SECRET: base.JWT_SECRET }), /DATABASE_URL/));
test('JWT_SECRET obligatoire et suffisamment long', () => assert.throws(() => loadConfig({ DATABASE_URL: base.DATABASE_URL }), /JWT_SECRET/));
test('PORT invalide', () => assert.throws(() => loadConfig({ ...base, PORT: '70000' }), /PORT/));
