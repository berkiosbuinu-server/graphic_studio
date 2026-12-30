/**
 * Commandes BERKIOS de KPartage — SOURCE UNIQUE de vérité.
 * Le Bridge (exécution), le registre du compilateur (catalogue) et `kpartage.manifest.json` en sont tous dérivés.
 *
 * Permissions (à accorder explicitement dans le consentement du Bridge) :
 *   share.read      lire l'état, les listes et l'historique
 *   share.send      préparer et envoyer des éléments
 *   share.receive   activer la réception, accepter / refuser
 *   share.manage    appareils, favoris, blocage, nom, historique
 *   share.simulate  appareils simulés (développement uniquement)
 */
import { fail } from './errors.mjs';
import { VERSION } from './constants.mjs';
import { asJson, intIn } from './util.mjs';

const str = (a, i, label, max = 4096) => {
  const v = a[i];
  if (typeof v !== 'string' || !v || v.length > max || v.includes('\0')) throw fail('argument_invalide', `${label} invalide.`);
  return v;
};
const opt = (a, i, label, max = 4096) => (a[i] === undefined || a[i] === null || a[i] === '' ? undefined : str(a, i, label, max));
const optJson = (a, i, label) => (a[i] === undefined || a[i] === null || a[i] === '' ? {} : (asJson(a[i], label) ?? {}));
const truthy = (v) => v === undefined || v === true || ['true', 'vrai', 'oui', 'yes', '1', 1].includes(v);

const R = 'share.read', S = 'share.send', V = 'share.receive', M = 'share.manage', X = 'share.simulate';

