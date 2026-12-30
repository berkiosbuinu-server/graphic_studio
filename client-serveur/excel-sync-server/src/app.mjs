import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { createAuthRouter } from './modules/auth/auth.routes.mjs';

export function createApp({ pool, config, logger = console }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy || false);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.corsOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Request-Id');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(origin && !config.corsOrigins.includes(origin) ? 403 : 204);
    next();
  });
  app.use(express.json({ limit: config.bodyLimit, strict: true }));
  const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: { code: 'RATE_LIMITED', message: 'Trop de tentatives. Réessayez dans 15 minutes.' } } });
  const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: { code: 'RATE_LIMITED', message: 'Trop de créations de compte. Réessayez plus tard.' } } });
  app.get('/health/live', (_req, res) => res.json({ status: 'ok', service: 'berkios-excel-sync', timestamp: new Date().toISOString() }));
  app.get('/health/ready', async (_req, res) => {
    try { await pool.query('SELECT 1'); res.json({ status: 'ready', database: 'connected', timestamp: new Date().toISOString() }); }
    catch (error) { logger.error?.('Readiness database check failed:', error.message); res.status(503).json({ status: 'not_ready', database: 'unavailable' }); }
  });
  app.get('/api/v1/excel-sync/server/status', async (_req, res) => {
    try { await pool.query('SELECT 1'); res.json({ service: 'BERKIOS Excel Sync', version: '0.2.0', status: 'operational', database: 'connected', capabilities: { authentication: 'available', companies: 'available', workbooks: 'planned', synchronization: 'planned', websocket: 'planned' } }); }
    catch { res.status(503).json({ service: 'BERKIOS Excel Sync', status: 'degraded', database: 'unavailable' }); }
  });
  app.use('/api/v1/excel-sync/auth', createAuthRouter({ pool, config, loginLimiter, registerLimiter }));
  app.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route introuvable.' } }));
  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Corps de requête trop volumineux.' } });
    if (err instanceof SyntaxError && 'body' in err) return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'JSON invalide.' } });
    logger.error?.('Unhandled HTTP error:', err?.message || err);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Erreur interne du serveur.' } });
  });
  return app;
}
