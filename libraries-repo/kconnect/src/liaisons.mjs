/**
 * Liaisons réseau : adresses privées, classification des interfaces (Wi-Fi, hotspot, Wi-Fi Direct, Bluetooth, Ethernet)
 * et instructions. Tout ce qui est « estimé » l'est d'après le NOM et le sous-réseau de l'interface : le système ne dit pas
 * toujours comment une interface a été créée.
 */
import net from 'node:net';
import os from 'node:os';
import { fail } from '../../kpartage/src/errors.mjs';

/** Adresses acceptées par défaut : réseau local uniquement (RFC 1918, lien local, boucle locale, ULA IPv6). */
export function isPrivateAddress(ip) {
  if (typeof ip !== 'string') return false;
  let a = ip.trim().toLowerCase();
  if (a.startsWith('::ffff:') && net.isIPv4(a.slice(7))) a = a.slice(7);
  if (net.isIPv4(a)) {
    const [p, q] = a.split('.').map(Number);
    return p === 10 || p === 127 || (p === 169 && q === 254) || (p === 172 && q >= 16 && q <= 31) || (p === 192 && q === 168);
  }
  if (net.isIPv6(a)) return a === '::1' || a.startsWith('fe8') || a.startsWith('fe9') || a.startsWith('fea') || a.startsWith('feb') || a.startsWith('fc') || a.startsWith('fd');
  return false;
}

export function checkEndpoint(adresse, port, { allowPublic = false } = {}) {
  if (typeof adresse !== 'string' || !net.isIP(adresse)) throw fail('adresse_invalide', 'Fournissez une adresse IP (pas un nom d\'hôte).');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw fail('port_invalide', 'Port invalide (1-65535).');
  if (!allowPublic && !isPrivateAddress(adresse)) throw fail('adresse_publique', 'Adresse hors réseau local refusée.', 403);
  return { adresse, port };
}

const ipToInt = (ip) => ip.split('.').reduce((n, o) => (n << 8 | Number(o)) >>> 0, 0);
const intToIp = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');

export function broadcastOf(address, netmask) {
  if (!net.isIPv4(address) || !net.isIPv4(netmask)) return null;
  return intToIp((ipToInt(address) | (~ipToInt(netmask) >>> 0)) >>> 0);
}

/** Classe une interface. `estime` vaut toujours vrai : c'est une heuristique, jamais une certitude. */
export function classifyInterface(name, address) {
  const n = String(name);
  if (/bnep|bt-?pan|bluetooth/i.test(n)) return { type: 'bluetooth', indice: 'nom d\'interface (partage de connexion Bluetooth)' };
  if (/p2p|wi-?fi ?direct|wfd/i.test(n)) return { type: 'wifi-direct', indice: 'nom d\'interface' };
  if (/^(ap\d|softap|swlan|ap0)|hotspot|local area connection\*/i.test(n)) return { type: 'hotspot', indice: 'nom d\'interface' };
  if (/^192\.168\.137\./.test(address) || /^192\.168\.43\./.test(address) || /^172\.20\.10\./.test(address)) return { type: 'hotspot', indice: 'sous-réseau typique d\'un point d\'accès mobile (Windows, Android ou iOS)' };
  if (/^(wl|wlan|wlp|wi-?fi|wireless)/i.test(n)) return { type: 'wifi', indice: 'nom d\'interface' };
  if (/^(en\d|eth|enp|ens|ethernet)/i.test(n)) return { type: /^en\d$/.test(n) ? 'wifi-ou-ethernet' : 'ethernet', indice: 'nom d\'interface' };
  return { type: 'inconnue', indice: 'nom d\'interface non reconnu' };
}

export function listLiaisons(interfaces = os.networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(interfaces)) {
    for (const i of list ?? []) {
      if (i.internal || i.family !== 'IPv4') continue;
      const c = classifyInterface(name, i.address);
      out.push({ interface: name, adresse: i.address, masque: i.netmask, diffusion: broadcastOf(i.address, i.netmask), type: c.type, estime: true, indice: c.indice });
    }
  }
  return out;
}

const INSTRUCTIONS = {
  wifi: { statut: 'disponible', resume: 'Les deux appareils sont sur le même réseau Wi-Fi.', etapes: ['Connectez les deux appareils au même réseau Wi-Fi (pas un réseau « invités » qui isole les appareils).', 'Démarrez KConnect sur les deux (connect-demarrer) et activez la visibilité (connect-visibilite) sur celui à trouver.', 'Lancez connect-rechercher, puis connect-appairer pour échanger les cartes et comparer le code.'] },
  ethernet: { statut: 'disponible', resume: 'Même réseau local filaire (ou filaire + Wi-Fi du même routeur).', etapes: ['Branchez les deux appareils au même réseau local.', 'Suivez les mêmes étapes que pour le Wi-Fi.'] },
  hotspot: { statut: 'indirect', resume: 'Berkios ne crée pas le point d\'accès : le système l\'active, KConnect l\'utilise ensuite comme un réseau IP.', etapes: ['Sur un appareil, activez le point d\'accès mobile du système (Windows : Paramètres > Point d\'accès mobile ; Android/iOS : partage de connexion).', 'Connectez l\'autre appareil à ce point d\'accès.', 'Sur les deux, démarrez KConnect : la découverte fonctionne sur ce sous-réseau comme sur n\'importe quel Wi-Fi.'], limite: 'Créer ou configurer un point d\'accès demande des droits système et une commande système, que les commandes Berkios n\'exécutent pas par sécurité.' },
  'wifi-direct': { statut: 'indirect', resume: 'Une fois le groupe Wi-Fi Direct formé par le système, l\'interface obtient une adresse IP et KConnect la voit.', etapes: ['Formez le groupe avec les réglages du système (Android : Wi-Fi > Wi-Fi Direct ; Windows : Ajouter un appareil).', 'Vérifiez avec connect-liaisons qu\'une interface de type wifi-direct (ou une adresse locale) apparaît.', 'Démarrez KConnect sur les deux appareils.'], limite: 'L\'établissement du groupe (découverte des pairs Wi-Fi Direct, négociation) n\'est pas pilotable depuis Node ; il faut un plugin de l\'hôte (application Android/Flutter).' },
  bluetooth: { statut: 'hote-requis', resume: 'Aucune pile Bluetooth n\'est accessible depuis le Bridge Node sans module natif.', etapes: ['Option immédiate : activer le partage de connexion Bluetooth (PAN) du système, qui donne une interface IP utilisable par KConnect.', 'Option native : une application hôte (Android/iOS/Flutter) fournit un transport Bluetooth respectant le contrat de transport de KPartage (send, onReceive) et le branche avec attacherTransport().'], limite: 'KConnect 1.0 ne contient pas de transport Bluetooth natif.' },
};

export function liaisonInstructions(type) {
  const key = String(type ?? '').toLowerCase();
  const i = INSTRUCTIONS[key];
  if (!i) throw fail('type_invalide', `Type de liaison : ${Object.keys(INSTRUCTIONS).join(', ')}.`);
  return { type: key, ...i };
}
export const LIAISON_TYPES = Object.freeze(Object.keys(INSTRUCTIONS));
