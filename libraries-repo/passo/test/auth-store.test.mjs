import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassoAuthStore } from '../src/auth-store.mjs';

function setup(options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'passo-auth-'));
  let now = 1_800_000_000_000;
  const store = new PassoAuthStore({ filename: join(dir, 'test.sqlite'), algorithm: 'pbkdf2-sha256',
    now: () => now, maxAttempts: 2, windowMs: 60_000, lockMs: 120_000, ...options });
  return { store, cleanup: () => { store.fermer(); rmSync(dir, { recursive: true, force: true }); }, advance: ms => { now += ms; } };
}

test('SQLite inscription, connexion, session et révocation', async () => {
  const t = setup();
  try {
    await t.store.inscrire('Test@Example.com', 'PhraseDePasseTresLongue!2026');
    const login = await t.store.connecter('test@example.com', 'PhraseDePasseTresLongue!2026', { ip: '127.0.0.1' });
    assert.equal(login.ok, true);
    assert.ok(t.store.verifierSession(login.token));
    assert.equal(t.store.revoquerSession(login.token), true);
    assert.equal(t.store.verifierSession(login.token), null);
  } finally { t.cleanup(); }
});

test('rate limiting bloque temporairement les essais incorrects', async () => {
  const t = setup();
  try {
    await t.store.inscrire('test@example.com', 'PhraseDePasseTresLongue!2026');
    await t.store.connecter('test@example.com', 'mauvais', { ip: '127.0.0.1' });
    await t.store.connecter('test@example.com', 'mauvais', { ip: '127.0.0.1' });
    const blocked = await t.store.connecter('test@example.com', 'PhraseDePasseTresLongue!2026', { ip: '127.0.0.1' });
    assert.equal(blocked.ok, false);
    t.advance(121_000);
    const allowed = await t.store.connecter('test@example.com', 'PhraseDePasseTresLongue!2026', { ip: '127.0.0.1' });
    assert.equal(allowed.ok, true);
  } finally { t.cleanup(); }
});

test('identifiant invalide : réponse générique, sans exception', async () => {
  const t = setup();
  try {
    const r = await t.store.authentifier('a', 'PhraseDePasseTresLongue!2026');
    assert.equal(r.ok, false);
  } finally { t.cleanup(); }
});

test('purge des sessions expirées et révocation par utilisateur', async () => {
  const t = setup({ sessionTtlMs: 1000 });
  try {
    await t.store.enregistrer('alice', 'PhraseDePasseTresLongue!2026');
    const a = await t.store.authentifier('alice', 'PhraseDePasseTresLongue!2026');
    const b = await t.store.authentifier('alice', 'PhraseDePasseTresLongue!2026');
    assert.equal(t.store.revoquerSessionsUtilisateur('alice'), 2);
    assert.equal(t.store.verifierSession(a.token), null);
    t.advance(5000);
    assert.equal(t.store.purgerSessions(), 2);
    assert.equal(t.store.verifierSession(b.token), null);
  } finally { t.cleanup(); }
});

test('changement de mot de passe : ancien refusé, sessions révoquées', async () => {
  const t = setup();
  try {
    await t.store.enregistrer('bob', 'PhraseDePasseTresLongue!2026');
    const s = await t.store.authentifier('bob', 'PhraseDePasseTresLongue!2026');
    assert.equal((await t.store.changerMotDePasse('bob', 'mauvais', 'NouvellePhraseTresLongue!2027')).ok, false);
    assert.equal((await t.store.changerMotDePasse('bob', 'PhraseDePasseTresLongue!2026', 'NouvellePhraseTresLongue!2027')).ok, true);
    assert.equal(t.store.verifierSession(s.token), null);
    assert.equal((await t.store.authentifier('bob', 'PhraseDePasseTresLongue!2026')).ok, false);
    assert.equal((await t.store.authentifier('bob', 'NouvellePhraseTresLongue!2027')).ok, true);
  } finally { t.cleanup(); }
});

test('connexion avec une ancienne empreinte : mise à niveau transparente', async () => {
  const t = setup();
  try {
    const { default: passo } = await import('../src/index.mjs');
    await t.store.enregistrer('carol', 'PhraseDePasseTresLongue!2026');
    const weak = await passo.hacher('PhraseDePasseTresLongue!2026', { params: { iterations: 100000 } });
    t.store.db.prepare('UPDATE users SET password_hash=? WHERE username=?').run(weak, 'carol');
    assert.equal((await t.store.authentifier('carol', 'PhraseDePasseTresLongue!2026')).ok, true);
    const row = t.store.db.prepare('SELECT password_hash h FROM users WHERE username=?').get('carol');
    assert.equal(passo.besoinMiseAJour(row.h), false);
  } finally { t.cleanup(); }
});
