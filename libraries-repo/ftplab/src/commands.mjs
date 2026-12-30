/**
 * Commandes BERKIOS de ftpLab — source unique (Bridge, registre du compilateur et manifeste en sont dérivés).
 * Permissions : `ftp.connect` (ouvrir/fermer une session), `ftp.read` (lister, lire, télécharger),
 * `ftp.write` (téléverser, créer, renommer, supprimer). Les fichiers locaux restent confinés au dossier de travail.
 */
import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { rename, rm, stat } from 'node:fs/promises';
import { Readable, Writable } from 'node:stream';
import { fail } from './errors.mjs';
import { FtpClient, MAX_TEXT_BYTES, SECURITES } from './client.mjs';

export const VERSION = '1.0.0';
export const DEFAULT_MAX_TRANSFER_BYTES = 100 * 1024 * 1024;
export const MAX_SESSIONS = 8;
export const IDLE_MS = 10 * 60 * 1000;

const C = 'ftp.connect', R = 'ftp.read', W = 'ftp.write';

function parseOptions(value) {
  if (value === undefined || value === null || value === '') return {};
  let v = value;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { throw fail('options_invalides', 'Les options doivent être un objet ou son texte JSON.'); } }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw fail('options_invalides', 'Les options doivent être un objet.');
  return v;
}
const str = (a, i, label) => { const v = a[i]; if (typeof v !== 'string' || !v) throw fail('argument_invalide', `${label} invalide.`); return v; };
const truthy = (v) => v === true || ['true', 'vrai', 'oui', 'yes', '1', 1].includes(v);

/** Une instance par dossier de travail : ses sessions FTP, ses limites et son confinement des fichiers locaux. */
export class FtpLab {
  /** @param {object} ctx { resolveLocal(chemin) → chemin absolu confiné, autoriserReseauPrive, maxOctets } */
  constructor(ctx = {}) {
    this.resolveLocal = ctx.resolveLocal ?? (() => { throw fail('fichiers_locaux_indisponibles', 'Aucun dossier local confiné n’est configuré.', 501); });
    this.allowPrivate = ctx.autoriserReseauPrive === true;
    this.maxBytes = ctx.maxOctets ?? DEFAULT_MAX_TRANSFER_BYTES;
    this.sessions = new Map();
  }
  get(id) {
    const s = this.sessions.get(typeof id === 'string' ? id : '');
    if (!s) throw fail('session_inconnue', 'Session FTP inconnue ou fermée : ouvrez-en une avec ftp-connecter.', 404);
    if (s.client.closedError) { this.drop(id); throw fail('session_inconnue', 'Session FTP fermée (connexion perdue ou délai dépassé).', 404); }
    this.touch(s);
    return s;
  }
  touch(s) {
    clearTimeout(s.timer);
    s.timer = setTimeout(() => { void this.close(s.id); }, IDLE_MS); s.timer.unref?.();
  }
  drop(id) { const s = this.sessions.get(id); if (s) { clearTimeout(s.timer); this.sessions.delete(id); } }
  async close(id) { const s = this.sessions.get(id); this.drop(id); if (s) await s.client.disconnect(); }
  async closeAll() { await Promise.all([...this.sessions.keys()].map((id) => this.close(id))); }
  info(s) { return { session: s.id, hote: s.client.host, port: s.client.port, utilisateur: s.client.user, securite: s.client.securite, chiffre: s.client.tls }; }

  async connecter(host, user, password, options) {
    if (this.sessions.size >= MAX_SESSIONS) throw fail('trop_de_sessions', `${MAX_SESSIONS} sessions FTP ouvertes au maximum : fermez-en une (ftp-deconnecter).`, 429);
    const o = parseOptions(options);
    const client = new FtpClient({
      hote: host, port: o.port, securite: o.securite, verifierCertificat: o.verifierCertificat === undefined ? true : truthy(o.verifierCertificat),
      timeoutMs: o.timeoutMs, autoriserReseauPrive: this.allowPrivate,
    });
    await client.connect({ utilisateur: user, motDePasse: password });
    const s = { id: randomUUID(), client, timer: null };
    this.sessions.set(s.id, s); this.touch(s);
    let repertoire = ''; try { repertoire = await client.run(() => client.pwd()); } catch { /* facultatif */ }
    return { ...this.info(s), repertoire, fonctions: [...client.features].sort() };
  }

