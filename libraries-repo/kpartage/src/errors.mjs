/** Erreurs de KPartage : `code` stable (lisible par machine), `status` compatible avec le Bridge. */
export class KPartageError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'KPartageError';
    this.code = code;
    this.status = status;
  }
}

export const fail = (code, message, status = 400) => new KPartageError(code, message, status);