/** [id, libellés [fr,en,es,sw], paramètres, retour, permission, exécuteur(runtime, args)] */
const TABLE = [
  ['partage-version', ['Retourne la version de KPartage', 'Return the KPartage version', 'Devuelve la versión de KPartage', 'Rudisha toleo la KPartage'], [], 'string', R, () => VERSION],
  ['partage-identite', ['Retourne la carte d’identité de cet appareil (à transmettre pour l’appairage)', 'Return this device identity card (to share for pairing)', 'Devuelve la tarjeta de identidad de este dispositivo (para el emparejamiento)', 'Rudisha kadi ya utambulisho ya kifaa hiki (kwa kuoanisha)'], [], 'object', R, (rt) => rt.engine.identite()],
  ['partage-etat', ['Résume l’état du partage (réception, appareils, offres)', 'Summarize the sharing state (reception, devices, offers)', 'Resume el estado del uso compartido (recepción, dispositivos, ofertas)', 'Fupisha hali ya ushirikishaji (upokeaji, vifaa, ofa)'], [], 'object', R, (rt) => rt.engine.etat()],
  ['partage-nom-definir', ['Définit le nom affiché de cet appareil', 'Set the display name of this device', 'Define el nombre visible de este dispositivo', 'Weka jina la kifaa hiki linaloonekana'], ['nom'], 'object', M, (rt, a) => rt.engine.definirNom(str(a, 0, 'Nom', 200))],

  ['partage-reception-activer', ['Active la réception (tous les appareils ou favoris uniquement)', 'Turn on reception (all devices or favorites only)', 'Activa la recepción (todos los dispositivos o solo favoritos)', 'Washa upokeaji (vifaa vyote au vipendwa pekee)'], ['mode?'], 'object', V, (rt, a) => rt.engine.activerReception(opt(a, 0, 'Mode', 20) ?? 'tous')],
  ['partage-reception-desactiver', ['Désactive la réception', 'Turn off reception', 'Desactiva la recepción', 'Zima upokeaji'], [], 'object', V, (rt) => rt.engine.desactiverReception()],
  ['partage-reception-mode', ['Retourne le mode de réception (inactif, favoris, tous)', 'Return the reception mode (inactif, favoris, tous)', 'Devuelve el modo de recepción (inactif, favoris, tous)', 'Rudisha hali ya upokeaji (inactif, favoris, tous)'], [], 'string', R, (rt) => rt.engine.modeReception()],

  ['partage-element-fichier', ['Prépare un fichier du workspace à partager (nom, taille, SHA-256)', 'Prepare a workspace file for sharing (name, size, SHA-256)', 'Prepara un archivo del espacio de trabajo para compartir (nombre, tamaño, SHA-256)', 'Andaa faili ya eneo la kazi kushirikisha (jina, ukubwa, SHA-256)'], ['chemin'], 'object', S, (rt, a) => rt.engine.elementFichier(str(a, 0, 'Chemin'))],
  ['partage-element-dossier', ['Prépare un dossier du workspace à partager (liste des fichiers et empreintes)', 'Prepare a workspace folder for sharing (file list and hashes)', 'Prepara una carpeta del espacio de trabajo para compartir (lista de archivos y huellas)', 'Andaa folda ya eneo la kazi kushirikisha (orodha ya faili na alama)'], ['chemin'], 'object', S, (rt, a) => rt.engine.elementDossier(str(a, 0, 'Chemin'))],
  ['partage-element-texte', ['Prépare un texte à partager (256 Kio maximum)', 'Prepare a text for sharing (256 KiB maximum)', 'Prepara un texto para compartir (máximo 256 KiB)', 'Andaa maandishi kushirikisha (KiB 256 juu zaidi)'], ['texte'], 'object', S, (rt, a) => rt.engine.elementTexte(str(a, 0, 'Texte', 400000))],
  ['partage-element-presse-papiers', ['Prépare le contenu texte du presse-papiers à partager', 'Prepare the clipboard text content for sharing', 'Prepara el contenido de texto del portapapeles para compartir', 'Andaa maandishi ya ubao wa kunakili kushirikisha'], ['texte'], 'object', S, (rt, a) => rt.engine.elementPressePapiers(str(a, 0, 'Texte', 400000))],
  ['partage-element-application', ['Prépare un paquet d’application (apk, exe, msi, dmg, deb…) à partager', 'Prepare an application package (apk, exe, msi, dmg, deb…) for sharing', 'Prepara un paquete de aplicación (apk, exe, msi, dmg, deb…) para compartir', 'Andaa kifurushi cha programu (apk, exe, msi, dmg, deb…) kushirikisha'], ['chemin', 'options?'], 'object', S, (rt, a) => rt.engine.elementApplication(str(a, 0, 'Chemin'), optJson(a, 1, 'Options'))],

  ['partage-offre-creer', ['Crée une offre de partage à partir d’éléments préparés', 'Create a share offer from prepared items', 'Crea una oferta para compartir a partir de elementos preparados', 'Unda ofa ya kushirikisha kutoka kwa vipengee vilivyoandaliwa'], ['items', 'options?'], 'object', S, (rt, a) => { const o = optJson(a, 1, 'Options'); return rt.engine.creerOffre({ items: a[0], message: o.message ?? '', vers: o.vers ?? null }); }],
  ['partage-offre-envoyer', ['Envoie une offre à un appareil appairé', 'Send an offer to a paired device', 'Envía una oferta a un dispositivo emparejado', 'Tuma ofa kwa kifaa kilichooanishwa'], ['offre', 'appareil?'], 'object', S, (rt, a) => rt.engine.envoyerOffre(str(a, 0, 'Offre', 100), opt(a, 1, 'Appareil', 100))],
  ['partage-offre-annuler', ['Annule une offre envoyée', 'Cancel a sent offer', 'Cancela una oferta enviada', 'Ghairi ofa iliyotumwa'], ['offre'], 'object', S, (rt, a) => rt.engine.annulerOffre(str(a, 0, 'Offre', 100))],
  ['partage-offre-lire', ['Lit une offre envoyée (statut, éléments) ou null', 'Read a sent offer (status, items) or null', 'Lee una oferta enviada (estado, elementos) o null', 'Soma ofa iliyotumwa (hali, vipengee) au null'], ['offre'], 'object|null', R, (rt, a) => rt.engine.lireOffre(str(a, 0, 'Offre', 100))],
  ['partage-offres-lister', ['Liste les offres envoyées, de la plus récente à la plus ancienne', 'List sent offers, newest first', 'Lista las ofertas enviadas, de la más reciente a la más antigua', 'Orodhesha ofa zilizotumwa, mpya kwanza'], ['statut?'], 'object[]', R, (rt, a) => rt.engine.offres({ statut: opt(a, 0, 'Statut', 20) })],

  ['partage-recu-lister', ['Liste les offres reçues, de la plus récente à la plus ancienne', 'List received offers, newest first', 'Lista las ofertas recibidas, de la más reciente a la más antigua', 'Orodhesha ofa zilizopokelewa, mpya kwanza'], ['statut?'], 'object[]', R, (rt, a) => rt.engine.recus({ statut: opt(a, 0, 'Statut', 20) })],
  ['partage-recu-accepter', ['Accepte une offre reçue et prépare sa destination (sans écraser)', 'Accept a received offer and prepare its destination (no overwrite)', 'Acepta una oferta recibida y prepara su destino (sin sobrescribir)', 'Kubali ofa iliyopokelewa na uandae mahali pa kuhifadhi (bila kubadilisha)'], ['offre', 'destination?'], 'object', V, (rt, a) => rt.engine.accepter(str(a, 0, 'Offre', 100), { destination: opt(a, 1, 'Destination') })],
  ['partage-recu-refuser', ['Refuse une offre reçue', 'Decline a received offer', 'Rechaza una oferta recibida', 'Kataa ofa iliyopokelewa'], ['offre', 'raison?'], 'object', V, (rt, a) => rt.engine.refuser(str(a, 0, 'Offre', 100), opt(a, 1, 'Raison', 200) ?? '')],
  ['partage-recu-textes', ['Retourne les textes et contenus de presse-papiers d’une offre reçue', 'Return the texts and clipboard contents of a received offer', 'Devuelve los textos y contenidos del portapapeles de una oferta recibida', 'Rudisha maandishi na yaliyomo ya ubao wa kunakili wa ofa iliyopokelewa'], ['offre'], 'object[]', V, (rt, a) => rt.engine.lireTextes(str(a, 0, 'Offre', 100))],
  ['partage-recu-element-terminer', ['Signale qu’un élément accepté est arrivé et vérifie sa taille et son SHA-256', 'Report that an accepted item has arrived and verify its size and SHA-256', 'Indica que un elemento aceptado ha llegado y verifica su tamaño y SHA-256', 'Ripoti kuwa kipengee kilichokubaliwa kimefika na uhakiki ukubwa na SHA-256'], ['offre', 'element', 'chemin?'], 'object', V, (rt, a) => rt.engine.marquerElementRecu(str(a, 0, 'Offre', 100), str(a, 1, 'Élément', 100), { chemin: opt(a, 2, 'Chemin') })],

  ['partage-appareil-enregistrer', ['Enregistre la carte d’un appareil et retourne son code d’appairage à comparer', 'Register a device card and return its pairing code to compare', 'Registra la tarjeta de un dispositivo y devuelve su código de emparejamiento', 'Sajili kadi ya kifaa na urudishe msimbo wa kuoanisha wa kulinganisha'], ['carte'], 'object', M, (rt, a) => rt.engine.enregistrerAppareil(a[0])],
  ['partage-appareil-lire', ['Lit un appareil connu, avec son code d’appairage s’il n’est pas encore vérifié', 'Read a known device, with its pairing code if not yet verified', 'Lee un dispositivo conocido, con su código de emparejamiento si aún no está verificado', 'Soma kifaa kinachojulikana, pamoja na msimbo wa kuoanisha ikiwa bado hakijathibitishwa'], ['appareil'], 'object', R, (rt, a) => rt.engine.appareil(str(a, 0, 'Appareil', 100))],
  ['partage-appareil-confirmer', ['Confirme l’appairage avec le code affiché sur l’autre appareil', 'Confirm pairing with the code shown on the other device', 'Confirma el emparejamiento con el código mostrado en el otro dispositivo', 'Thibitisha kuoanisha kwa msimbo unaoonyeshwa kwenye kifaa kingine'], ['appareil', 'code'], 'object', M, (rt, a) => rt.engine.confirmerAppareil(str(a, 0, 'Appareil', 100), str(a, 1, 'Code', 20))],
  ['partage-appareil-oublier', ['Oublie un appareil (supprime son appairage)', 'Forget a device (remove its pairing)', 'Olvida un dispositivo (elimina su emparejamiento)', 'Sahau kifaa (ondoa kuoanishwa kwake)'], ['appareil'], 'boolean', M, (rt, a) => rt.engine.oublierAppareil(str(a, 0, 'Appareil', 100))],
  ['partage-appareil-bloquer', ['Bloque ou débloque un appareil', 'Block or unblock a device', 'Bloquea o desbloquea un dispositivo', 'Zuia au fungulia kifaa'], ['appareil', 'bloquer?'], 'object', M, (rt, a) => rt.engine.bloquerAppareil(str(a, 0, 'Appareil', 100), truthy(a[1]))],
  ['partage-appareils-lister', ['Liste les appareils connus (tous, verifies, favoris, bloques)', 'List known devices (tous, verifies, favoris, bloques)', 'Lista los dispositivos conocidos (tous, verifies, favoris, bloques)', 'Orodhesha vifaa vinavyojulikana (tous, verifies, favoris, bloques)'], ['filtre?'], 'object[]', R, (rt, a) => rt.engine.appareils({ filtre: opt(a, 0, 'Filtre', 20) })],

  ['partage-favori-ajouter', ['Ajoute un appareil vérifié aux favoris', 'Add a verified device to favorites', 'Añade un dispositivo verificado a favoritos', 'Ongeza kifaa kilichothibitishwa kwenye vipendwa'], ['appareil'], 'object', M, (rt, a) => rt.engine.favoriAjouter(str(a, 0, 'Appareil', 100))],
  ['partage-favori-retirer', ['Retire un appareil des favoris', 'Remove a device from favorites', 'Quita un dispositivo de favoritos', 'Ondoa kifaa kwenye vipendwa'], ['appareil'], 'object', M, (rt, a) => rt.engine.favoriRetirer(str(a, 0, 'Appareil', 100))],
  ['partage-favoris-lister', ['Liste les appareils favoris', 'List favorite devices', 'Lista los dispositivos favoritos', 'Orodhesha vifaa vipendwa'], [], 'object[]', R, (rt) => rt.engine.favoris()],

  ['partage-historique-lister', ['Liste l’historique du partage, du plus récent au plus ancien', 'List the sharing history, newest first', 'Lista el historial de uso compartido, del más reciente al más antiguo', 'Orodhesha historia ya ushirikishaji, mpya kwanza'], ['limit?', 'evenement?'], 'object[]', R, (rt, a) => rt.engine.historique({ limite: a[0] === undefined || a[0] === '' ? 50 : intIn(a[0], 'Limite', 1, 1000), evenement: opt(a, 1, 'Événement', 60) })],
  ['partage-historique-effacer', ['Efface l’historique du partage et retourne le nombre d’entrées supprimées', 'Clear the sharing history and return the number of removed entries', 'Borra el historial de uso compartido y devuelve el número de entradas eliminadas', 'Futa historia ya ushirikishaji na urudishe idadi ya rekodi zilizofutwa'], [], 'integer', M, (rt) => rt.engine.effacerHistorique()],
  ['partage-purger', ['Expire les offres périmées et nettoie les éléments et offres terminées anciennes', 'Expire stale offers and clean up old items and finished offers', 'Expira las ofertas caducadas y limpia elementos y ofertas terminadas antiguas', 'Maliza muda wa ofa zilizopitwa na uondoe vipengee na ofa zilizokamilika za zamani'], [], 'object', M, (rt) => rt.engine.purger()],

  ['partage-simulation-creer', ['Crée un appareil de test appairé qui répond automatiquement (développement)', 'Create a paired test device that answers automatically (development)', 'Crea un dispositivo de prueba emparejado que responde automáticamente (desarrollo)', 'Unda kifaa cha majaribio kilichooanishwa kinachojibu kiotomatiki (uundaji)'], ['nom', 'options?'], 'object', X, (rt, a) => rt.creerSimulation(str(a, 0, 'Nom', 200), optJson(a, 1, 'Options'))],
  ['partage-simulation-envoyer', ['Fait envoyer du texte par un appareil de test vers cet appareil (développement)', 'Make a test device send text to this device (development)', 'Hace que un dispositivo de prueba envíe texto a este dispositivo (desarrollo)', 'Fanya kifaa cha majaribio kitume maandishi kwa kifaa hiki (uundaji)'], ['appareil', 'items'], 'object', X, (rt, a) => rt.simulationEnvoyer(str(a, 0, 'Appareil', 100), a[1])],
];

