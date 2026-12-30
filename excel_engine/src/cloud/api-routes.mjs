/** Register Express-compatible routes. Authentication and authorization are mandatory host middleware. */
export function registerCloudApiRoutes(router, { repositoryForRequest, authenticate, authorize, basePath = '/v1/excel-cloud', onError = () => {} } = {}) {
  if (!router || typeof repositoryForRequest !== 'function') throw new Error('Router et repositoryForRequest sont requis.');
  if (typeof authenticate !== 'function' || typeof authorize !== 'function') throw new Error('Les middlewares authenticate et authorize sont obligatoires.');
  const auth = authenticate;
  const read = authorize('excel-cloud:read');
  const write = authorize('excel-cloud:write');
  for (const [name, middleware] of [['authenticate', auth], ['read authorization', read], ['write authorization', write]]) {
    if (typeof middleware !== 'function') throw new Error(`Middleware ${name} invalide.`);
  }
  const run = handler => async (req, res) => {
    try { await handler(req, res, repositoryForRequest(req)); }
    catch (error) {
      onError(error, req);
      const known = ['NOT_FOUND', 'CONFLICT', 'VALIDATION'].includes(error.code);
      const status = error.code === 'NOT_FOUND' ? 404 : error.code === 'CONFLICT' ? 409 : error.code === 'VALIDATION' ? 422 : 500;
      res.status(status).json({ error: { code: known ? error.code : 'INTERNAL', message: known ? error.message : 'Erreur interne du serveur Cloud Engine.' } });
    }
  };
  const root = `${basePath}/:sourceId/records`;
  router.get(root, auth, read, run(async (req, res, repo) => {
    const limit = req.query?.limit === undefined ? 100 : Number(req.query.limit);
    const offset = req.query?.offset === undefined ? 0 : Number(req.query.offset);
    if (!Number.isInteger(limit) || limit < 1 || limit > 500 || !Number.isInteger(offset) || offset < 0) throw Object.assign(new Error('Pagination invalide.'), { code: 'VALIDATION' });
    let filters = {};
    if (req.query?.filters) {
      try { filters = JSON.parse(req.query.filters); }
      catch { throw Object.assign(new Error('Filtres JSON invalides.'), { code: 'VALIDATION' }); }
    }
    if (!filters || typeof filters !== 'object' || Array.isArray(filters)) throw Object.assign(new Error('Filtres invalides.'), { code: 'VALIDATION' });
    const result = await repo.list(req.params.sourceId, { limit, offset, filters, orderBy: req.query?.orderBy, direction: req.query?.direction });
    res.json(result);
  }));
  router.get(`${root}/:id`, auth, read, run(async (req, res, repo) => {
    const record = await repo.get(req.params.sourceId, req.params.id);
    if (!record) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Enregistrement introuvable.' } });
    res.json({ data: record });
  }));
  router.post(root, auth, write, run(async (req, res, repo) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw Object.assign(new Error('Corps JSON invalide.'), { code: 'VALIDATION' });
    const data = await repo.insert(req.params.sourceId, req.body);
    res.status(201).json({ data });
  }));
  router.patch(`${root}/:id`, auth, write, run(async (req, res, repo) => {
    const { expectedVersion, ...values } = req.body || {};
    if (!Number.isInteger(expectedVersion) || !Object.keys(values).length) throw Object.assign(new Error('expectedVersion et au moins un champ sont requis.'), { code: 'VALIDATION' });
    const data = await repo.update(req.params.sourceId, req.params.id, expectedVersion, values);
    res.json({ data });
  }));
  router.delete(`${root}/:id`, auth, write, run(async (req, res, repo) => {
    const expectedVersion = Number(req.body?.expectedVersion ?? req.query?.expectedVersion);
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) throw Object.assign(new Error('expectedVersion est requis.'), { code: 'VALIDATION' });
    const data = await repo.delete(req.params.sourceId, req.params.id, expectedVersion);
    res.json({ data });
  }));
  return router;
}
