import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { hashPassword, verifyPassword, signAccessToken, newRefreshToken, sha256 } from './crypto.mjs';
import { createAuthenticate } from '../../middleware/authenticate.mjs';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = value => String(value || '').trim().toLowerCase();
const publicUser = row => ({ id: row.id, email: row.email, displayName: row.display_name, status: row.status });

async function issueSession(client, user, req, config) {
  const refreshToken = newRefreshToken();
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + config.refreshTokenTtlDays * 86400_000);
  await client.query(`INSERT INTO user_sessions (id, user_id, refresh_token_hash, device_id, device_label, ip_address, user_agent, expires_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [sessionId, user.id, sha256(refreshToken), req.body?.deviceId || null, req.body?.deviceLabel || null, req.ip || null, req.get('user-agent') || null, expiresAt]);
  return { accessToken: signAccessToken(user, config), refreshToken, tokenType: 'Bearer', expiresIn: config.accessTokenTtlSeconds, sessionId };
}

export function createAuthRouter({ pool, config, loginLimiter, registerLimiter }) {
  const router = Router();
  const authenticate = createAuthenticate({ config, pool });

  router.post('/register', registerLimiter, async (req, res, next) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    const displayName = String(req.body?.displayName || '').trim();
    const companyName = String(req.body?.companyName || '').trim();
    if (!emailPattern.test(email) || email.length > 254) return res.status(400).json({ error: { code: 'INVALID_EMAIL', message: 'Adresse e-mail invalide.' } });
    if (typeof password !== 'string' || password.length < 12 || password.length > 128) return res.status(400).json({ error: { code: 'WEAK_PASSWORD', message: 'Le mot de passe doit contenir entre 12 et 128 caractères.' } });
    if (displayName.length < 2 || displayName.length > 160) return res.status(400).json({ error: { code: 'INVALID_DISPLAY_NAME', message: 'Le nom doit contenir entre 2 et 160 caractères.' } });
    if (companyName.length < 2 || companyName.length > 180) return res.status(400).json({ error: { code: 'INVALID_COMPANY_NAME', message: 'Le nom de l’entreprise doit contenir entre 2 et 180 caractères.' } });
    const slugBase = companyName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'entreprise';
    const passwordHash = await hashPassword(password);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const userResult = await client.query(`INSERT INTO users(email, display_name, password_hash) VALUES ($1,$2,$3) RETURNING id,email,display_name,status`, [email, displayName, passwordHash]);
      const user = userResult.rows[0];
      const companyResult = await client.query(`INSERT INTO companies(name, slug) VALUES ($1, $2 || '-' || substr(gen_random_uuid()::text,1,8)) RETURNING id,name,slug`, [companyName, slugBase]);
      const company = companyResult.rows[0];
      await client.query(`INSERT INTO company_members(company_id,user_id,role,status) VALUES ($1,$2,'owner','active')`, [company.id, user.id]);
      await client.query(`INSERT INTO audit_logs(company_id,actor_user_id,action,resource_type,resource_id,metadata,ip_address) VALUES ($1,$2,'auth.register','company',$3,'{}'::jsonb,$4)`, [company.id, user.id, company.id, req.ip || null]);
      const tokens = await issueSession(client, user, req, config);
      await client.query('COMMIT');
      return res.status(201).json({ user: publicUser(user), company, ...tokens });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      if (error.code === '23505' && error.constraint === 'users_email_lower_uq') return res.status(409).json({ error: { code: 'EMAIL_ALREADY_EXISTS', message: 'Un compte existe déjà avec cette adresse e-mail.' } });
      return next(error);
    } finally { client.release(); }
  });

  router.post('/login', loginLimiter, async (req, res, next) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!emailPattern.test(email) || typeof password !== 'string' || password.length > 128) return res.status(400).json({ error: { code: 'INVALID_CREDENTIALS_FORMAT', message: 'Identifiants invalides.' } });
    try {
      const result = await pool.query(`SELECT id,email,display_name,password_hash,status FROM users WHERE lower(email)=$1`, [email]);
      const user = result.rows[0];
      const valid = user ? await verifyPassword(password, user.password_hash) : await verifyPassword(password, 'invalid');
      if (!user || !valid || user.status !== 'active') return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Adresse e-mail ou mot de passe incorrect.' } });
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('UPDATE users SET last_login_at=now(), updated_at=now() WHERE id=$1', [user.id]);
        const tokens = await issueSession(client, user, req, config);
        await client.query(`INSERT INTO audit_logs(actor_user_id,action,resource_type,resource_id,metadata,ip_address) VALUES ($1,'auth.login','session',$2,'{}'::jsonb,$3)`, [user.id, tokens.sessionId, req.ip || null]);
        await client.query('COMMIT');
        return res.json({ user: publicUser(user), ...tokens });
      } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
      finally { client.release(); }
    } catch (error) { return next(error); }
  });

  router.post('/refresh', async (req, res, next) => {
    const token = req.body?.refreshToken;
    if (typeof token !== 'string' || token.length < 40 || token.length > 256) return res.status(400).json({ error: { code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token invalide.' } });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(`SELECT s.id,s.user_id,u.email,u.display_name,u.status FROM user_sessions s JOIN users u ON u.id=s.user_id WHERE s.refresh_token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now() FOR UPDATE OF s`, [sha256(token)]);
      const session = found.rows[0];
      if (!session || session.status !== 'active') { await client.query('ROLLBACK'); return res.status(401).json({ error: { code: 'INVALID_REFRESH_TOKEN', message: 'Session expirée ou révoquée.' } }); }
      const refreshToken = newRefreshToken();
      const expiresAt = new Date(Date.now() + config.refreshTokenTtlDays * 86400_000);
      await client.query(`UPDATE user_sessions SET refresh_token_hash=$1,expires_at=$2 WHERE id=$3`, [sha256(refreshToken), expiresAt, session.id]);
      const user = { id: session.user_id, email: session.email };
      const accessToken = signAccessToken(user, config);
      await client.query('COMMIT');
      return res.json({ accessToken, refreshToken, tokenType: 'Bearer', expiresIn: config.accessTokenTtlSeconds, sessionId: session.id });
    } catch (error) { await client.query('ROLLBACK').catch(() => {}); return next(error); }
    finally { client.release(); }
  });

  router.post('/logout', async (req, res, next) => {
    const token = req.body?.refreshToken;
    if (typeof token !== 'string' || token.length > 256) return res.status(400).json({ error: { code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token invalide.' } });
    try {
      await pool.query(`UPDATE user_sessions SET revoked_at=now() WHERE refresh_token_hash=$1 AND revoked_at IS NULL`, [sha256(token)]);
      return res.json({ success: true, message: 'Session révoquée.' });
    } catch (error) { return next(error); }
  });

  router.get('/me', authenticate, async (req, res, next) => {
    try {
      const companies = await pool.query(`SELECT c.id,c.name,c.slug,cm.role FROM company_members cm JOIN companies c ON c.id=cm.company_id WHERE cm.user_id=$1 AND cm.status='active' AND c.status='active' ORDER BY c.name`, [req.auth.userId]);
      return res.json({ user: publicUser(req.user), companies: companies.rows.map(x => ({ id:x.id,name:x.name,slug:x.slug,role:x.role })) });
    } catch (error) { return next(error); }
  });
  return router;
}
