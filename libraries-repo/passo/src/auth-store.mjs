import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import passo from './index.mjs';

const sha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');
const normalizeName = value => {
  if (typeof value !== 'string') throw new TypeError('Identifiant invalide.');
  const name = value.trim();
  if (!/^[\p{L}\p{N}_.@-]{3,80}$/u.test(name)) throw new TypeError('Identifiant : 3 à 80 caractères (lettres, chiffres, . _ @ -).');
  return name;
};
const validatePassword = password => {
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password, 'utf8') > 1024)
    throw new TypeError('Le mot de passe doit contenir au moins 12 caractères et au plus 1024 octets UTF-8.');
};

export class PassoAuthStore {
  constructor({ filename = './passo-auth.sqlite', sessionTtlMs = 8 * 60 * 60 * 1000,
    maxAttempts = 5, windowMs = 15 * 60 * 1000, lockMs = 15 * 60 * 1000, now = () => Date.now() } = {}) {
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('maxAttempts invalide.');
    this.sessionTtlMs = sessionTtlMs; this.maxAttempts = maxAttempts; this.windowMs = windowMs; this.lockMs = lockMs; this.now = now;
    this.db = new DatabaseSync(filename);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY, username TEXT UNIQUE, email TEXT UNIQUE,
        password_hash TEXT NOT NULL, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
      CREATE TABLE IF NOT EXISTS auth_attempts (
        identity_key TEXT PRIMARY KEY, window_started_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL, locked_until INTEGER NOT NULL DEFAULT 0
      );`);
    // Migration additive pour les bases Passo antérieures.
    try { this.db.exec('ALTER TABLE users ADD COLUMN username TEXT'); } catch (e) { if (!/duplicate column/i.test(String(e.message))) throw e; }
  }

  async enregistrer(username, password) {
    const name = normalizeName(username); validatePassword(password);
    const hash = await passo.hacher(password);
    try { this.db.prepare('INSERT INTO users(username,password_hash,created_at) VALUES(?,?,?)').run(name, hash, this.now()); }
    catch (e) { if (/UNIQUE/i.test(String(e.message))) throw new Error('Utilisateur déjà existant.'); throw e; }
    return { cree: true, utilisateur: name };
  }
  async inscrire(email, password) {
    const value = normalizeName(email); validatePassword(password);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new TypeError('Adresse e-mail invalide.');
    const hash = await passo.hacher(password);
    try { this.db.prepare('INSERT INTO users(email,password_hash,created_at) VALUES(?,?,?)').run(value.toLowerCase(), hash, this.now()); }
    catch (e) { if (/UNIQUE/i.test(String(e.message))) throw new Error('Compte déjà existant.'); throw e; }
    return { cree: true };
  }
  #key(identity, ip) { return sha256(`${String(identity).trim().toLowerCase()}\0${String(ip ?? 'unknown').slice(0,128)}`); }
  #checkLock(key) {
    const row = this.db.prepare('SELECT * FROM auth_attempts WHERE identity_key=?').get(key);
    const now = this.now();
    if (!row) return false;
    if (row.locked_until > now) return true;
    if (now - row.window_started_at > this.windowMs) this.db.prepare('DELETE FROM auth_attempts WHERE identity_key=?').run(key);
    return false;
  }
  #failedAttempt(key) {
    const now = this.now(), row = this.db.prepare('SELECT * FROM auth_attempts WHERE identity_key=?').get(key);
    if (!row || now - row.window_started_at > this.windowMs) {
      this.db.prepare(`INSERT INTO auth_attempts(identity_key,window_started_at,attempts,locked_until) VALUES(?,?,1,0)
        ON CONFLICT(identity_key) DO UPDATE SET window_started_at=excluded.window_started_at,attempts=1,locked_until=0`).run(key, now); return;
    }
    const attempts = row.attempts + 1;
    this.db.prepare('UPDATE auth_attempts SET attempts=?,locked_until=? WHERE identity_key=?').run(attempts, attempts >= this.maxAttempts ? now + this.lockMs : row.locked_until, key);
  }
  async #login(identity, password, column, { ip = 'unknown' } = {}) {
    const FAIL = { ok: false, message: 'Identifiants incorrects ou accès temporairement limité.' };
    let name;
    try { name = normalizeName(identity); } catch { return FAIL; }
    const key = this.#key(name, ip);
    if (this.#checkLock(key)) return FAIL;
    const user = this.db.prepare(`SELECT id,password_hash,username,email FROM users WHERE ${column}=?`).get(column === 'email' ? name.toLowerCase() : name);
    let valid = false;
    if (user && typeof password === 'string' && password.length > 0) valid = await passo.verifierSansErreur(password, user.password_hash);
    else if (typeof password === 'string' && password.length > 0) {
      const dummy = '$passo$pbkdf2-sha256$eyJpdGVyYXRpb25zIjo2MDAwMDAsImRpZ2VzdCI6InNoYTI1NiIsImtleUxlbmd0aCI6MzJ9$MDEyMzQ1Njc4OWFiY2RlZg$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
      await passo.verifierSansErreur(password, dummy);
    }
    if (!valid) { this.#failedAttempt(key); return FAIL; }
    this.db.prepare('DELETE FROM auth_attempts WHERE identity_key=?').run(key);
    // Mise à niveau transparente des empreintes dont le coût PBKDF2 est devenu insuffisant.
    if (passo.besoinMiseAJour(user.password_hash)) {
      const upgraded = await passo.hacher(password);
      this.db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(upgraded, user.id);
    }
    this.purgerSessions();
    const token = randomBytes(32).toString('base64url'), now = this.now(), expiresAt = now + this.sessionTtlMs;
    this.db.prepare('INSERT INTO sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(sha256(token), user.id, now, expiresAt);
    return { ok: true, token, expiresAt, utilisateur: user.username ?? user.email };
  }
  authentifier(username, password, options) { return this.#login(username, password, 'username', options); }
  connecter(email, password, options) { return this.#login(email, password, 'email', options); }
  verifierSession(token) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 256) return null;
    const row = this.db.prepare(`SELECT u.id,COALESCE(u.username,u.email) AS utilisateur,s.expires_at FROM sessions s
      JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?`).get(sha256(token), this.now());
    return row ? { id: row.id, utilisateur: row.utilisateur, expiresAt: row.expires_at } : null;
  }
  revoquerSession(token) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 256) return false;
    return Number(this.db.prepare('UPDATE sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL').run(this.now(), sha256(token)).changes) > 0;
  }
  /** Supprime les sessions expirées ou révoquées et les compteurs de tentatives périmés. Retourne le nombre de sessions supprimées. */
  purgerSessions() {
    const now = this.now();
    const n = Number(this.db.prepare('DELETE FROM sessions WHERE expires_at<=? OR revoked_at IS NOT NULL').run(now).changes);
    this.db.prepare('DELETE FROM auth_attempts WHERE locked_until<=? AND window_started_at<?').run(now, now - this.windowMs);
    return n;
  }
  /** Révoque toutes les sessions actives d'un utilisateur (identifiant ou e-mail). Retourne le nombre de sessions révoquées. */
  revoquerSessionsUtilisateur(identite) {
    let name; try { name = normalizeName(identite); } catch { return 0; }
    const user = this.db.prepare('SELECT id FROM users WHERE username=? OR email=?').get(name, name.toLowerCase());
    if (!user) return 0;
    return Number(this.db.prepare('UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').run(this.now(), user.id).changes);
  }
  /** Change le mot de passe après vérification de l'ancien, puis révoque toutes les sessions de l'utilisateur. */
  async changerMotDePasse(identite, ancien, nouveau, options) {
    const check = await this.#verifyOnly(identite, ancien, options);
    if (!check) return { ok: false, message: 'Identifiants incorrects ou accès temporairement limité.' };
    validatePassword(nouveau);
    this.db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(await passo.hacher(nouveau), check.id);
    this.db.prepare('UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').run(this.now(), check.id);
    return { ok: true };
  }
  async #verifyOnly(identite, password, { ip = 'unknown' } = {}) {
    let name; try { name = normalizeName(identite); } catch { return null; }
    const key = this.#key(name, ip);
    if (this.#checkLock(key)) return null;
    const user = this.db.prepare('SELECT id,password_hash FROM users WHERE username=? OR email=?').get(name, name.toLowerCase());
    const ok = user && typeof password === 'string' && password.length > 0 && await passo.verifierSansErreur(password, user.password_hash);
    if (!ok) { this.#failedAttempt(key); return null; }
    this.db.prepare('DELETE FROM auth_attempts WHERE identity_key=?').run(key);
    return user;
  }
  fermer() { this.db.close(); }
}
export default PassoAuthStore;