  async telecharger(id, remote, local, options) {
    const { client } = this.get(id); const o = parseOptions(options);
    const target = this.resolveLocal(local);
    const exists = await stat(target).then(() => true, () => false);
    if (exists && !truthy(o.ecraser)) throw fail('fichier_existe', 'Le fichier local existe déjà (option ecraser pour le remplacer).', 409);
    const tmp = `${target}.ftplab-${randomUUID().slice(0, 8)}.part`;
    try {
      const octets = await client.run(() => client.download(remote, createWriteStream(tmp, { flags: 'wx', mode: 0o600 }), this.maxBytes));
      await rename(tmp, target);
      return { distant: remote, local, octets };
    } catch (e) { await rm(tmp, { force: true }); throw e; }
  }
  async televerser(id, local, remote) {
    const { client } = this.get(id);
    const source = this.resolveLocal(local);
    const info = await stat(source).catch(() => null);
    if (!info?.isFile()) throw fail('fichier_introuvable', 'Le fichier local est introuvable.', 404);
    if (info.size > this.maxBytes) throw fail('fichier_trop_volumineux', `Fichier trop volumineux (${Math.round(this.maxBytes / 1048576)} Mio maximum).`, 413);
    const octets = await client.run(() => client.upload(createReadStream(source), remote, this.maxBytes));
    return { local, distant: remote, octets };
  }
  async lireTexte(id, remote) {
    const { client } = this.get(id); const chunks = [];
    let total = 0;
    const sink = new Writable({ write(chunk, _e, cb) { total += chunk.length; if (total > MAX_TEXT_BYTES) return cb(fail('fichier_trop_volumineux', 'Lecture de texte limitée à 1 Mio : utilisez ftp-telecharger.', 413)); chunks.push(chunk); cb(); } });
    await client.run(() => client.download(remote, sink, MAX_TEXT_BYTES));
    return Buffer.concat(chunks).toString('utf8');
  }
  async ecrireTexte(id, remote, text) {
    const { client } = this.get(id);
    if (typeof text !== 'string') throw fail('argument_invalide', 'Texte invalide.');
    const buf = Buffer.from(text, 'utf8');
    if (buf.length > MAX_TEXT_BYTES) throw fail('fichier_trop_volumineux', 'Texte limité à 1 Mio : utilisez ftp-televerser.', 413);
    const octets = await client.run(() => client.upload(Readable.from([buf]), remote, MAX_TEXT_BYTES));
    return { distant: remote, octets };
  }
}

