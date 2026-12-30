/**
 * Commandes BERKIOS de KConnect — source unique (Bridge, registre du compilateur et manifeste en sont dérivés).
 * Permissions : `connect.read` (état, listes, instructions, ping) et `connect.manage` (démarrer l'écoute réseau,
 * visibilité, recherche active, appairage). Ces commandes s'appliquent au KPartageRuntime fourni par le Bridge.
 */
import { fail } from '../../kpartage/src/errors.mjs';
import { asJson } from '../../kpartage/src/util.mjs';
import { KConnect, VERSION } from './connect.mjs';
import { LIAISON_TYPES, liaisonInstructions } from './liaisons.mjs';

const str = (a, i, label, max = 4096) => { const v = a[i]; if (typeof v !== 'string' || !v || v.length > max || v.includes('\0')) throw fail('argument_invalide', `${label} invalide.`); return v; };
const intArg = (v, label, min, max) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && /^\d{1,6}$/.test(v.trim()) ? Number(v) : NaN); if (!Number.isInteger(n) || n < min || n > max) throw fail('argument_invalide', `${label} doit être un entier entre ${min} et ${max}.`); return n; };
const optJson = (a, i, label) => (a[i] === undefined || a[i] === null || a[i] === '' ? {} : (asJson(a[i], label) ?? {}));
const truthy = (v) => v === true || ['true', 'vrai', 'oui', 'yes', '1', 1].includes(v);

const R = 'connect.read', M = 'connect.manage';
const INSTANCES = new WeakMap();
/** Un KConnect par runtime. `rt.kconnectOptions` permet d'ajuster (tests, hôtes) : { allowPublic, cibles, intervalMs }. */
export function getKConnect(rt) {
  let k = INSTANCES.get(rt);
  if (!k) { k = new KConnect(rt.engine, rt.kconnectOptions ?? {}); INSTANCES.set(rt, k); }
  return k;
}
export async function arreterKConnect(rt) { const k = INSTANCES.get(rt); if (k) await k.arreter(); }

const TABLE = [
  ['connect-version', ['Retourne la version de KConnect', 'Return the KConnect version', 'Devuelve la versión de KConnect', 'Rudisha toleo la KConnect'], [], 'string', R, () => VERSION],
  ['connect-etat', ['Résume l’état de KConnect (écoute, visibilité, appairage, voisins)', 'Summarize the KConnect state (listening, visibility, pairing, neighbors)', 'Resume el estado de KConnect (escucha, visibilidad, emparejamiento, vecinos)', 'Fupisha hali ya KConnect (usikilizaji, kuonekana, kuoanisha, majirani)'], [], 'object', R, (rt) => getKConnect(rt).etat()],
  ['connect-demarrer', ['Démarre l’écoute réseau local et la découverte (invisible par défaut)', 'Start local network listening and discovery (hidden by default)', 'Inicia la escucha de red local y el descubrimiento (oculto por defecto)', 'Anza usikilizaji wa mtandao wa ndani na ugunduzi (umefichwa kwa chaguo-msingi)'], ['options?'], 'object', M, (rt, a) => { const o = optJson(a, 0, 'Options'); return getKConnect(rt).demarrer({ ...(o.port !== undefined ? { port: intArg(o.port, 'port', 0, 65535) } : {}), ...(o.udp !== undefined ? { udpPort: intArg(o.udp, 'udp', 0, 65535) } : {}), visible: truthy(o.visible) }); }],
  ['connect-arreter', ['Arrête l’écoute réseau et la découverte', 'Stop network listening and discovery', 'Detiene la escucha de red y el descubrimiento', 'Simamisha usikilizaji wa mtandao na ugunduzi'], [], 'object', M, (rt) => getKConnect(rt).arreter()],
  ['connect-visibilite', ['Rend cet appareil visible ou invisible aux autres appareils du réseau', 'Make this device visible or hidden to other devices on the network', 'Hace este dispositivo visible u oculto para otros dispositivos de la red', 'Fanya kifaa hiki kionekane au kifichwe kwa vifaa vingine vya mtandao'], ['visible'], 'object', M, (rt, a) => getKConnect(rt).setVisible(truthy(a[0]))],
  ['connect-liaisons', ['Liste les interfaces réseau locales avec leur type estimé (Wi-Fi, hotspot, Wi-Fi Direct, Bluetooth, Ethernet)', 'List local network interfaces with their estimated type (Wi-Fi, hotspot, Wi-Fi Direct, Bluetooth, Ethernet)', 'Lista las interfaces de red locales con su tipo estimado (Wi-Fi, hotspot, Wi-Fi Direct, Bluetooth, Ethernet)', 'Orodhesha violesura vya mtandao vya ndani na aina vinavyokadiriwa (Wi-Fi, hotspot, Wi-Fi Direct, Bluetooth, Ethernet)'], [], 'object[]', R, (rt) => getKConnect(rt).liaisons()],
  ['connect-liaison-instructions', ['Explique comment utiliser un type de liaison (wifi, ethernet, hotspot, wifi-direct, bluetooth) et ce que Berkios peut ou non faire', 'Explain how to use a link type (wifi, ethernet, hotspot, wifi-direct, bluetooth) and what Berkios can or cannot do', 'Explica cómo usar un tipo de enlace (wifi, ethernet, hotspot, wifi-direct, bluetooth) y qué puede o no hacer Berkios', 'Eleza jinsi ya kutumia aina ya muunganisho (wifi, ethernet, hotspot, wifi-direct, bluetooth) na Berkios inaweza au haiwezi kufanya nini'], ['type'], 'object', R, (rt, a) => liaisonInstructions(str(a, 0, 'Type', 30))],
  ['connect-voisins', ['Liste les appareils découverts ou ajoutés sur le réseau local', 'List devices discovered or added on the local network', 'Lista los dispositivos descubiertos o añadidos en la red local', 'Orodhesha vifaa vilivyogunduliwa au kuongezwa kwenye mtandao wa ndani'], [], 'object[]', R, (rt) => getKConnect(rt).voisins()],
  ['connect-rechercher', ['Lance une recherche active et retourne les voisins trouvés', 'Run an active search and return the neighbors found', 'Lanza una búsqueda activa y devuelve los vecinos encontrados', 'Anzisha utafutaji amilifu na urudishe majirani waliopatikana'], ['delayMs?'], 'object[]', M, (rt, a) => getKConnect(rt).rechercher(a[0] === undefined || a[0] === '' ? 1500 : intArg(a[0], 'délai', 100, 10000))],
  ['connect-point-ajouter', ['Ajoute un voisin à partir de son adresse IP et de son port (saisie manuelle ou QR code)', 'Add a neighbor from its IP address and port (manual entry or QR code)', 'Añade un vecino a partir de su dirección IP y puerto (entrada manual o código QR)', 'Ongeza jirani kutoka anwani yake ya IP na mlango (uingizaji kwa mkono au msimbo wa QR)'], ['adresse', 'port'], 'object', M, (rt, a) => getKConnect(rt).ajouterPoint(str(a, 0, 'Adresse', 64), intArg(a[1], 'port', 1, 65535))],
  ['connect-appairage-ouvrir', ['Ouvre une fenêtre d’appairage pendant laquelle un voisin peut échanger sa carte avec cet appareil', 'Open a pairing window during which a neighbor can exchange its card with this device', 'Abre una ventana de emparejamiento en la que un vecino puede intercambiar su tarjeta con este dispositivo', 'Fungua dirisha la kuoanisha ambamo jirani anaweza kubadilishana kadi na kifaa hiki'], ['duration?'], 'object', M, (rt, a) => getKConnect(rt).ouvrirAppairage(a[0] === undefined || a[0] === '' ? 120 : intArg(a[0], 'durée', 10, 600))],
  ['connect-appairage-fermer', ['Ferme la fenêtre d’appairage', 'Close the pairing window', 'Cierra la ventana de emparejamiento', 'Funga dirisha la kuoanisha'], [], 'object', M, (rt) => getKConnect(rt).fermerAppairage()],
  ['connect-appairer', ['Échange les cartes avec un voisin et retourne l’appareil avec son code à comparer', 'Exchange cards with a neighbor and return the device with its code to compare', 'Intercambia tarjetas con un vecino y devuelve el dispositivo con su código para comparar', 'Badilishana kadi na jirani na urudishe kifaa pamoja na msimbo wake wa kulinganisha'], ['voisin'], 'object', M, (rt, a) => getKConnect(rt).appairer(str(a, 0, 'Voisin', 100))],
  ['connect-ping', ['Teste la joignabilité d’un appareil et mesure la latence en millisecondes', 'Test whether a device is reachable and measure latency in milliseconds', 'Comprueba si un dispositivo es accesible y mide la latencia en milisegundos', 'Jaribu kama kifaa kinapatikana na upime ucheleweshaji kwa milisekunde'], ['appareil'], 'object', R, (rt, a) => getKConnect(rt).ping(str(a, 0, 'Appareil', 100))],
];

