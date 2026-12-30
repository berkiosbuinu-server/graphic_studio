/** Constantes et limites de KPartage. Toutes les limites sont surchargeables à la création du moteur. */
export const VERSION = '1.0.0';
export const PROTOCOL_VERSION = 1;
export const STATE_FORMAT = 'kpartage-state/1';

export const RECEPTION_MODES = Object.freeze(['inactif', 'favoris', 'tous']);
export const ITEM_TYPES = Object.freeze(['fichier', 'dossier', 'texte', 'presse-papiers', 'application']);
export const PLATFORMS = Object.freeze(['windows', 'macos', 'linux', 'android', 'ios', 'web', 'simulation', 'inconnue']);

export const OFFER_STATUS_OUT = Object.freeze(['brouillon', 'en-file', 'envoyee', 'acceptee', 'refusee', 'annulee', 'expiree', 'terminee', 'echec']);
export const OFFER_STATUS_IN = Object.freeze(['en-attente', 'acceptee', 'refusee', 'annulee', 'expiree', 'terminee']);

const KIB = 1024;
export const DEFAULT_LIMITS = Object.freeze({
  maxTextBytes: 256 * KIB,          // texte / presse-papiers transportés dans l'enveloppe
  maxMessageLength: 500,            // message joint à une offre
  maxDeviceNameLength: 64,
  maxItems: 200,                    // éléments par offre
  maxFolderEntries: 5000,           // fichiers par dossier partagé
  maxFolderDepth: 16,
  maxFileBytes: 4 * 1024 * 1024 * KIB, // 4 Gio par fichier
  maxEnvelopeBytes: 1024 * KIB,     // taille d'une enveloppe JSON
  maxDevices: 200,
  maxHistory: 1000,
  maxPendingInbox: 100,
  maxPendingPerSender: 20,
  maxOffers: 500,
  maxElements: 500,
  elementTtlMs: 60 * 60 * 1000,
  offerTtlMs: 24 * 60 * 60 * 1000,
  keepFinishedMs: 30 * 24 * 60 * 60 * 1000,
  pairingMaxAttempts: 5,
  pairingLockMs: 10 * 60 * 1000,
  seenEnvelopes: 500,
});
