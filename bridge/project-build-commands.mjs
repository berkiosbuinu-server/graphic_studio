/** Gestion de projet et build (v0.7.194) : versions, profils de build, fichiers `.env`, feature flags, assets, dépendances,
 *  paquets, signature, publication, changelog et migrations de schéma.
 *
 *  Règles communes :
 *  - aucun shell, aucun processus, aucun script de projet n'est exécuté ;
 *  - tout chemin reste confiné au workspace autorisé (`within`), liens symboliques refusés ;
 *  - les actions qui touchent au monde extérieur (installation de paquets, publication en boutique, SQL) passent par des
 *    adaptateurs explicites fournis par l'hôte (`options.packageManager`, `options.publisher`, `options.db`, `options.git`) ;
 *    sans adaptateur la commande refuse clairement, ou ne fait que la partie purement locale (manifeste, simulation) ;
 *  - les écritures de fichiers sont atomiques (fichier temporaire + rename) et sérialisées par fichier ;
 *  - les valeurs sensibles (jetons, mots de passe, clés) ne sont jamais renvoyées en clair par les commandes `.env`. */
import path from 'node:path';
import { createHash, createPrivateKey, createPublicKey } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { boundedText, fail, longTextArg, textArg, within } from './system-command-support.mjs';
import { signer, verifierSignature } from './security-advanced.mjs';

export const PROJECT_BUILD_COMMANDS = Object.freeze([
  'version-actuelle', 'version-incrementer', 'build-configurer',
  'variable-environnement-lire', 'variable-environnement-lister', 'variable-environnement-ajouter',
  'variable-environnement-modifier', 'variable-environnement-editer', 'variable-environnement-supprimer',
  'feature-flag-verifier', 'feature-flag-activer', 'feature-flag-desactiver', 'feature-flag-lister',
  'asset-charger', 'arbre-dependance', 'dependance-verifier', 'paquet-installer', 'paquet-mettre-a-jour',
  'signer-application', 'publier-application', 'changelog-generer', 'migration-schema',
]);

/** Format : [domaine, fr, en, es, sw, paramètres (« ? » = facultatif), retour, plateformes, permission]. */
const DS = ['desktop', 'server'];
export const PROJECT_BUILD_DEFINITIONS = {
  'version-actuelle': ['projet', 'Lit la version de l’application (project.json, package.json, VERSION.txt)', 'Read the application version (project.json, package.json, VERSION.txt)', 'Lee la versión de la aplicación (project.json, package.json, VERSION.txt)', 'Soma toleo la programu (project.json, package.json, VERSION.txt)', ['source?'], 'object', DS, 'project.read'],
  'version-incrementer': ['projet', 'Incrémente la version (majeur, mineur, correctif ou prerelease) dans tous les fichiers de version', 'Bump the version (major, minor, patch or prerelease) in every version file', 'Incrementa la versión (mayor, menor, parche o prerelease) en todos los archivos de versión', 'Ongeza toleo (kuu, dogo, marekebisho au prerelease) katika faili zote za toleo', ['part', 'tag?'], 'object', DS, 'project.write'],
  'build-configurer': ['build', 'Configure et active un profil de build (dev, staging, prod)', 'Configure and activate a build profile (dev, staging, prod)', 'Configura y activa un perfil de compilación (dev, staging, prod)', 'Weka na uwashe wasifu wa build (dev, staging, prod)', ['profile', 'options?'], 'object', DS, 'project.write'],
  'variable-environnement-lire': ['build', 'Lit une variable du fichier .env (les valeurs sensibles sont masquées)', 'Read a variable from the .env file (sensitive values are masked)', 'Lee una variable del archivo .env (los valores sensibles se ocultan)', 'Soma kigezo kutoka faili la .env (thamani nyeti hufichwa)', ['name', 'file?'], 'object', DS, 'project.env.read'],
  'variable-environnement-lister': ['build', 'Liste les variables d’un fichier .env (valeurs sensibles masquées)', 'List the variables of a .env file (sensitive values masked)', 'Lista las variables de un archivo .env (valores sensibles ocultos)', 'Orodhesha vigezo vya faili la .env (thamani nyeti zimefichwa)', ['file?'], 'object[]', DS, 'project.env.read'],
  'variable-environnement-ajouter': ['build', 'Ajoute une variable au fichier .env (refuse si elle existe déjà)', 'Add a variable to the .env file (fails if it already exists)', 'Añade una variable al archivo .env (falla si ya existe)', 'Ongeza kigezo kwenye faili la .env (hushindwa kikiwepo)', ['name', 'value', 'file?'], 'object', DS, 'project.env.write'],
  'variable-environnement-modifier': ['build', 'Modifie la valeur d’une variable existante du fichier .env', 'Change the value of an existing .env variable', 'Modifica el valor de una variable existente del archivo .env', 'Badilisha thamani ya kigezo kilichopo kwenye .env', ['name', 'value', 'file?'], 'object', DS, 'project.env.write'],
  'variable-environnement-editer': ['build', 'Ajoute ou modifie une variable du fichier .env (création si absente)', 'Add or change a .env variable (created when missing)', 'Añade o modifica una variable del archivo .env (se crea si falta)', 'Ongeza au badilisha kigezo cha .env (huundwa kikikosekana)', ['name', 'value', 'file?'], 'object', DS, 'project.env.write'],
  'variable-environnement-supprimer': ['build', 'Supprime une variable du fichier .env', 'Delete a variable from the .env file', 'Elimina una variable del archivo .env', 'Futa kigezo kutoka faili la .env', ['name', 'file?'], 'object', DS, 'project.env.write'],
  'feature-flag-verifier': ['projet', 'Indique si un feature flag est activé', 'Tell whether a feature flag is enabled', 'Indica si un feature flag está activado', 'Onyesha kama feature flag imewashwa', ['name'], 'object', DS, 'project.read'],
  'feature-flag-activer': ['projet', 'Active un feature flag (le crée s’il n’existe pas)', 'Enable a feature flag (created if missing)', 'Activa un feature flag (se crea si no existe)', 'Washa feature flag (huundwa isipokuwepo)', ['name', 'description?'], 'object', DS, 'project.write'],
  'feature-flag-desactiver': ['projet', 'Désactive un feature flag', 'Disable a feature flag', 'Desactiva un feature flag', 'Zima feature flag', ['name'], 'object', DS, 'project.write'],
  'feature-flag-lister': ['projet', 'Liste les feature flags et leur état', 'List feature flags and their state', 'Lista los feature flags y su estado', 'Orodhesha feature flags na hali yake', [], 'object[]', DS, 'project.read'],
  'asset-charger': ['projet', 'Charge une image, une police ou une icône du workspace (Base64, 5 Mio maximum)', 'Load an image, font or icon from the workspace (Base64, 5 MiB maximum)', 'Carga una imagen, fuente o icono del espacio de trabajo (Base64, máximo 5 MiB)', 'Pakia picha, fonti au aikoni kutoka eneo la kazi (Base64, MiB 5 juu zaidi)', ['path', 'type?'], 'object', DS, 'project.read'],
  'arbre-dependance': ['projet', 'Construit l’arbre des dépendances (package.json + package-lock.json, ou pubspec.yaml)', 'Build the dependency tree (package.json + package-lock.json, or pubspec.yaml)', 'Construye el árbol de dependencias (package.json + package-lock.json, o pubspec.yaml)', 'Unda mti wa utegemezi (package.json + package-lock.json, au pubspec.yaml)', ['options?'], 'object', DS, 'project.read'],
  'dependance-verifier': ['projet', 'Vérifie la cohérence des dépendances (manifeste, verrou, node_modules)', 'Check dependency consistency (manifest, lockfile, node_modules)', 'Verifica la coherencia de las dependencias (manifiesto, lockfile, node_modules)', 'Hakikisha uthabiti wa utegemezi (manifesti, lockfile, node_modules)', ['name?'], 'object', DS, 'project.read'],
  'paquet-installer': ['projet', 'Déclare un paquet dans le manifeste et l’installe via l’adaptateur de l’hôte', 'Declare a package in the manifest and install it through the host adapter', 'Declara un paquete en el manifiesto y lo instala mediante el adaptador del host', 'Tangaza kifurushi kwenye manifesti na ukisakinishe kupitia adapta ya mwenyeji', ['name', 'version?', 'options?'], 'object', DS, 'package.install'],
  'paquet-mettre-a-jour': ['projet', 'Met à jour la version d’un paquet déclaré et applique la mise à jour via l’adaptateur de l’hôte', 'Update a declared package version and apply it through the host adapter', 'Actualiza la versión de un paquete declarado y la aplica mediante el adaptador del host', 'Sasisha toleo la kifurushi kilichotangazwa na ulitumie kupitia adapta ya mwenyeji', ['name', 'version?', 'options?'], 'object', DS, 'package.install'],
  'signer-application': ['build', 'Signe un artefact (fichier ou dossier) avec une clé ECDSA P-256 ou RSA-PSS et écrit le fichier .sig.json', 'Sign an artifact (file or folder) with an ECDSA P-256 or RSA-PSS key and write the .sig.json file', 'Firma un artefacto (archivo o carpeta) con una clave ECDSA P-256 o RSA-PSS y escribe el archivo .sig.json', 'Saini artefakti (faili au folda) kwa ufunguo wa ECDSA P-256 au RSA-PSS na uandike faili la .sig.json', ['path', 'privateKey', 'options?'], 'object', DS, 'app.sign'],
  'publier-application': ['build', 'Vérifie la signature et publie l’artefact en boutique (simulation par défaut ; publication via l’adaptateur de l’hôte)', 'Verify the signature and publish the artifact to a store (dry run by default; publishing through the host adapter)', 'Verifica la firma y publica el artefacto en una tienda (simulación por defecto; publicación mediante el adaptador del host)', 'Thibitisha saini na uchapishe artefakti dukani (jaribio kwa chaguo-msingi; kupitia adapta ya mwenyeji)', ['path', 'target', 'options?'], 'object', DS, 'app.publish'],
  'changelog-generer': ['projet', 'Génère une section de CHANGELOG.md à partir de messages de commits ou d’entrées fournies', 'Generate a CHANGELOG.md section from commit messages or supplied entries', 'Genera una sección de CHANGELOG.md a partir de mensajes de commit o entradas proporcionadas', 'Tengeneza sehemu ya CHANGELOG.md kutoka kwa ujumbe wa commit au maingizo yaliyotolewa', ['version?', 'items?', 'options?'], 'object', DS, 'project.write'],
  'migration-schema': ['projet', 'Gère les migrations de schéma SQL (creer, statut, appliquer, annuler)', 'Manage SQL schema migrations (creer, statut, appliquer, annuler)', 'Gestiona las migraciones del esquema SQL (creer, statut, appliquer, annuler)', 'Simamia uhamishaji wa schema ya SQL (creer, statut, appliquer, annuler)', ['action', 'argument?', 'options?'], 'object', DS, 'sql.migrate'],
};

