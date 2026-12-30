import { verifyAccessToken } from '../modules/auth/crypto.mjs';

export function createAuthenticate({ config, pool }) {
  return async function authenticate(req, res, next) {
    const value = req.headers.authorization || '';
    if (!value.startsWith('Bearer ')) return res.status(401).json({ error: { code: 'AUTH_REQUIRED', message: 'Authentification requise.' } });
    try {
      const claims = verifyAccessToken(value.slice(7), config);
      const result = await pool.query(`SELECT id, email, display_name, status FROM users WHERE id = $1`, [claims.sub]);
      const user = result.rows[0];
      if (!user || user.status !== 'active') return res.status(401).json({ error: { code: 'ACCOUNT_UNAVAILABLE', message: 'Compte indisponible.' } });
      req.auth = { userId: user.id, email: user.email };
      req.user = user;
      return next();
    } catch (error) {
      if (error?.code === 'AUTH_DB') return next(error);
      return res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Jeton invalide ou expiré.' } });
    }
  };
}