export const COMMANDS = Object.freeze(TABLE.map(([id, l, parameters, returns, permission, run]) => Object.freeze({ id, labels: Object.freeze({ fr: l[0], en: l[1], es: l[2], sw: l[3] }), parameters: Object.freeze(parameters), returns, permission, run })));
export const COMMAND_IDS = Object.freeze(COMMANDS.map((c) => c.id));
export const PERMISSIONS = Object.freeze([R, M]);
const byId = new Map(COMMANDS.map((c) => [c.id, c]));

export async function executeKConnectCommand(runtime, id, args = []) {
  const command = byId.get(id);
  if (!command) throw fail('command_unavailable', `Commande KConnect inconnue : ${String(id).slice(0, 80)}`, 501);
  if (!Array.isArray(args) || args.length > 8) throw fail('invalid_arguments', 'Fournissez une liste de 0 à 8 arguments.');
  const required = command.parameters.filter((p) => !p.endsWith('?')).length;
  if (args.length < required) throw fail('argument_manquant', `${id} attend au moins ${required} argument(s).`);
  return { value: await command.run(runtime, args) };
}

export function buildManifest() {
  return {
    format: 'berkios-native-library/1', id: 'kconnect', version: VERSION,
    title: 'KConnect — connexion et découverte Berkios',
    description: 'Transport IP (TCP) et découverte (UDP) pour KPartage : Wi-Fi, Ethernet, point d’accès mobile, Wi-Fi Direct et partage Bluetooth une fois la liaison établie par le système. Réseau local uniquement par défaut, trames chiffrées pour les appareils vérifiés. Ne crée pas de point d’accès et ne pilote pas Bluetooth/Wi-Fi Direct (hôte requis).',
    license: 'MIT', runtime: { node: '>=22' }, permissions: [...PERMISSIONS], requires: ['kpartage'],
    commands: COMMANDS.map((c) => ({ id: c.id, labels: { ...c.labels }, parameters: [...c.parameters], returns: c.returns, permission: c.permission, execution: 'bridge' })),
  };
}
export { LIAISON_TYPES };