// ── Utilitaires ──────────────────────────────────────────────────────────────────────────
const MAX_JSON_BYTES = 1024 * 1024;
const MAX_ASSET_BYTES = 5 * 1024 * 1024;
const posix = (p) => p.split(path.sep).join('/');
const today = () => new Date().toISOString().slice(0, 10);

const queues = new Map();
/** Sérialise les lecture-modification-écriture d'un même fichier. */
function locked(file, task) {
  const previous = queues.get(file) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(task);
  queues.set(file, next);
  next.finally(() => { if (queues.get(file) === next) queues.delete(file); }).catch(() => {});
  return next;
}
async function readOptional(file) {
  try { return await boundedText(file); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
async function writeAtomic(file, content) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try { await writeFile(tmp, content, 'utf8'); await rename(tmp, file); } catch (e) { await rm(tmp, { force: true }); throw e; }
}
function parseJson(text, label) {
  let value;
  try { value = JSON.parse(text); } catch { throw fail('invalid_json', `${label} : JSON invalide.`, 422); }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw fail('invalid_json', `${label} : un objet JSON est attendu.`, 422);
  return value;
}
const detectIndent = (text) => (/^\t/m.test(text) ? '\t' : (text.match(/^( +)\S/m)?.[1].length ?? 2));
const dumpJson = (value, indent = 2) => `${JSON.stringify(value, null, indent)}\n`;
const TRUE_RE = /^(true|vrai|oui|yes|on|1)$/i, FALSE_RE = /^(false|faux|non|no|off|0)$/i;
function boolValue(v, label, fallback) {
  if (v === undefined || v === null || v === '') return fallback;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string' && TRUE_RE.test(v.trim())) return true;
  if (typeof v === 'string' && FALSE_RE.test(v.trim())) return false;
  throw fail('invalid_argument', `${label} doit être un booléen.`);
}
/** Les scripts BERKIOS transmettent du texte : un objet d'options peut arriver sous forme de chaîne JSON. */
function objectArg(v, label = 'options') {
  if (v === undefined || v === null || v === '') return {};
  let value = v;
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { throw fail('invalid_argument', `${label} : objet JSON attendu.`); } }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw fail('invalid_argument', `${label} : objet attendu.`);
  return value;
}
const hostAdapter = (options, key, methods) => {
  const adapter = options?.[key];
  return adapter && methods.every((m) => typeof adapter[m] === 'function') ? adapter : null;
};

// ── Versions ─────────────────────────────────────────────────────────────────────────────
const SEMVER = /^(\d{1,9})\.(\d{1,9})\.(\d{1,9})(?:-([0-9A-Za-z][0-9A-Za-z.-]{0,63}))?(?:\+([0-9A-Za-z.-]{1,64}))?$/;
const parseSemver = (text) => { const m = SEMVER.exec(String(text ?? '').trim()); return m ? { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ?? null, build: m[5] ?? null } : null; };
const formatSemver = (v) => `${v.major}.${v.minor}.${v.patch}${v.pre ? `-${v.pre}` : ''}`;
const VERSION_SOURCES = Object.freeze([
  { file: 'project.json', kind: 'json', key: 'appVersion' },
  { file: 'package.json', kind: 'json', key: 'version' },
  { file: 'VERSION.txt', kind: 'text' },
]);

async function readVersionSources(root, only) {
  if (only !== undefined && !VERSION_SOURCES.some((s) => s.file === only)) throw fail('invalid_argument', `Source de version : ${VERSION_SOURCES.map((s) => s.file).join(', ')}.`);
  const found = [];
  for (const source of VERSION_SOURCES) {
    if (only && source.file !== only) continue;
    const text = await readOptional(within(root, source.file));
    if (text === null) continue;
    let raw;
    if (source.kind === 'json') { const data = parseJson(text, source.file); raw = data[source.key]; } else raw = text.trim();
    if (typeof raw !== 'string') continue;
    const parsed = parseSemver(raw);
    if (!parsed) throw fail('invalid_version', `${source.file} : version « ${raw.slice(0, 40)} » invalide (format attendu : X.Y.Z).`, 422);
    found.push({ ...source, version: formatSemver(parsed), parsed, text });
  }
  return found;
}
export async function currentVersion(root) {
  const sources = await readVersionSources(root);
  return sources[0]?.version ?? null;
}

async function versionActuelle(root, args) {
  const only = args[0] === undefined || args[0] === '' ? undefined : textArg(args[0], 'source');
  const sources = await readVersionSources(root, only);
  if (!sources.length) throw fail('version_not_found', 'Aucune version trouvée (project.json, package.json ou VERSION.txt).', 404);
  return {
    value: sources[0].version, source: sources[0].file,
    sources: sources.map((s) => ({ fichier: s.file, version: s.version })),
    coherent: sources.every((s) => s.version === sources[0].version),
  };
}

const PART_ALIASES = { majeur: 'majeur', major: 'majeur', mineur: 'mineur', minor: 'mineur', correctif: 'correctif', patch: 'correctif', prerelease: 'prerelease', pre: 'prerelease' };
const TAG_RE = /^[A-Za-z][0-9A-Za-z-]{0,30}$/;
async function versionIncrementer(root, args) {
  const part = PART_ALIASES[textArg(args[0], 'partie').trim().toLowerCase()];
  if (!part) throw fail('invalid_argument', 'Partie : majeur, mineur, correctif ou prerelease.');
  const tag = args[1] === undefined || args[1] === '' ? null : textArg(args[1], 'étiquette');
  if (tag !== null && !TAG_RE.test(tag)) throw fail('invalid_argument', 'Étiquette de pré-version : lettres, chiffres et tirets (ex. beta).');
  const files = VERSION_SOURCES.map((s) => within(root, s.file));
  const lockKey = files[0];
  return locked(lockKey, async () => {
    const sources = await readVersionSources(root);
    if (!sources.length) throw fail('version_not_found', 'Aucune version trouvée (project.json, package.json ou VERSION.txt).', 404);
    const old = sources[0].version;
    const mismatch = sources.filter((s) => s.version !== old);
    if (mismatch.length) throw fail('version_mismatch', `Versions incohérentes (${sources.map((s) => `${s.file}=${s.version}`).join(', ')}) : alignez-les avant d’incrémenter.`, 409);
    const v = { ...sources[0].parsed };
    if (part === 'prerelease') {
      const m = v.pre && /^(.*?)(\d+)$/.exec(v.pre);
      if (m) v.pre = `${m[1]}${Number(m[2]) + 1}`;
      else if (tag) { v.patch += 1; v.pre = `${tag}.1`; }
      else throw fail('invalid_argument', 'Pas de pré-version en cours : précisez une étiquette (ex. beta).');
    } else {
      if (part === 'majeur') { v.major += 1; v.minor = 0; v.patch = 0; } else if (part === 'mineur') { v.minor += 1; v.patch = 0; } else v.patch += 1;
      v.pre = tag ? `${tag}.1` : null;
    }
    const next = formatSemver(v);
    for (const source of sources) {
      let content;
      if (source.kind === 'json') { const data = parseJson(source.text, source.file); data[source.key] = next; content = dumpJson(data, detectIndent(source.text)); }
      else content = `${next}\n`;
      await writeAtomic(within(root, source.file), content);
    }
    return { value: next, ancienne: old, fichiers: sources.map((s) => s.file) };
  });
}

