const asInt = (value, fallback, min, max, name) => {
  const parsed = value == null || value === '' ? fallback : Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new Error(`${name} doit être un entier entre ${min} et ${max}.`);
  return parsed;
};

export function loadConfig(env = process.env) {
  const port = asInt(env.PORT, 9200, 1, 65535, 'PORT');
  const poolMax = asInt(env.DB_POOL_MAX, 10, 1, 100, 'DB_POOL_MAX');
  const bodyLimit = env.JSON_BODY_LIMIT || '10mb';
  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error('DATABASE_URL est obligatoire.');
  let parsed;
  try { parsed = new URL(databaseUrl); } catch { throw new Error('DATABASE_URL doit être une URL PostgreSQL valide.'); }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) throw new Error('DATABASE_URL doit utiliser le protocole postgres:// ou postgresql://.');
  const jwtSecret = env.JWT_SECRET || '';
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET doit contenir au moins 32 caractères.');
  const accessTokenTtlSeconds = asInt(env.ACCESS_TOKEN_TTL_SECONDS, 900, 60, 86400, 'ACCESS_TOKEN_TTL_SECONDS');
  const refreshTokenTtlDays = asInt(env.REFRESH_TOKEN_TTL_DAYS, 30, 1, 365, 'REFRESH_TOKEN_TTL_DAYS');
  const origins = (env.CORS_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
  return Object.freeze({
    nodeEnv: env.NODE_ENV || 'development', host: env.HOST || '127.0.0.1', port,
    databaseUrl, poolMax, dbSsl: env.DB_SSL === 'true', corsOrigins: origins, bodyLimit,
    jwtSecret, accessTokenTtlSeconds, refreshTokenTtlDays, trustProxy: env.TRUST_PROXY === 'true',
  });
}
