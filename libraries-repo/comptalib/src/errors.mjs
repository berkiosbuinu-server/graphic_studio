/** Erreurs de comptaLib : `code` stable (lisible par machine), `status` compatible avec le Bridge. */
export class ComptaError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'ComptaError';
    this.code = code;
    this.status = status;
  }
}

export const fail = (code, message, status = 400) => new ComptaError(code, message, status);