const S = ['session'];
const TABLE = [
  ['ftp-version', ['Retourne la version de ftpLab', 'Return the ftpLab version', 'Devuelve la versión de ftpLab', 'Rudisha toleo la ftpLab'], [], 'string', R, () => VERSION],
  ['ftp-connecter', ['Ouvre une session FTP/FTPS (TLS explicite par défaut) et retourne son identifiant', 'Open an FTP/FTPS session (explicit TLS by default) and return its id', 'Abre una sesión FTP/FTPS (TLS explícito por defecto) y devuelve su identificador', 'Fungua kipindi cha FTP/FTPS (TLS dhahiri kwa chaguo-msingi) na urudishe kitambulisho chake'], ['hote', 'utilisateur?', 'mot-de-passe?', 'options?'], 'object', C, (l, a) => l.connecter(str(a, 0, 'hôte'), a[1], a[2], a[3])],
  ['ftp-deconnecter', ['Ferme une session FTP', 'Close an FTP session', 'Cierra una sesión FTP', 'Funga kipindi cha FTP'], S, 'object', C, async (l, a) => { l.get(str(a, 0, 'session')); await l.close(a[0]); return { fermee: true }; }],
  ['ftp-sessions', ['Liste les sessions FTP ouvertes', 'List open FTP sessions', 'Lista las sesiones FTP abiertas', 'Orodhesha vipindi vya FTP vilivyofunguliwa'], [], 'object[]', R, (l) => [...l.sessions.values()].map((s) => l.info(s))],
  ['ftp-etat', ['Décrit une session FTP (hôte, chiffrement, répertoire courant)', 'Describe an FTP session (host, encryption, current directory)', 'Describe una sesión FTP (host, cifrado, directorio actual)', 'Eleza kipindi cha FTP (mwenyeji, usimbaji, saraka ya sasa)'], S, 'object', R, async (l, a) => { const s = l.get(str(a, 0, 'session')); return { ...l.info(s), repertoire: await s.client.run(() => s.client.pwd()), fonctions: [...s.client.features].sort() }; }],
  ['ftp-ping', ['Teste la session (NOOP) et mesure la latence en millisecondes', 'Test the session (NOOP) and measure latency in milliseconds', 'Prueba la sesión (NOOP) y mide la latencia en milisegundos', 'Jaribu kipindi (NOOP) na upime ucheleweshaji kwa milisekunde'], S, 'object', R, async (l, a) => { const s = l.get(str(a, 0, 'session')); return { ms: await s.client.run(() => s.client.noop()) }; }],
  ['ftp-repertoire', ['Retourne le répertoire distant courant', 'Return the current remote directory', 'Devuelve el directorio remoto actual', 'Rudisha saraka ya mbali ya sasa'], S, 'string', R, (l, a) => { const { client } = l.get(str(a, 0, 'session')); return client.run(() => client.pwd()); }],
  ['ftp-aller-a', ['Change le répertoire distant courant et retourne le nouveau', 'Change the current remote directory and return the new one', 'Cambia el directorio remoto actual y devuelve el nuevo', 'Badilisha saraka ya mbali ya sasa na urudishe mpya'], [...S, 'chemin'], 'string', R, (l, a) => { const { client } = l.get(str(a, 0, 'session')); return client.run(() => client.cwd(str(a, 1, 'chemin'))); }],
  ['ftp-lister', ['Liste un répertoire distant (nom, type, taille, date)', 'List a remote directory (name, type, size, date)', 'Lista un directorio remoto (nombre, tipo, tamaño, fecha)', 'Orodhesha saraka ya mbali (jina, aina, ukubwa, tarehe)'], [...S, 'chemin?'], 'object[]', R, (l, a) => { const { client } = l.get(str(a, 0, 'session')); return client.run(() => client.list(a[1])); }],
  ['ftp-taille', ['Retourne la taille d’un fichier distant en octets', 'Return the size of a remote file in bytes', 'Devuelve el tamaño de un archivo remoto en bytes', 'Rudisha ukubwa wa faili la mbali kwa baiti'], [...S, 'chemin'], 'integer', R, (l, a) => { const { client } = l.get(str(a, 0, 'session')); return client.run(() => client.size(str(a, 1, 'chemin'))); }],
  ['ftp-modifie-le', ['Retourne la date de modification (ISO, UTC) d’un fichier distant', 'Return the modification date (ISO, UTC) of a remote file', 'Devuelve la fecha de modificación (ISO, UTC) de un archivo remoto', 'Rudisha tarehe ya kubadilishwa (ISO, UTC) ya faili la mbali'], [...S, 'chemin'], 'string', R, (l, a) => { const { client } = l.get(str(a, 0, 'session')); return client.run(() => client.mdtm(str(a, 1, 'chemin'))); }],
  ['ftp-telecharger', ['Télécharge un fichier distant vers le dossier de travail (refuse d’écraser sauf option)', 'Download a remote file into the workspace (refuses to overwrite unless asked)', 'Descarga un archivo remoto en la carpeta de trabajo (no sobrescribe salvo opción)', 'Pakua faili la mbali kwenye eneo la kazi (haliandiki juu isipokuwa kwa chaguo)'], [...S, 'distant', 'local', 'options?'], 'object', R, (l, a) => l.telecharger(str(a, 0, 'session'), str(a, 1, 'fichier distant'), str(a, 2, 'fichier local'), a[3])],
  ['ftp-lire-texte', ['Lit un fichier texte distant (1 Mio maximum)', 'Read a remote text file (1 MiB max)', 'Lee un archivo de texto remoto (1 MiB máximo)', 'Soma faili la maandishi la mbali (MiB 1 juu)'], [...S, 'distant'], 'string', R, (l, a) => l.lireTexte(str(a, 0, 'session'), str(a, 1, 'fichier distant'))],
  ['ftp-televerser', ['Envoie un fichier du dossier de travail vers le serveur', 'Upload a workspace file to the server', 'Envía un archivo de la carpeta de trabajo al servidor', 'Tuma faili la eneo la kazi kwa seva'], [...S, 'local', 'distant'], 'object', W, (l, a) => l.televerser(str(a, 0, 'session'), str(a, 1, 'fichier local'), str(a, 2, 'fichier distant'))],
  ['ftp-ecrire-texte', ['Écrit un texte dans un fichier distant (1 Mio maximum)', 'Write text to a remote file (1 MiB max)', 'Escribe texto en un archivo remoto (1 MiB máximo)', 'Andika maandishi kwenye faili la mbali (MiB 1 juu)'], [...S, 'distant', 'texte'], 'object', W, (l, a) => l.ecrireTexte(str(a, 0, 'session'), str(a, 1, 'fichier distant'), a[2])],
  ['ftp-creer-dossier', ['Crée un dossier distant', 'Create a remote directory', 'Crea un directorio remoto', 'Unda saraka ya mbali'], [...S, 'chemin'], 'string', W, (l, a) => { const { client } = l.get(str(a, 0, 'session')); return client.run(() => client.mkdir(str(a, 1, 'chemin'))); }],
  ['ftp-supprimer', ['Supprime un fichier distant', 'Delete a remote file', 'Elimina un archivo remoto', 'Futa faili la mbali'], [...S, 'chemin'], 'object', W, async (l, a) => { const { client } = l.get(str(a, 0, 'session')); await client.run(() => client.remove(str(a, 1, 'chemin'))); return { supprime: a[1] }; }],
  ['ftp-supprimer-dossier', ['Supprime un dossier distant vide', 'Delete an empty remote directory', 'Elimina un directorio remoto vacío', 'Futa saraka tupu ya mbali'], [...S, 'chemin'], 'object', W, async (l, a) => { const { client } = l.get(str(a, 0, 'session')); await client.run(() => client.rmdir(str(a, 1, 'chemin'))); return { supprime: a[1] }; }],
  ['ftp-renommer', ['Renomme ou déplace un fichier ou dossier distant', 'Rename or move a remote file or directory', 'Renombra o mueve un archivo o directorio remoto', 'Badilisha jina au hamisha faili au saraka ya mbali'], [...S, 'ancien', 'nouveau'], 'object', W, async (l, a) => { const { client } = l.get(str(a, 0, 'session')); await client.run(() => client.rename(str(a, 1, 'ancien nom'), str(a, 2, 'nouveau nom'))); return { de: a[1], vers: a[2] }; }],
];

