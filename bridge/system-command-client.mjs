/** Client asynchrone du Bridge pour les commandes du registre système. */
export class BerkiosSystemClient {
  constructor({ baseUrl = 'http://127.0.0.1:3000', token, permissions = [], fetchImpl = globalThis.fetch, timeoutMs = 10000 } = {}) {
    if (typeof token !== 'string' || !token.trim()) throw new TypeError('Le jeton du Bridge est obligatoire.');
    if (!Array.isArray(permissions) || permissions.some(p => typeof p !== 'string')) throw new TypeError('permissions doit être une liste de chaînes.');
    if (typeof fetchImpl !== 'function') throw new TypeError('Une implémentation fetch est requise.');
    this.baseUrl = String(baseUrl).replace(/\/+$/, '');
    this.token = token;
    this.permissions = [...new Set(permissions)];
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async commands({ domain } = {}) {
    return this.#post('/api/system/commands', domain ? { domain } : {});
  }

  async resolve(name, language = 'fr') {
    return this.#post('/api/system/resolve', { name, language });
  }

  async execute(command, args = [], { permissions = this.permissions } = {}) {
    if (!Array.isArray(args)) throw new TypeError('args doit être une liste.');
    const result = await this.#post('/api/system/execute', { command, args, grantedPermissions: permissions });
    return result.result;
  }

  async #post(route, payload) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetch(`${this.baseUrl}${route}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload), signal: controller.signal,
      });
      let data;
      try { data = await response.json(); } catch { data = {}; }
      if (!response.ok) {
        const error = new Error(data.message || data.error || `Erreur Bridge HTTP ${response.status}`);
        error.status = response.status;
        error.code = data.error || 'bridge_request_failed';
        error.requiredPermission = data.requiredPermission;
        throw error;
      }
      return data;
    } finally { clearTimeout(timer); }
  }
}