// ── Profils de build ─────────────────────────────────────────────────────────────────────
const PROFILE_ALIASES = { dev: 'dev', developpement: 'dev', 'développement': 'dev', development: 'dev', staging: 'staging', preproduction: 'staging', 'préproduction': 'staging', recette: 'staging', prod: 'prod', production: 'prod' };
const BUILD_DEFAULTS = Object.freeze({
  dev: { debug: true, minify: false, sourceMaps: true, obfuscate: false, envFile: '.env.development' },
  staging: { debug: false, minify: true, sourceMaps: true, obfuscate: false, envFile: '.env.staging' },
  prod: { debug: false, minify: true, sourceMaps: false, obfuscate: true, envFile: '.env.production' },
});
const BUILD_TARGETS = ['web', 'android', 'ios', 'windows', 'macos', 'linux'];
const ENV_FILE_RE = /^\.env(\.[A-Za-z0-9_-]{1,32})?$/;
const BUILD_FILE = '.berkios/build.json';

function validateBuildOptions(profile, raw) {
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    switch (key) {
      case 'debug': case 'minify': case 'sourceMaps': case 'obfuscate': out[key] = boolValue(value, key); break;
      case 'envFile': if (typeof value !== 'string' || !ENV_FILE_RE.test(value)) throw fail('invalid_argument', 'envFile : nom de type .env, .env.production…'); out[key] = value; break;
      case 'target': if (!BUILD_TARGETS.includes(value)) throw fail('invalid_argument', `target : ${BUILD_TARGETS.join(', ')}.`); out[key] = value; break;
      case 'outputDir': { if (typeof value !== 'string' || !value.trim()) throw fail('invalid_argument', 'outputDir invalide.'); out[key] = posix(path.relative('.', value) || '.'); break; }
      case 'apiUrl': {
        let url; try { url = new URL(textArg(value, 'apiUrl')); } catch { throw fail('invalid_argument', 'apiUrl : adresse invalide.'); }
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw fail('invalid_argument', 'apiUrl : http(s) sans identifiants.');
        if (profile === 'prod' && url.protocol !== 'https:') throw fail('unsafe_profile', 'Le profil prod exige une apiUrl en https.', 422);
        out[key] = url.toString(); break;
      }
      default: throw fail('invalid_argument', `Option de build inconnue : ${String(key).slice(0, 40)}.`);
    }
  }
  if (profile === 'prod' && out.debug === true) throw fail('unsafe_profile', 'Le profil prod refuse debug:true.', 422);
  return out;
}

async function buildConfigurer(root, args) {
  const profile = PROFILE_ALIASES[textArg(args[0], 'profil').trim().toLowerCase()];
  if (!profile) throw fail('invalid_argument', 'Profil : dev, staging ou prod.');
  const opts = validateBuildOptions(profile, objectArg(args[1]));
  if (opts.outputDir) within(root, opts.outputDir);
  const file = within(root, BUILD_FILE);
  return locked(file, async () => {
    const text = await readOptional(file);
    const data = text ? parseJson(text, BUILD_FILE) : {};
    const profiles = { ...(data.profils ?? {}) };
    profiles[profile] = { ...BUILD_DEFAULTS[profile], ...(profiles[profile] ?? {}), ...opts };
    await writeAtomic(file, dumpJson({ schemaVersion: 1, actif: profile, profils: profiles }));
    return { value: profile, actif: true, config: profiles[profile] };
  });
}

// ── Fichiers .env ────────────────────────────────────────────────────────────────────────
const ENV_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
const SENSITIVE_RE = /TOKEN|SECRET|PASSWORD|PASSWD|KEY|CREDENTIAL|PRIVATE/i;
const MASK = '********';
const ENV_LINE_RE = /^(\s*(?:export\s+)?)([A-Za-z_][A-Za-z0-9_]*)(\s*=\s*)(.*)$/;

