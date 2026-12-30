/** Erreurs de ftpLab : `code` stable (lisible par machine), `status` compatible avec le Bridge. */
export class FtpLabError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'FtpLabError';
    this.code = code;
    this.status = status;
  }
}
export const fail = (code, message, status = 400) => new FtpLabError(code, message, status);