export const COMMANDS = Object.freeze(TABLE.map(([id, l, parameters, returns, permission, run]) => Object.freeze({ id, labels: Object.freeze({ fr: l[0], en: l[1], es: l[2], sw: l[3] }), parameters: Object.freeze(parameters), returns, permission, run })));
export const COMMAND_IDS = Object.freeze(COMMANDS.map((c) => c.id));
export const PERMISSIONS = Object.freeze([C, R, W]);
const byId = new Map(COMMANDS.map((c) => [c.id, c]));

export async function executeFtpLabCommand(lab, id, args = []) {
  const command = byId.get(id);
  if (!command) throw fail('command_unavailable', `Commande ftpLab inconnue : ${String(id).slice(0, 80)}`, 501);
  if (!Array.isArray(args) || args.length > 6) throw fail('invalid_arguments', 'Fournissez une liste de 0 à 6 arguments.');
  const required = command.parameters.filter((p) => !p.endsWith('?')).length;
  if (args.length < required) throw fail('argument_manquant', `${id} attend au moins ${required} argument(s).`);
  return { value: await command.run(lab, args) };
}

export function buildManifest() {
  return {
    format: 'berkios-native-library/1', id: 'ftplab', version: VERSION,
    title: 'ftpLab — client FTP / FTPS',
    description: 'Client FTP et FTPS (TLS explicite ou implicite) pour le Bridge : sessions, listing, téléchargement, envoi, dossiers, renommage et suppression. TLS explicite et certificat vérifié par défaut, fichiers locaux confinés au dossier de travail, réseau privé refusé par défaut. Mode passif uniquement.',
    license: 'MIT', runtime: { node: '>=22' }, permissions: [...PERMISSIONS],
    commands: COMMANDS.map((c) => ({ id: c.id, labels: { ...c.labels }, parameters: [...c.parameters], returns: c.returns, permission: c.permission, execution: 'bridge' })),
  };
}
export { SECURITES };