function envFileFor(root, arg) {
  const name = arg === undefined || arg === '' ? '.env' : textArg(arg, 'fichier');
  if (!ENV_FILE_RE.test(name)) throw fail('invalid_argument', 'Fichier : .env ou .env.<profil> à la racine du projet.');
  return within(root, name);
}
function envName(value) {
  const name = textArg(value, 'nom');
  if (!ENV_NAME_RE.test(name)) throw fail('invalid_env_name', 'Nom de variable invalide (lettres, chiffres, _ ; pas de chiffre en premier).');
  return name;
}
function envValue(value) {
  if (!['string', 'number', 'boolean'].includes(typeof value)) throw fail('invalid_argument', 'La valeur doit être un texte, un nombre ou un booléen.');
  const text = String(value);
  if (text.length > 4096 || text.includes('\0')) throw fail('invalid_argument', 'Valeur invalide (4096 caractères maximum, sans caractère nul).');
  return text;
}
function parseEnvValue(raw) {
  const text = raw.trim();
  if (text.startsWith('"')) {
    let out = '';
    for (let i = 1; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '\\' && i + 1 < text.length) { const n = text[++i]; out += n === 'n' ? '\n' : n === 'r' ? '\r' : n === 't' ? '\t' : n; } else if (ch === '"') return out; else out += ch;
    }
    return out;
  }
  if (text.startsWith("'")) { const end = text.indexOf("'", 1); return end === -1 ? text.slice(1) : text.slice(1, end); }
  return text.replace(/\s+#.*$/, '').trim();
}
function formatEnvValue(value) {
  if (/^[A-Za-z0-9_@%+=:,./-]*$/.test(value)) return value;
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t')}"`;
}
function loadEnv(text) {
  const eol = text && text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text ? text.split(/\r?\n/) : [];
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  const entries = new Map();
  lines.forEach((line, index) => {
    if (/^\s*#/.test(line)) return;
    const m = ENV_LINE_RE.exec(line);
    if (m) entries.set(m[2], { index, prefix: m[1], separator: m[3], value: parseEnvValue(m[4]) });
  });
  return { lines, eol, entries };
}
const serializeEnv = ({ lines, eol }) => (lines.length ? `${lines.join(eol)}${eol}` : '');
const shown = (name, value, options) => (SENSITIVE_RE.test(name) && options?.revealSensitiveEnv !== true ? MASK : value);

async function envCommand(command, root, args, options) {
  if (command === 'variable-environnement-lister') {
    const file = envFileFor(root, args[0]);
    const text = await readOptional(file);
    if (text === null) throw fail('env_file_not_found', 'Fichier .env introuvable.', 404);
    const { entries } = loadEnv(text);
    return { fichier: path.basename(file), value: [...entries].map(([nom, e]) => ({ nom, valeur: shown(nom, e.value, options), sensible: SENSITIVE_RE.test(nom) })) };
  }
  const name = envName(args[0]);
  if (command === 'variable-environnement-lire') {
    const file = envFileFor(root, args[1]);
    const text = await readOptional(file);
    const entry = text === null ? undefined : loadEnv(text).entries.get(name);
    if (!entry) return { value: null, existe: false, sensible: SENSITIVE_RE.test(name), fichier: path.basename(file) };
    return { value: shown(name, entry.value, options), existe: true, sensible: SENSITIVE_RE.test(name), fichier: path.basename(file) };
  }
  const removing = command === 'variable-environnement-supprimer';
  const value = removing ? null : envValue(args[1]);
  const file = envFileFor(root, args[removing ? 1 : 2]);
  return locked(file, async () => {
    const text = await readOptional(file);
    if (text === null && (removing || command === 'variable-environnement-modifier')) throw fail('env_file_not_found', 'Fichier .env introuvable.', 404);
    const env = loadEnv(text ?? '');
    const entry = env.entries.get(name);
    let action;
    if (removing) {
      if (!entry) throw fail('env_not_found', `Variable ${name} introuvable.`, 404);
      env.lines.splice(entry.index, 1); action = 'supprimee';
    } else if (entry) {
      if (command === 'variable-environnement-ajouter') throw fail('env_exists', `La variable ${name} existe déjà : utilisez variable-environnement-modifier ou -editer.`, 409);
      env.lines[entry.index] = `${entry.prefix}${name}${entry.separator}${formatEnvValue(value)}`; action = 'modifiee';
    } else {
      if (command === 'variable-environnement-modifier') throw fail('env_not_found', `Variable ${name} introuvable : utilisez variable-environnement-ajouter ou -editer.`, 404);
      env.lines.push(`${name}=${formatEnvValue(value)}`); action = 'ajoutee';
    }
    await writeAtomic(file, serializeEnv(env));
    return { value: true, action, nom: name, fichier: path.basename(file), sensible: SENSITIVE_RE.test(name) };
  });
}

// ── Feature flags ────────────────────────────────────────────────────────────────────────
const FLAGS_FILE = '.berkios/feature-flags.json';
const FLAG_RE = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
const MAX_FLAGS = 500;
const flagName = (v) => { const name = textArg(v, 'nom du flag').trim().toLowerCase(); if (!FLAG_RE.test(name)) throw fail('invalid_flag_name', 'Nom de flag : 1 à 64 caractères (minuscules, chiffres, . _ -).'); return name; };

async function flagsCommand(command, root, args) {
  const file = within(root, FLAGS_FILE);
  if (command === 'feature-flag-verifier' || command === 'feature-flag-lister') {
    const text = await readOptional(file);
    const flags = text ? (parseJson(text, FLAGS_FILE).flags ?? {}) : {};
    if (command === 'feature-flag-lister') return { value: Object.entries(flags).map(([nom, f]) => ({ nom, actif: f.enabled === true, description: f.description ?? null, modifieLe: f.updatedAt ?? null })) };
    const name = flagName(args[0]);
    const flag = Object.hasOwn(flags, name) ? flags[name] : undefined;
    return { value: flag?.enabled === true, existe: Boolean(flag), description: flag?.description ?? null };
  }
  const name = flagName(args[0]);
  const enable = command === 'feature-flag-activer';
  const description = enable && args[1] !== undefined && args[1] !== '' ? longTextArg(args[1], 'description', 500) : undefined;
  return locked(file, async () => {
    const text = await readOptional(file);
    const data = text ? parseJson(text, FLAGS_FILE) : {};
    const flags = { ...(data.flags ?? {}) };
    const existed = Object.hasOwn(flags, name);
    if (!existed && !enable) throw fail('flag_not_found', `Flag ${name} introuvable.`, 404);
    if (!existed && Object.keys(flags).length >= MAX_FLAGS) throw fail('too_many_flags', `Limite de ${MAX_FLAGS} flags atteinte.`, 507);
    flags[name] = { ...(flags[name] ?? {}), enabled: enable, ...(description !== undefined ? { description } : {}), updatedAt: new Date().toISOString() };
    await writeAtomic(file, dumpJson({ schemaVersion: 1, flags }));
    return { value: enable, nom: name, cree: !existed };
  });
}

// ── Assets ───────────────────────────────────────────────────────────────────────────────
const ASSET_CATEGORIES = Object.freeze({
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg'],
  police: ['ttf', 'otf', 'woff', 'woff2'],
  icone: ['ico', 'icns', 'svg', 'png'],
});
const CATEGORY_ALIASES = { image: 'image', images: 'image', police: 'police', font: 'police', icone: 'icone', 'icône': 'icone', icon: 'icone' };
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon', icns: 'image/icns', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
const startsWith = (buf, ...bytes) => bytes.every((b, i) => buf[i] === b);
const ascii = (buf, from, to) => buf.subarray(from, to).toString('latin1');
const MAGIC = {
  png: (b) => startsWith(b, 0x89, 0x50, 0x4e, 0x47), jpg: (b) => startsWith(b, 0xff, 0xd8, 0xff), jpeg: (b) => startsWith(b, 0xff, 0xd8, 0xff),
  gif: (b) => ascii(b, 0, 4) === 'GIF8', webp: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP', bmp: (b) => ascii(b, 0, 2) === 'BM',
  avif: (b) => ascii(b, 4, 8) === 'ftyp' && /^avi[fs]/.test(ascii(b, 8, 12)), ico: (b) => startsWith(b, 0, 0, 1, 0), icns: (b) => ascii(b, 0, 4) === 'icns',
  woff: (b) => ascii(b, 0, 4) === 'wOFF', woff2: (b) => ascii(b, 0, 4) === 'wOF2', otf: (b) => ascii(b, 0, 4) === 'OTTO',
  ttf: (b) => startsWith(b, 0, 1, 0, 0) || ascii(b, 0, 4) === 'true', svg: (b) => /<svg[\s>]/i.test(b.toString('utf8', 0, Math.min(b.length, 4096))),
};

async function assetCharger(root, args) {
  const file = within(root, textArg(args[0], 'chemin'));
  const ext = path.extname(file).slice(1).toLowerCase();
  let category;
  if (args[1] !== undefined && args[1] !== '') {
    category = CATEGORY_ALIASES[textArg(args[1], 'type').trim().toLowerCase()];
    if (!category) throw fail('invalid_argument', 'Type : image, police ou icone.');
    if (!ASSET_CATEGORIES[category].includes(ext)) throw fail('asset_type_mismatch', `Une ${category} ne peut pas avoir l’extension .${ext || '?'} (${ASSET_CATEGORIES[category].join(', ')}).`, 415);
  } else {
    category = Object.keys(ASSET_CATEGORIES).find((c) => ASSET_CATEGORIES[c].includes(ext));
    if (!category) throw fail('asset_unsupported', `Extension .${ext || '?'} non prise en charge.`, 415);
  }
  const info = await lstat(file);
  if (info.isSymbolicLink() || !info.isFile()) throw fail('not_a_file', 'L’asset doit être un fichier ordinaire.');
  if (info.size > MAX_ASSET_BYTES) throw fail('file_too_large', 'Asset de 5 Mio maximum.', 413);
  const buffer = await readFile(file);
  if (!MAGIC[ext](buffer)) throw fail('asset_corrupt', `Le contenu ne correspond pas au format .${ext}.`, 422);
  if (ext === 'svg' && (/<script[\s>]/i.test(buffer.toString('utf8')) || /[\s"'/]on[a-z]{3,20}\s*=/i.test(buffer.toString('utf8')) || /javascript:|<foreignObject/i.test(buffer.toString('utf8')))) {
    throw fail('unsafe_svg', 'SVG refusé : script, gestionnaire d’événement ou foreignObject détecté.', 422);
  }
  return { value: buffer.toString('base64'), type: category, mime: MIME[ext], octets: buffer.length, sha256: createHash('sha256').update(buffer).digest('hex'), chemin: posix(path.relative(root, file)) };
}

// ── Dépendances ──────────────────────────────────────────────────────────────────────────
const MAX_TREE_NODES = 2000;
async function readManifest(root) {
  const text = await readOptional(within(root, 'package.json'));
  return text === null ? null : { text, data: parseJson(text, 'package.json') };
}
async function readLock(root) {
  const file = within(root, 'package-lock.json');
  try { const info = await stat(file); if (info.size > 64 * 1024 * 1024) throw fail('file_too_large', 'package-lock.json dépasse 64 Mio.', 413); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  const lock = parseJson(await readFile(file, 'utf8'), 'package-lock.json');
  return lock.packages && typeof lock.packages === 'object' ? lock : null;
}
function lockLookup(packages, fromKey, name) {
  let base = fromKey;
  for (;;) {
    const key = `${base ? `${base}/` : ''}node_modules/${name}`;
    if (Object.hasOwn(packages, key)) return { key, pkg: packages[key] };
    if (!base) return null;
    const cut = base.lastIndexOf('/node_modules/');
    base = cut === -1 ? '' : base.slice(0, cut);
  }
}
function parsePubspec(text) {
  const deps = {}, dev = {};
  let section = null;
  for (const line of text.split(/\r?\n/)) {
    if (/^dependencies:\s*$/.test(line)) { section = deps; continue; }
    if (/^dev_dependencies:\s*$/.test(line)) { section = dev; continue; }
    if (/^\S/.test(line)) { section = null; continue; }
    const m = section && /^ {2}([A-Za-z_][A-Za-z0-9_]*):\s*(\S.*?)\s*(?:#.*)?$/.exec(line);
    if (m) section[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return { dependencies: deps, devDependencies: dev };
}

async function arbreDependance(root, args) {
  const opts = objectArg(args[0]);
  const depth = opts.depth === undefined ? 2 : Number(opts.depth);
  if (!Number.isInteger(depth) || depth < 1 || depth > 6) throw fail('invalid_argument', 'depth : entier de 1 à 6.');
  const withDev = boolValue(opts.inclureDev, 'inclureDev', false);
  const manifest = await readManifest(root);
  if (!manifest) {
    const pubspec = await readOptional(within(root, 'pubspec.yaml'));
    if (pubspec === null) throw fail('manifest_not_found', 'Aucun package.json ni pubspec.yaml dans le projet.', 404);
    const { dependencies, devDependencies } = parsePubspec(pubspec);
    const all = { ...dependencies, ...(withDev ? devDependencies : {}) };
    return { value: Object.entries(all).map(([nom, plage]) => ({ nom, plage, version: null, dev: Object.hasOwn(devDependencies, nom), dependances: [] })), gestionnaire: 'pub', verrou: false, tronque: false };
  }
  const lock = await readLock(root);
  const declared = (key) => Object.entries(manifest.data[key] && typeof manifest.data[key] === 'object' ? manifest.data[key] : {});
  let count = 0, truncated = false;
  const build = (name, range, fromKey, level, trail, dev) => {
    if (count >= MAX_TREE_NODES) { truncated = true; return null; }
    count += 1;
    const hit = lock ? lockLookup(lock.packages, fromKey, name) : null;
    const node = { nom: name, plage: range, version: hit?.pkg.version ?? null, dev };
    if (!hit) node.statut = lock ? 'absent-du-verrou' : 'verrou-absent';
    node.dependances = [];
    if (hit && level < depth && !trail.has(hit.key)) {
      const next = new Set(trail).add(hit.key);
      for (const [child, childRange] of Object.entries({ ...(hit.pkg.dependencies ?? {}), ...(hit.pkg.optionalDependencies ?? {}) })) {
        const sub = build(child, String(childRange), hit.key, level + 1, next, dev);
        if (sub) node.dependances.push(sub);
      }
    }
    return node;
  };
  const tree = [];
  for (const [section, isDev] of [['dependencies', false], ['devDependencies', true], ['optionalDependencies', false]]) {
    if (isDev && !withDev) continue;
    for (const [name, range] of declared(section)) { const node = build(name, String(range), '', 1, new Set(), isDev); if (node) tree.push(node); }
  }
  return { value: tree, gestionnaire: 'npm', verrou: Boolean(lock), noeuds: count, tronque: truncated };
}

/** Sous-ensemble de semver : ^ ~ >= > <= < = et plages x. Retourne null si la plage n'est pas vérifiable ici. */
export function satisfiesRange(version, range) {
  const r = String(range).trim();
  if (!r || r === '*' || r === 'latest' || /^x$/i.test(r)) return true;
  if (/[\s|]|^(git|http|https|file|link|workspace|npm|github):|\//i.test(r)) return null;
  const v = parseSemver(version);
  const m = /^(\^|~|>=|<=|>|<|=)?v?(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?(?:-[0-9A-Za-z.-]+)?$/i.exec(r);
  if (!v || !m) return null;
  const op = m[1] ?? '';
  const num = (s) => (s === undefined || /^[x*]$/i.test(s) ? null : Number(s));
  const [maj, min, pat] = [Number(m[2]), num(m[3]), num(m[4])];
  const cmp = (a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]);
  const cur = [v.major, v.minor, v.patch];
  const low = [maj, min ?? 0, pat ?? 0];
  if (op === '' || op === '=') {
    if (min === null) return v.major === maj;
    if (pat === null) return v.major === maj && v.minor === min;
    return cmp(cur, low) === 0;
  }
  if (op === '>=') return cmp(cur, low) >= 0;
  if (op === '>') return min === null ? cmp(cur, [maj + 1, 0, 0]) >= 0 : pat === null ? cmp(cur, [maj, min + 1, 0]) >= 0 : cmp(cur, low) > 0;
  if (op === '<=') return cmp(cur, low) <= 0;
  if (op === '<') return cmp(cur, low) < 0;
  let high;
  if (op === '~') high = min === null ? [maj + 1, 0, 0] : [maj, min + 1, 0];
  else if (maj > 0 || min === null) high = [maj + 1, 0, 0];
  else if (min > 0 || pat === null) high = [0, min + 1, 0];
  else high = [0, 0, pat + 1];
  return cmp(cur, low) >= 0 && cmp(cur, high) < 0;
}

async function dependanceVerifier(root, args) {
  const only = args[0] === undefined || args[0] === '' ? null : textArg(args[0], 'nom');
  const manifest = await readManifest(root);
  if (!manifest) throw fail('manifest_not_found', 'package.json introuvable (la vérification ne porte que sur npm).', 404);
  const lock = await readLock(root);
  const problems = [];
  let checked = 0;
  const wanted = [];
  for (const section of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    const entries = manifest.data[section] && typeof manifest.data[section] === 'object' ? Object.entries(manifest.data[section]) : [];
    for (const [name, range] of entries) if (!only || name === only) wanted.push([name, String(range)]);
  }
  if (only && !wanted.length) throw fail('package_not_found', `Dépendance ${only} non déclarée dans package.json.`, 404);
  if (!lock) problems.push({ nom: null, statut: 'verrou-absent', details: 'package-lock.json absent ou illisible.' });
  for (const [name, range] of wanted) {
    checked += 1;
    let installed = null;
    const hit = lock ? lockLookup(lock.packages, '', name) : null;
    if (lock && !hit) { problems.push({ nom: name, statut: 'absent-du-verrou', attendu: range }); continue; }
    if (hit) installed = hit.pkg.version ?? null;
    const declaredInLock = lock?.packages?.['']?.dependencies?.[name] ?? lock?.packages?.['']?.devDependencies?.[name] ?? lock?.packages?.['']?.optionalDependencies?.[name];
    if (lock && declaredInLock !== undefined && declaredInLock !== range) problems.push({ nom: name, statut: 'verrou-obsolete', attendu: range, verrou: declaredInLock });
    const modPath = within(root, `node_modules/${name}/package.json`);
    const modText = await readOptional(modPath).catch(() => null);
    if (modText !== null) {
      let modVersion = null; try { modVersion = JSON.parse(modText).version ?? null; } catch { /* manifeste illisible */ }
      if (installed && modVersion && modVersion !== installed) problems.push({ nom: name, statut: 'node_modules-desynchronise', verrou: installed, installe: modVersion });
      installed = modVersion ?? installed;
    } else if (await stat(within(root, 'node_modules')).then(() => true, () => false)) {
      problems.push({ nom: name, statut: 'non-installee', attendu: range });
      continue;
    }
    if (installed) {
      const ok = satisfiesRange(installed, range);
      if (ok === false) problems.push({ nom: name, statut: 'version-incompatible', attendu: range, installe: installed });
      else if (ok === null) problems.push({ nom: name, statut: 'non-verifiable', attendu: range, installe: installed, details: 'Plage hors du sous-ensemble semver pris en charge.' });
    }
  }
  const blocking = problems.filter((p) => p.statut !== 'non-verifiable');
  return { value: blocking.length === 0, verifies: checked, problemes: problems };
}

// ── Paquets ──────────────────────────────────────────────────────────────────────────────
const PKG_NAME_RE = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/;
const PKG_SPEC_RE = /^(?:[\^~]|>=)?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const packageName = (v) => { const name = textArg(v, 'nom du paquet').trim(); if (name.length > 214 || !PKG_NAME_RE.test(name)) throw fail('invalid_package_name', 'Nom de paquet npm invalide.'); return name; };
function packageSpec(v) {
  const spec = textArg(v, 'version').trim();
  if (!PKG_SPEC_RE.test(spec)) throw fail('invalid_package_version', 'Version : X.Y.Z, ^X.Y.Z, ~X.Y.Z ou >=X.Y.Z (adresses, tags et chemins refusés).');
  return spec;
}
const sortKeys = (obj) => Object.fromEntries(Object.entries(obj).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

async function packageCommand(command, root, args, options) {
  const name = packageName(args[0]);
  const opts = objectArg(args[2]);
  const adapter = hostAdapter(options, 'packageManager', []) ?? null;
  const wantsLatest = args[1] === undefined || args[1] === '' || String(args[1]).trim().toLowerCase() === 'latest';
  let spec;
  if (wantsLatest) {
    if (typeof adapter?.resolveLatest !== 'function') throw fail('version_required', 'Précisez une version : aucun adaptateur de registre n’est disponible pour résoudre la dernière.');
    spec = `^${String(await adapter.resolveLatest(name)).trim()}`;
    packageSpec(spec);
  } else spec = packageSpec(args[1]);
  const file = within(root, 'package.json');
  return locked(file, async () => {
    const original = await readOptional(file);
    if (original === null) throw fail('manifest_not_found', 'package.json introuvable.', 404);
    const data = parseJson(original, 'package.json');
    const sections = ['dependencies', 'devDependencies', 'optionalDependencies'];
    const present = sections.find((s) => data[s] && Object.hasOwn(data[s], name));
    let section, previous = null, major = false;
    if (command === 'paquet-installer') {
      if (present) throw fail('package_exists', `${name} est déjà déclaré (${present}) : utilisez paquet-mettre-a-jour.`, 409);
      section = boolValue(opts.dev, 'dev', false) ? 'devDependencies' : 'dependencies';
      if (boolValue(opts.exact, 'exact', false)) spec = spec.replace(/^[\^~]|^>=/, '');
    } else {
      if (!present) throw fail('package_not_found', `${name} n’est pas déclaré : utilisez paquet-installer.`, 404);
      section = present; previous = String(data[section][name]);
      if (previous === spec) return { value: false, inchange: true, nom: name, specification: spec };
      const oldV = parseSemver(previous.replace(/^[\^~]|^>=/, '')), newV = parseSemver(spec.replace(/^[\^~]|^>=/, ''));
      if (oldV && newV) {
        const diff = (newV.major - oldV.major) || (newV.minor - oldV.minor) || (newV.patch - oldV.patch);
        if (diff < 0 && !boolValue(opts.retrograder, 'retrograder', false)) throw fail('downgrade_refused', `Rétrogradation de ${previous} vers ${spec} refusée (options.retrograder pour l’autoriser).`, 409);
        major = newV.major !== oldV.major;
      }
    }
    data[section] = sortKeys({ ...(data[section] ?? {}), [name]: spec });
    await writeAtomic(file, dumpJson(data, detectIndent(original)));
    const result = { value: true, nom: name, specification: spec, section, ancienne: previous, changementMajeur: major, manifestMisAJour: true };
    const method = command === 'paquet-installer' ? 'install' : 'update';
    if (typeof adapter?.[method] !== 'function') return { ...result, installation: 'non-executee', raison: 'Aucun gestionnaire de paquets fourni par l’hôte : le manifeste est à jour, lancez l’installation depuis l’hôte.' };
    try {
      const outcome = await adapter[method](root, command === 'paquet-installer' ? { name, spec, dev: section === 'devDependencies' } : { name, spec });
      return { ...result, installation: 'executee', resultat: outcome ?? null };
    } catch (error) {
      await writeAtomic(file, original);
      throw Object.assign(fail('package_manager_failed', `Le gestionnaire de paquets a échoué (manifeste restauré) : ${String(error?.message ?? error).slice(0, 200)}`, 502), { cause: error });
    }
  });
}

// ── Signature et publication ─────────────────────────────────────────────────────────────
const SIG_FORMAT = 'berkios-app-signature/1';
const MAX_ARTIFACT_FILES = 5000, MAX_ARTIFACT_BYTES = 512 * 1024 * 1024;
const hashFile = (file) => new Promise((resolve, reject) => {
  const hash = createHash('sha256'); const stream = createReadStream(file);
  stream.on('error', reject); stream.on('data', (chunk) => hash.update(chunk)); stream.on('end', () => resolve(hash.digest('hex')));
});
/** Empreinte d'un fichier, ou d'un dossier (liste triée des fichiers et de leurs empreintes ; liens symboliques refusés). */
async function digestArtifact(target) {
  const info = await lstat(target);
  if (info.isSymbolicLink()) throw fail('invalid_artifact', 'Un lien symbolique ne peut pas être signé.', 422);
  if (info.isFile()) return { type: 'fichier', sha256: await hashFile(target), octets: info.size, fichiers: 1 };
  if (!info.isDirectory()) throw fail('invalid_artifact', 'L’artefact doit être un fichier ou un dossier.', 422);
  const list = []; let total = 0;
  const stack = [target];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) throw fail('invalid_artifact', 'Le dossier contient un lien symbolique : signature refusée.', 422);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) {
        const size = (await stat(full)).size; total += size;
        if (list.length >= MAX_ARTIFACT_FILES || total > MAX_ARTIFACT_BYTES) throw fail('artifact_too_large', 'Artefact trop volumineux (5000 fichiers / 512 Mio maximum).', 413);
        list.push({ rel: posix(path.relative(target, full)), full });
      }
    }
  }
  list.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  const hash = createHash('sha256');
  for (const item of list) hash.update(`${item.rel}\0${await hashFile(item.full)}\n`);
  return { type: 'dossier', sha256: hash.digest('hex'), octets: total, fichiers: list.length };
}
const signedPayload = ({ nom, sha256, octets, version }) => `${SIG_FORMAT}\nname:${nom}\nsha256:${sha256}\nbytes:${octets}\nversion:${version ?? ''}`;
const sigFileFor = (target) => `${target}.sig.json`;
const keyFingerprint = (publicKey) => createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('hex');

async function signerApplication(root, args) {
  const target = within(root, textArg(args[0], 'chemin'));
  const opts = objectArg(args[2]);
  let privateKey, algorithm;
  try {
    privateKey = createPrivateKey(textArg(args[1], 'clé privée').replace(/\\n/g, '\n').trim());
  } catch { throw fail('invalid_key', 'Clé privée PEM invalide.'); }
  if (privateKey.asymmetricKeyType === 'ec' && privateKey.asymmetricKeyDetails?.namedCurve === 'prime256v1') algorithm = 'ecdsa-p256';
  else if (privateKey.asymmetricKeyType === 'rsa' && (privateKey.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048) algorithm = 'rsa-pss-sha256';
  else throw fail('invalid_key', 'Clé attendue : ECDSA P-256 ou RSA d’au moins 2048 bits (voir cle-signature-generer).');
  const sigFile = sigFileFor(target);
  const replace = boolValue(opts.replace, 'replace', false);
  const digest = await digestArtifact(target);
  const version = (await currentVersion(root).catch(() => null)) ?? null;
  const nom = path.basename(target);
  const publicKey = createPublicKey(privateKey);
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
  const payload = signedPayload({ nom, sha256: digest.sha256, octets: digest.octets, version });
  const signature = signer(payload, privateKey.export({ type: 'pkcs8', format: 'pem' }), algorithm);
  const record = { format: SIG_FORMAT, nom, type: digest.type, sha256: digest.sha256, octets: digest.octets, fichiers: digest.fichiers, version, algorithme: algorithm, empreinteCle: keyFingerprint(publicKey), clePublique: publicPem, signature, signeLe: new Date().toISOString() };
  try { await writeFile(sigFile, dumpJson(record), { encoding: 'utf8', flag: replace ? 'w' : 'wx' }); }
  catch (e) { if (e.code === 'EEXIST') throw fail('file_exists', 'Une signature existe déjà (options.replace pour la remplacer).', 409); throw e; }
  return { value: true, signature: posix(path.relative(root, sigFile)), algorithme: algorithm, sha256: digest.sha256, empreinteCle: record.empreinteCle, version, note: 'Signature BERKIOS (intégrité et provenance). Elle ne remplace pas la signature de code Authenticode, Apple ou Android exigée par les boutiques.' };
}

/** Vérifie le fichier .sig.json d'un artefact : recalcule l'empreinte puis contrôle la signature. */
export async function verifyApplicationSignature(root, rel, { trustedKeyFingerprint } = {}) {
  const target = within(root, rel);
  const text = await readOptional(sigFileFor(target));
  if (text === null) return { ok: false, raison: 'signature_absente' };
  let record;
  try { record = parseJson(text, 'signature'); } catch { return { ok: false, raison: 'signature_illisible' }; }
  if (record.format !== SIG_FORMAT) return { ok: false, raison: 'format_inconnu' };
  const digest = await digestArtifact(target);
  if (digest.sha256 !== record.sha256 || digest.octets !== record.octets) return { ok: false, raison: 'artefact_modifie' };
  let valid = false;
  try { valid = verifierSignature(signedPayload(record), record.signature, record.clePublique, record.algorithme); } catch { valid = false; }
  if (!valid) return { ok: false, raison: 'signature_invalide' };
  const fingerprint = keyFingerprint(createPublicKey(record.clePublique));
  if (fingerprint !== record.empreinteCle) return { ok: false, raison: 'empreinte_incoherente' };
  if (trustedKeyFingerprint && fingerprint !== trustedKeyFingerprint) return { ok: false, raison: 'cle_non_approuvee', empreinteCle: fingerprint };
  return { ok: true, empreinteCle: fingerprint, version: record.version ?? null, algorithme: record.algorithme, identiteVerifiee: Boolean(trustedKeyFingerprint) };
}

const PUBLISH_TARGETS = Object.freeze({
  'google-play': { ext: ['.aab', '.apk'], aliases: ['play-store', 'play', 'android'] },
  'app-store': { ext: ['.ipa'], aliases: ['appstore', 'ios'] },
  'microsoft-store': { ext: ['.msix', '.msixbundle', '.appx', '.appxbundle'], aliases: ['windows', 'microsoft'] },
  web: { ext: ['.zip', ''], aliases: ['site'] },
});
const TRACKS = ['internal', 'beta', 'production'];
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const changelogSection = (text, version) => {
  const m = new RegExp(`^## \\[?v?${escapeRe(version)}\\]?(?=\\s|$).*$`, 'm').exec(text ?? '');
  if (!m) return null;
  const rest = text.slice(m.index + m[0].length);
  const next = rest.search(/^## /m);
  return `${m[0]}${next === -1 ? rest : rest.slice(0, next)}`.trim();
};

async function publierApplication(root, args, options) {
  const rel = textArg(args[0], 'chemin');
  const targetName = textArg(args[1], 'cible').trim().toLowerCase();
  const store = Object.keys(PUBLISH_TARGETS).find((k) => k === targetName || PUBLISH_TARGETS[k].aliases.includes(targetName));
  if (!store) throw fail('invalid_argument', `Cible : ${Object.keys(PUBLISH_TARGETS).join(', ')}.`);
  const opts = objectArg(args[2]);
  const track = opts.track === undefined ? 'internal' : String(opts.track);
  if (!TRACKS.includes(track)) throw fail('invalid_argument', `Piste : ${TRACKS.join(', ')}.`);
  const dryRun = boolValue(opts.dryRun, 'dryRun', true);
  const target = within(root, rel);
  const info = await lstat(target).catch((e) => { if (e.code === 'ENOENT') throw fail('artifact_not_found', 'Artefact introuvable.', 404); throw e; });
  const ext = info.isDirectory() ? '' : path.extname(target).toLowerCase();
  if (!PUBLISH_TARGETS[store].ext.includes(ext) || (ext === '' && !info.isDirectory())) throw fail('artifact_target_mismatch', `${store} attend : ${PUBLISH_TARGETS[store].ext.map((e) => e || 'un dossier').join(', ')}.`, 422);
  const trusted = typeof opts.empreinteCle === 'string' ? opts.empreinteCle.trim().toLowerCase() : undefined;
  const check = await verifyApplicationSignature(root, rel, { trustedKeyFingerprint: trusted });
  if (!check.ok) throw fail('signature_check_failed', `Publication refusée : signature non valide (${check.raison}). Signez l’artefact avec signer-application.`, 422);
  const version = check.version ?? (await currentVersion(root));
  if (!version) throw fail('version_not_found', 'Version introuvable : la signature ne la contient pas et le projet n’en déclare aucune.', 404);
  const changelogText = await readOptional(within(root, 'CHANGELOG.md'));
  const notes = changelogSection(changelogText, version);
  const warnings = [];
  if (!check.identiteVerifiee) warnings.push('Clé de signature non épinglée : fournissez options.empreinteCle pour vérifier l’identité du signataire.');
  if (!notes) warnings.push(`Aucune entrée de CHANGELOG.md pour la version ${version}.`);
  const plan = { cible: store, piste: track, artefact: posix(path.relative(root, target)), version, signature: { valide: true, empreinteCle: check.empreinteCle, algorithme: check.algorithme }, changelog: Boolean(notes), avertissements: warnings };
  if (dryRun) return { value: false, simulation: true, plan };
  if (!notes) throw fail('changelog_missing', `Publication réelle refusée : générez l’entrée de CHANGELOG.md de ${version} (changelog-generer).`, 422);
  if (track === 'production' && boolValue(opts.confirmerProduction, 'confirmerProduction', false) !== true) throw fail('confirmation_required', 'Publication en production : options.confirmerProduction doit valoir true.', 409);
  const publisher = hostAdapter(options, 'publisher', ['publish']);
  if (!publisher) throw fail('publisher_unavailable', 'Aucun adaptateur de publication n’est configuré par l’hôte (identifiants et API de boutique restent côté hôte).', 501);
  let outcome;
  try { outcome = await publisher.publish({ cible: store, piste: track, fichier: target, version, notes: notes.slice(0, 4000), signature: { empreinteCle: check.empreinteCle } }); }
  catch (error) { throw Object.assign(fail('publish_failed', `Échec de la publication : ${String(error?.message ?? error).slice(0, 200)}`, 502), { cause: error }); }
  const historyFile = within(root, '.berkios/publications.json');
  await locked(historyFile, async () => {
    const text = await readOptional(historyFile);
    const history = text ? (parseJson(text, 'publications.json').publications ?? []) : [];
    history.push({ cible: store, piste: track, version, artefact: plan.artefact, publieLe: new Date().toISOString(), reference: outcome?.id ?? outcome?.identifiant ?? null });
    await writeAtomic(historyFile, dumpJson({ schemaVersion: 1, publications: history.slice(-200) }));
  });
  return { value: true, publie: true, plan, resultat: outcome ?? null };
}

// ── Changelog ────────────────────────────────────────────────────────────────────────────
const CHANGELOG_SECTIONS = ['Changements incompatibles', 'Sécurité', 'Ajouts', 'Corrections', 'Performances', 'Modifications', 'Documentation', 'Maintenance', 'Autres'];
const TYPE_TO_SECTION = { feat: 'Ajouts', feature: 'Ajouts', add: 'Ajouts', ajout: 'Ajouts', fix: 'Corrections', bugfix: 'Corrections', correctif: 'Corrections', perf: 'Performances', refactor: 'Modifications', change: 'Modifications', update: 'Modifications', docs: 'Documentation', doc: 'Documentation', security: 'Sécurité', sec: 'Sécurité', securite: 'Sécurité', test: 'Maintenance', chore: 'Maintenance', build: 'Maintenance', ci: 'Maintenance', style: 'Maintenance' };
const COMMIT_RE = /^([A-Za-z]+)(?:\(([^)\n]{1,40})\))?(!)?:\s*(.+)$/;
const MAX_ITEMS = 1000;
const cleanLine = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, 500);

function classifyItem(item) {
  let type, scope, message, breaking = false;
  if (typeof item === 'string') {
    const m = COMMIT_RE.exec(item.split(/\r?\n/)[0].trim());
    if (m) { type = m[1].toLowerCase(); scope = m[2]; breaking = Boolean(m[3]); message = m[4]; } else message = item;
    if (/BREAKING[ -]CHANGE/.test(item)) breaking = true;
  } else if (item && typeof item === 'object' && typeof item.message === 'string') {
    type = typeof item.type === 'string' ? item.type.toLowerCase() : undefined; scope = typeof item.scope === 'string' ? item.scope : undefined; message = item.message; breaking = item.breaking === true;
  } else throw fail('invalid_argument', 'Chaque entrée doit être un texte ou un objet { type, message, scope? }.');
  message = cleanLine(message);
  if (!message) return null;
  const section = breaking ? 'Changements incompatibles' : (TYPE_TO_SECTION[type] ?? 'Autres');
  return { section, line: scope ? `**${cleanLine(scope)}** : ${message}` : message };
}

async function changelogGenerer(root, args, options) {
  const opts = objectArg(args[2]);
  let version;
  if (args[0] === undefined || args[0] === '') version = await currentVersion(root);
  else { const parsed = parseSemver(textArg(args[0], 'version').trim().replace(/^v/, '')); version = parsed ? formatSemver(parsed) : null; }
  if (!version) throw fail('invalid_version', 'Version introuvable ou invalide (format X.Y.Z).', 422);
  let items = args[1];
  if (typeof items === 'string' && items.trim().startsWith('[')) { try { items = JSON.parse(items); } catch { throw fail('invalid_argument', 'items : liste JSON invalide.'); } }
  if (typeof items === 'string') items = items.split(/\r?\n/).filter((l) => l.trim());
  if (items === undefined || items === null || items === '') {
    const git = hostAdapter(options, 'git', ['log']);
    if (!git) throw fail('entries_required', 'Fournissez la liste des changements (items) : aucun adaptateur git n’est configuré par l’hôte.');
    items = await git.log({ depuisDernierTag: true });
  }
  if (!Array.isArray(items) || !items.length) throw fail('invalid_argument', 'items : liste non vide attendue.');
  if (items.length > MAX_ITEMS) throw fail('too_many_items', `${MAX_ITEMS} entrées maximum.`, 413);
  const date = opts.date === undefined ? today() : String(opts.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw fail('invalid_argument', 'date : format AAAA-MM-JJ.');
  const groups = new Map();
  for (const item of items) {
    const entry = classifyItem(item);
    if (!entry) continue;
    if (!groups.has(entry.section)) groups.set(entry.section, []);
    if (!groups.get(entry.section).includes(entry.line)) groups.get(entry.section).push(entry.line);
  }
  if (!groups.size) throw fail('invalid_argument', 'Aucune entrée exploitable.');
  const body = CHANGELOG_SECTIONS.filter((s) => groups.has(s)).map((s) => `### ${s}\n${groups.get(s).map((l) => `- ${l}`).join('\n')}`).join('\n\n');
  const section = `## v${version} — ${date}\n\n${body}\n`;
  if (!boolValue(opts.ecrire, 'ecrire', true)) return { value: section, version, ecrit: false };
  const file = within(root, 'CHANGELOG.md');
  return locked(file, async () => {
    const text = (await readOptional(file)) ?? '';
    if (changelogSection(text, version)) throw fail('changelog_exists', `CHANGELOG.md contient déjà une section pour ${version}.`, 409);
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const block = section.replace(/\n/g, eol);
    const firstSection = text.search(/^## /m);
    let next;
    if (!text) next = `# Changelog${eol}${eol}${block}`;
    else if (firstSection === -1) next = `${text.replace(/\s*$/, '')}${eol}${eol}${block}`;
    else next = `${text.slice(0, firstSection)}${block}${eol}${text.slice(firstSection)}`;
    await writeAtomic(file, next);
    return { value: section, version, ecrit: true, fichier: 'CHANGELOG.md', entrees: [...groups.values()].reduce((n, l) => n + l.length, 0) };
  });
}

// ── Migrations de schéma ─────────────────────────────────────────────────────────────────
const MIGRATIONS_DIR = 'migrations';
const MIGRATION_FILE_RE = /^(\d{14})_([a-z0-9_]{1,60})\.sql$/;
const MIGRATION_NAME_RE = /^[a-z0-9_]{1,60}$/;
const MIGRATIONS_TABLE = '_berkios_migrations';
const MAX_MIGRATIONS = 500, MAX_MIGRATION_BYTES = 256 * 1024;
const MIGRATION_TEMPLATE = (name) => `-- BERKIOS migration : ${name}\n-- up\n-- Instructions SQL d’application (une seule base, schéma cible).\n\n-- down\n-- Instructions SQL d’annulation (inverse exact de « up »).\n`;

function parseMigration(text) {
  const up = [], down = [];
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const marker = /^--\s*(up|down)\s*$/i.exec(line);
    if (marker) { current = marker[1].toLowerCase() === 'up' ? up : down; continue; }
    if (current) current.push(line);
  }
  const meaningful = (lines) => lines.some((l) => l.trim() && !l.trim().startsWith('--'));
  return { up: up.join('\n').trim(), down: down.join('\n').trim(), hasUp: meaningful(up), hasDown: meaningful(down) };
}
const timestamp = () => new Date().toISOString().replace(/\D/g, '').slice(0, 14);

async function listMigrations(root) {
  const dir = within(root, MIGRATIONS_DIR);
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  const files = entries.filter((e) => e.isFile() && MIGRATION_FILE_RE.test(e.name)).map((e) => e.name).sort();
  if (files.length > MAX_MIGRATIONS) throw fail('too_many_migrations', `Plus de ${MAX_MIGRATIONS} migrations.`, 413);
  const out = [];
  for (const file of files) {
    const m = MIGRATION_FILE_RE.exec(file);
    const text = await boundedText(path.join(dir, file));
    if (Buffer.byteLength(text) > MAX_MIGRATION_BYTES) throw fail('file_too_large', `${file} dépasse 256 Kio.`, 413);
    out.push({ id: m[1], nom: m[2], fichier: `${MIGRATIONS_DIR}/${file}`, checksum: createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex'), ...parseMigration(text) });
  }
  return out;
}
function requireDb(db) {
  if (!db || typeof db.prepare !== 'function' || typeof db.exec !== 'function') throw fail('db_unavailable', 'Aucun adaptateur SQL (prepare + exec) n’est fourni par l’hôte.', 501);
  return db;
}
async function appliedMigrations(db) {
  await db.exec(`CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (id TEXT PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at TEXT NOT NULL)`);
  const rows = await db.prepare(`SELECT id, name, checksum, applied_at FROM ${MIGRATIONS_TABLE} ORDER BY id`).all();
  return new Map(rows.map((r) => [String(r.id), r]));
}
async function inTransaction(db, task) {
  await db.exec('BEGIN');
  try { const result = await task(); await db.exec('COMMIT'); return result; } catch (e) { try { await db.exec('ROLLBACK'); } catch { /* rollback déjà effectué par le moteur */ } throw e; }
}
function migrationStates(files, applied) {
  const known = new Set(files.map((f) => f.id));
  const states = files.map((f) => {
    const row = applied?.get(f.id);
    return { id: f.id, nom: f.nom, etat: !applied ? 'inconnu' : !row ? 'en-attente' : row.checksum === f.checksum ? 'appliquee' : 'modifiee', appliqueeLe: row?.applied_at ?? null, annulable: f.hasDown };
  });
  if (applied) for (const row of applied.values()) if (!known.has(String(row.id))) states.push({ id: String(row.id), nom: row.name, etat: 'orpheline', appliqueeLe: row.applied_at, annulable: false });
  return states;
}

async function migrationSchema(root, args, options) {
  const action = textArg(args[0], 'action').trim().toLowerCase();
  const opts = objectArg(args[2]);
  if (action === 'creer') {
    const name = textArg(args[1], 'nom').trim().toLowerCase();
    if (!MIGRATION_NAME_RE.test(name)) throw fail('invalid_argument', 'Nom de migration : 1 à 60 caractères (minuscules, chiffres, _).');
    const existing = await listMigrations(root);
    if (existing.some((m) => m.nom === name)) throw fail('migration_exists', `Une migration « ${name} » existe déjà.`, 409);
    const stamp = opts.timestamp === undefined ? timestamp() : String(opts.timestamp);
    if (!/^\d{14}$/.test(stamp)) throw fail('invalid_argument', 'timestamp : 14 chiffres AAAAMMJJHHMMSS.');
    if (existing.length && stamp <= existing[existing.length - 1].id) throw fail('migration_order', 'Une migration plus récente existe déjà : l’ordre doit rester croissant.', 409);
    const file = within(root, `${MIGRATIONS_DIR}/${stamp}_${name}.sql`);
    await mkdir(path.dirname(file), { recursive: true });
    try { await writeFile(file, MIGRATION_TEMPLATE(name), { encoding: 'utf8', flag: 'wx' }); } catch (e) { if (e.code === 'EEXIST') throw fail('migration_exists', 'Migration déjà créée.', 409); throw e; }
    return { value: posix(path.relative(root, file)), id: stamp, nom: name };
  }
  if (!['statut', 'appliquer', 'annuler'].includes(action)) throw fail('invalid_argument', 'Action : creer, statut, appliquer ou annuler.');
  const files = await listMigrations(root);
  if (action === 'statut') {
    const db = options?.db;
    const applied = db && typeof db.prepare === 'function' && typeof db.exec === 'function' ? await appliedMigrations(db) : null;
    const states = migrationStates(files, applied);
    const count = (etat) => states.filter((s) => s.etat === etat).length;
    return { value: states, base: applied !== null, resume: { total: states.length, appliquees: count('appliquee'), enAttente: count('en-attente'), modifiees: count('modifiee'), orphelines: count('orpheline') } };
  }
  const db = requireDb(options?.db);
  return locked(`migration:${path.resolve(root)}`, async () => {
    const applied = await appliedMigrations(db);
    const states = migrationStates(files, applied);
    const broken = states.filter((s) => s.etat === 'modifiee' || s.etat === 'orpheline');
    if (broken.length) throw fail('migration_drift', `Historique incohérent : ${broken.map((s) => `${s.id} (${s.etat})`).join(', ')}. Corrigez avant de poursuivre.`, 409);
    if (action === 'appliquer') {
      const limit = args[1] === undefined || args[1] === '' ? null : textArg(args[1], 'cible');
      if (limit !== null && !/^\d{14}$/.test(limit)) throw fail('invalid_argument', 'Cible : identifiant de migration (14 chiffres).');
      if (limit !== null && !files.some((f) => f.id === limit)) throw fail('migration_not_found', `Migration ${limit} introuvable.`, 404);
      const pending = files.filter((f) => !applied.has(f.id) && (limit === null || f.id <= limit));
      const done = [];
      for (const migration of pending) {
        if (!migration.hasUp) throw fail('migration_empty', `${migration.fichier} : section « -- up » vide.`, 422);
        try {
          await inTransaction(db, async () => {
            await db.exec(migration.up);
            await db.prepare(`INSERT INTO ${MIGRATIONS_TABLE} (id, name, checksum, applied_at) VALUES (?, ?, ?, ?)`).run(migration.id, migration.nom, migration.checksum, new Date().toISOString());
          });
        } catch (error) {
          throw Object.assign(fail('migration_failed', `Échec de ${migration.fichier} (transaction annulée) : ${String(error?.message ?? error).slice(0, 200)}`, 500), { cause: error, appliquees: done });
        }
        done.push(migration.id);
      }
      return { value: done.length, appliquees: done, enAttente: pending.length - done.length };
    }
    // annuler
    if (boolValue(opts.confirmer, 'confirmer', false) !== true) throw fail('confirmation_required', 'L’annulation peut détruire des données : passez options.confirmer = true.', 409);
    const count = args[1] === undefined || args[1] === '' ? 1 : Number(args[1]);
    if (!Number.isInteger(count) || count < 1 || count > 10) throw fail('invalid_argument', 'Nombre de migrations à annuler : entier de 1 à 10.');
    const targets = files.filter((f) => applied.has(f.id)).slice(-count).reverse();
    if (!targets.length) return { value: 0, annulees: [] };
    const missing = targets.find((m) => !m.hasDown);
    if (missing) throw fail('migration_no_down', `${missing.fichier} n’a pas de section « -- down » : annulation impossible.`, 422);
    const undone = [];
    for (const migration of targets) {
      try {
        await inTransaction(db, async () => { await db.exec(migration.down); await db.prepare(`DELETE FROM ${MIGRATIONS_TABLE} WHERE id = ?`).run(migration.id); });
      } catch (error) {
        throw Object.assign(fail('migration_failed', `Échec de l’annulation de ${migration.fichier} (transaction annulée) : ${String(error?.message ?? error).slice(0, 200)}`, 500), { cause: error, annulees: undone });
      }
      undone.push(migration.id);
    }
    return { value: undone.length, annulees: undone };
  });
}

// ── Exécution ────────────────────────────────────────────────────────────────────────────
export async function executeProjectBuildCommand(command, args = [], { root, options = {} } = {}) {
  switch (command) {
    case 'version-actuelle': return versionActuelle(root, args);
    case 'version-incrementer': return versionIncrementer(root, args);
    case 'build-configurer': return buildConfigurer(root, args);
    case 'variable-environnement-lire': case 'variable-environnement-lister': case 'variable-environnement-ajouter':
    case 'variable-environnement-modifier': case 'variable-environnement-editer': case 'variable-environnement-supprimer':
      return envCommand(command, root, args, options);
    case 'feature-flag-verifier': case 'feature-flag-activer': case 'feature-flag-desactiver': case 'feature-flag-lister':
      return flagsCommand(command, root, args);
    case 'asset-charger': return assetCharger(root, args);
    case 'arbre-dependance': return arbreDependance(root, args);
    case 'dependance-verifier': return dependanceVerifier(root, args);
    case 'paquet-installer': case 'paquet-mettre-a-jour': return packageCommand(command, root, args, options);
    case 'signer-application': return signerApplication(root, args);
    case 'publier-application': return publierApplication(root, args, options);
    case 'changelog-generer': return changelogGenerer(root, args, options);
    case 'migration-schema': return migrationSchema(root, args, options);
    default: throw fail('command_unavailable', `Commande de projet inconnue : ${String(command).slice(0, 80)}`, 501);
  }
}
