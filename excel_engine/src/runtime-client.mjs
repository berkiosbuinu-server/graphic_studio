/**
 * Client du runtime ExcelPro partagé.
 * Cloud : API /api/v1/runtime. Local : serveur loopback du excelpro-runner.
 * Les deux modes exécutent le VBA/formules dans le même moteur Rust.
 */
export class RunAppRuntimeError extends Error {
  constructor(message, status = 0, payload = null) {
    super(message);
    this.name = 'RunAppRuntimeError';
    this.status = status;
    this.payload = payload;
  }
}

export class RunAppRuntimeClient {
  constructor({ mode = 'cloud', cloudUrl = 'https://excelpro-api.berkios.online', localUrl = null,
    token = null, getToken = null, fetchImpl = globalThis.fetch } = {}) {
    if (!fetchImpl) throw new Error('Fetch indisponible dans cet environnement');
    this.mode = mode;
    this.cloudUrl = cloudUrl.replace(/\/$/, '');
    this.localUrl = localUrl?.replace(/\/$/, '') || null;
    this.token = token;
    this.getToken = getToken;
    this.fetch = fetchImpl;
    this.sessionId = null;
    this.runnerToken = null;
  }

  static cloud(options = {}) { return new RunAppRuntimeClient({ ...options, mode: 'cloud' }); }
  static local({ url, runnerToken, ...options }) {
    return new RunAppRuntimeClient({ ...options, mode: 'local', localUrl: url, token: runnerToken });
  }

  async _headers(extra = {}, local = false) {
    const token = this.getToken ? await this.getToken() : this.token;
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(local && token ? { 'x-runner-token': token } : {}),
      ...extra,
    };
  }

  async _request(path, { method = 'GET', body, headers = {}, local = false } = {}) {
    const base = local ? this.localUrl : this.cloudUrl;
    if (!base) throw new RunAppRuntimeError('Adresse du runtime local absente');
    const response = await this.fetch(`${base}${path}`, {
      method, headers: await this._headers(headers, local), ...(body !== undefined ? { body } : {}),
    });
    const type = response.headers?.get?.('content-type') || '';
    const payload = type.includes('json') ? await response.json() : await response.text();
    if (!response.ok) {
      const message = payload?.detail || payload?.error?.message || payload?.message || `Erreur runtime HTTP ${response.status}`;
      throw new RunAppRuntimeError(String(message), response.status, payload);
    }
    return payload;
  }

  async createPackage(workbookFile, { title = null } = {}) {
    if (this.mode !== 'cloud') throw new RunAppRuntimeError('La création du package source nécessite le service ExcelPro.');
    const form = new FormData();
    form.append('file', workbookFile, workbookFile.name || 'workbook.xlsm');
    if (title) form.append('title', title);
    const token = this.getToken ? await this.getToken() : this.token;
    const response = await this.fetch(`${this.cloudUrl}/api/v1/runtime/packages`, {
      method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form,
    });
    if (!response.ok) {
      let payload = null;
      try { payload = await response.json(); } catch {}
      throw new RunAppRuntimeError(payload?.detail || `Création RunApp impossible (${response.status})`, response.status, payload);
    }
    return response.blob();
  }

  async createSession(runappFile) {
    if (this.mode !== 'cloud') throw new RunAppRuntimeError('Le runner local est démarré avec le package .runapp décompressé');
    const form = new FormData();
    form.append('file', runappFile, runappFile.name || 'application.runapp');
    const result = await this._request('/api/v1/runtime/sessions', { method: 'POST', body: form });
    this.sessionId = result.session_id;
    return result;
  }

  async attachCloudSession(sessionId) {
    this.mode = 'cloud';
    this.sessionId = sessionId;
    return this.state();
  }

  async attachLocalRunner({ url, runnerToken }) {
    this.mode = 'local';
    this.localUrl = url.replace(/\/$/, '');
    this.token = runnerToken;
    this.sessionId = 'local';
    return this._request('/api/preview', { local: true });
  }

  async state() {
    if (this.mode === 'local') return this._request('/api/preview', { local: true });
    return this._sessionRequest('state');
  }

  async recalculate(edits = {}) {
    if (this.mode === 'local') return this._request('/api/recalc', { method: 'POST', body: JSON.stringify({ edits }), headers: { 'content-type': 'application/json' }, local: true });
    return this._sessionRequest('recalculate', { method: 'POST', body: JSON.stringify({ edits }) });
  }

  async executeMacro(macro, options = {}) {
    const body = { macro, edits: options.edits || {}, inputs: options.inputs || [], controls: options.controls || {},
      active_sheet: options.activeSheet || null, shown_forms: options.shownForms || [] };
    if (this.mode === 'local') return this._request('/api/macro', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' }, local: true });
    return this._sessionRequest('macros/execute', { method: 'POST', body: JSON.stringify(body) });
  }

  async executeAction(action, options = {}) {
    if (!action || action.engine !== 'berkios-excel-runtime' || action.type !== 'macro') {
      throw new RunAppRuntimeError('Action RunApp inconnue ou non prise en charge');
    }
    if (typeof action.entry !== 'string' || !action.entry) throw new RunAppRuntimeError('Point d’entrée VBA absent');
    return this.executeMacro(action.entry, options);
  }

  async formEvent(form, proc, options = {}) {
    const body = { form, proc, controls: options.controls || {}, edits: options.edits || {}, inputs: options.inputs || [],
      active_sheet: options.activeSheet || null, shown_forms: options.shownForms || [] };
    if (this.mode === 'local') return this._request('/api/form-event', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' }, local: true });
    return this._sessionRequest('forms/events', { method: 'POST', body: JSON.stringify(body) });
  }

  /** Hôte local persistant : valide des saisies (objet {"Feuille!A1": valeur}) dans la session (conservée entre deux lancements). */
  async sessionSet(edits) {
    if (this.mode !== 'local') throw new RunAppRuntimeError('Session persistante disponible uniquement avec l’hôte local');
    return this._request('/api/session/set', { method: 'POST', body: JSON.stringify({ edits }), headers: { 'content-type': 'application/json' }, local: true });
  }

  async sessionReset() {
    if (this.mode !== 'local') throw new RunAppRuntimeError('Session persistante disponible uniquement avec l’hôte local');
    return this._request('/api/session/reset', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' }, local: true });
  }

  async close() {
    if (this.mode === 'cloud' && this.sessionId) {
      await this._sessionRequest('', { method: 'DELETE' });
    } else if (this.mode === 'local') {
      await this._request('/api/quit', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' }, local: true });
    }
    this.sessionId = null;
  }

  _sessionRequest(suffix, options = {}) {
    if (!this.sessionId) throw new RunAppRuntimeError('Aucune session RunApp attachée');
    return this._request(`/api/v1/runtime/sessions/${this.sessionId}${suffix ? `/${suffix}` : ''}`, options);
  }
}

export function createRunAppRuntimeClient(options) {
  return new RunAppRuntimeClient(options);
}