export const COMMANDS = Object.freeze(TABLE.map(([id, labels, parameters, returns, permission, run]) => Object.freeze({
  id, labels: Object.freeze({ fr: labels[0], en: labels[1], es: labels[2], sw: labels[3] }), parameters: Object.freeze(parameters), returns, permission, run,
})));

export const COMMAND_IDS = Object.freeze(COMMANDS.map((c) => c.id));
export const PERMISSIONS = Object.freeze([R, S, V, M, X]);
const byId = new Map(COMMANDS.map((c) => [c.id, c]));

/** Exécute une commande sur un `KPartageRuntime`. Résultat au format du Bridge : `{ value }`. */
export async function executeKPartageCommand(runtime, id, args = []) {
  const command = byId.get(id);
  if (!command) throw fail('command_unavailable', `Commande KPartage inconnue : ${String(id).slice(0, 80)}`, 501);
  if (!Array.isArray(args) || args.length > 8) throw fail('invalid_arguments', 'Fournissez une liste de 0 à 8 arguments.');
  const required = command.parameters.filter((p) => !p.endsWith('?')).length;
  if (args.length < required) throw fail('argument_manquant', `${id} attend au moins ${required} argument(s).`);
  const value = await command.run(runtime, args);
  return { value };
}

/** Manifeste natif dérivé de la table (voir scripts/generate-manifest.mjs). */
export function buildManifest() {
  return {
    format: 'berkios-native-library/1', id: 'kpartage', version: VERSION,
    title: 'KPartage — moteur de partage Berkios',
    description: 'Moteur de partage natif : appareils appairés (X25519, code à 6 chiffres), favoris, mode de réception, offres signées, boîte de réception, historique. Fichiers, dossiers, texte, presse-papiers et applications. Aucune dépendance externe ; le transport est fourni par KConnect et KTransfer.',
    license: 'MIT', runtime: { node: '>=22' }, permissions: [...PERMISSIONS],
    commands: COMMANDS.map((c) => ({ id: c.id, labels: { ...c.labels }, parameters: [...c.parameters], returns: c.returns, permission: c.permission, execution: 'bridge' })),
  };
}
