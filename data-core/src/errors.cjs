"use strict";
/** Erreur de la couche de données, avec un code stable (utilisé par ApiBerkios pour choisir le statut HTTP). */
class BerkiosDataError extends Error {
  /** @param {"NOT_FOUND"|"CONFLICT"|"VALIDATION"|"UNSYNCED"|"INTERNAL"} code */
  constructor(code, message) { super(message); this.name = "BerkiosDataError"; this.code = code; }
}
const HTTP_STATUS = { NOT_FOUND: 404, CONFLICT: 409, VALIDATION: 422, UNSYNCED: 503, INTERNAL: 500 };
module.exports = { BerkiosDataError, HTTP_STATUS };
