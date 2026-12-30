/**
 * Extraction statique des modules VBA d'un `vbaProject.bin` (MS-OVBA / MS-CFB).
 *
 *  - Conteneur : bibliothèque `cfb` (déjà utilisée par SheetJS).
 *  - Flux `VBA/dir` : compressé MS-OVBA, décrit les modules (nom, flux, TextOffset, type).
 *  - Flux de module : PerformanceCache (p-code, ignoré) jusqu'à `TextOffset`, puis source compressée.
 *  - Flux `PROJECT` : précise la nature des modules de type « classe » (Document / Class / BaseClass).
 *
 * Ne lit que du texte source : rien n'est compilé ni exécuté. Accepte aussi le conteneur d'un `.xls`
 * (le dossier `_VBA_PROJECT_CUR` est détecté par son chemin). Aucune dépendance à `node:fs`.
 */
import CFB from 'cfb';
import { decompressVba, DEFAULT_MAX_OUTPUT_BYTES } from './vba-decompress.mjs';

const CFB_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const MAX_MODULES = 4096;
const MAX_TOTAL_SOURCE_BYTES = 64 * 1024 * 1024;

const CODEPAGE_LABELS = new Map([
  [932, 'shift_jis'], [936, 'gbk'], [949, 'euc-kr'], [950, 'big5'], [10000, 'macintosh'], [65001, 'utf-8'],
  ...[1250, 1251, 1252, 1253, 1254, 1255, 1256, 1257, 1258].map(cp => [cp, `windows-${cp}`]),
]);
const EXTENSIONS = { standard: '.bas', class: '.cls', document: '.cls', form: '.frm' };

const diag = (severity, code, message, extra = {}) => ({ severity, code, message, ...extra });

/** Vrai si le module contient autre chose que des attributs, `Option …` et commentaires (les modules de feuilles vides n'ont que cela). */
export function hasExecutableCode(source) {
  return String(source).split('\n').some(line => { const t = line.trim(); return t !== '' && !/^(Attribute\s|Option\s|Rem\b|')/i.test(t); });
}

function makeDecoder(codepage, diagnostics) {
  const label = CODEPAGE_LABELS.get(codepage);
  if (label) { try { return { decode: bytes => new TextDecoder(label).decode(bytes), label }; } catch { /* repli ci-dessous */ } }
  diagnostics.push(diag('warning', 'VBA_CODEPAGE_UNSUPPORTED', `Page de code VBA ${codepage} non prise en charge : les caractères accentués du code source peuvent être altérés (lecture en Latin-1).`));
  return { decode: bytes => new TextDecoder('latin1').decode(bytes), label: 'latin1' };
}

function toUint8(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  throw new TypeError('vbaProject.bin doit être fourni sous forme de Uint8Array, Buffer ou ArrayBuffer.');
}

function readCfb(bytes) {
  const isNode = typeof Buffer !== 'undefined';
  return CFB.read(isNode ? Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength) : bytes, { type: isNode ? 'buffer' : 'array' });
}

/** Indexe les flux par chemin normalisé (sans « Root Entry/ », en minuscules : les noms CFB sont insensibles à la casse). */
function indexStreams(container) {
  const streams = new Map();
  container.FullPaths.forEach((fullPath, i) => {
    const entry = container.FileIndex[i];
    if (!entry || entry.type !== 2) return; // 2 = flux
    const path = fullPath.replace(/^[^/]*\//, '');
    streams.set(path.toLowerCase(), { path, content: Uint8Array.from(entry.content || []) });
  });
  return streams;
}

/** Parcourt les enregistrements du flux `dir` (id 16 bits, taille 32 bits, données). */
function parseDirStream(dir, decoder) {
  const view = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  const project = { name: null, codepage: 1252, references: [], constants: null };
  const modules = [];
  let current = null, lastReference = null, pos = 0, sawTerminator = false;
  const bytesToText = (data, unicode = false) => (unicode ? new TextDecoder('utf-16le').decode(data) : decoder.decode(data));
  while (pos + 6 <= dir.length) {
    const id = view.getUint16(pos, true);
    if (id === 0x09) { pos += 12; continue; } // PROJECTVERSION : champ « taille » fixe (4) suivi de 6 octets
    const size = view.getUint32(pos + 2, true);
    const start = pos + 6, end = start + size;
    if (end > dir.length) throw new Error(`Enregistrement 0x${id.toString(16)} tronqué dans le flux dir (décalage ${pos}).`);
    const data = dir.subarray(start, end);
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    pos = end;
    switch (id) {
      case 0x03: project.codepage = dv.getUint16(0, true); break;
      case 0x04: project.name = bytesToText(data); break;
      case 0x0c: project.constants = bytesToText(data); break;
      case 0x16: lastReference = { name: bytesToText(data), libid: null }; project.references.push(lastReference); break;
      case 0x0d: case 0x0e: case 0x2f: { // références : libid précédé de sa longueur (0x33, simple indice, est ignoré)
        if (data.length >= 4) {
          const len = dv.getUint32(0, true);
          const libid = len <= data.length - 4 ? bytesToText(data.subarray(4, 4 + len)) : null;
          if (!lastReference || lastReference.libid) project.references.push(lastReference = { name: null, libid });
          else lastReference.libid = libid;
        }
        break;
      }
      case 0x19: current = { name: bytesToText(data), streamName: null, textOffset: 0, type: null, readOnly: false, private: false }; break;
      case 0x47: if (current) current.name = bytesToText(data, true); break;
      case 0x1a: if (current) current.streamName = bytesToText(data); break;
      case 0x32: if (current) current.streamName = bytesToText(data, true); break;
      case 0x31: if (current) current.textOffset = dv.getUint32(0, true); break;
      case 0x21: if (current) current.type = 'procedural'; break;
      case 0x22: if (current) current.type = 'class'; break;
      case 0x25: if (current) current.readOnly = true; break;
      case 0x28: if (current) current.private = true; break;
      case 0x2b: if (current) { modules.push(current); current = null; } if (modules.length > MAX_MODULES) throw new Error('Trop de modules VBA déclarés.'); break;
      case 0x10: sawTerminator = true; break;
      default: break; // enregistrement non utilisé : ignoré grâce à sa taille
    }
    if (sawTerminator) break;
  }
  if (current) modules.push(current); // module sans terminateur : conservé, signalé par l'appelant
  return { project, modules, complete: sawTerminator && !current };
}

/** Flux `PROJECT` (texte « clé=valeur ») : nature des modules et indicateur de verrouillage. */
function parseProjectStream(content, decoder) {
  const kinds = new Map();
  let locked = false;
  for (const line of decoder.decode(content).split(/\r?\n/)) {
    if (/^\[/.test(line)) break; // sections [Host Extender Info], [Workspace] : hors sujet
    const m = /^(Module|Class|Document|BaseClass|Package|CMG|DPB|GC)=(.*)$/.exec(line);
    if (!m) continue;
    if (/^(CMG|DPB|GC)$/.test(m[1])) { locked = true; continue; }
    const name = m[2].split('/')[0].trim();
    const kind = { Module: 'standard', Class: 'class', Document: 'document', BaseClass: 'form' }[m[1]];
    if (kind && name) kinds.set(name.toLowerCase(), kind);
  }
  return { kinds, locked };
}

function safeFileStem(name, used) {
  let stem = String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_').slice(0, 120) || 'Module';
  let candidate = stem, n = 2;
  while (used.has(candidate.toLowerCase())) candidate = `${stem}_${n++}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

/**
 * @param {Uint8Array|ArrayBuffer} input  contenu de `vbaProject.bin` (ou d'un `.xls` : conteneur CFB complet)
 * @param {{ maxModuleBytes?: number }} [options]
 * @returns {{ ok: boolean, project: object|null, modules: object[], diagnostics: object[] }}
 *   `modules[i]` : { name, streamName, kind: 'standard'|'class'|'document'|'form', fileName, source, hasCode,
 *   textOffset, readOnly, private, designerPresent }
 */
export function readVbaProject(input, options = {}) {
  const diagnostics = [];
  const fail = (code, message) => { diagnostics.push(diag('error', code, message)); return { ok: false, project: null, modules: [], diagnostics }; };
  let bytes;
  try { bytes = toUint8(input); } catch (error) { return fail('VBA_PROJECT_UNREADABLE', error.message); }
  if (bytes.length < 512 || CFB_MAGIC.some((b, i) => bytes[i] !== b)) return fail('VBA_PROJECT_NOT_CFB', 'Le projet VBA n’est pas un conteneur CFB valide (signature absente).');
  let streams;
  try { streams = indexStreams(readCfb(bytes)); }
  catch (error) { return fail('VBA_PROJECT_UNREADABLE', `Conteneur VBA illisible : ${error.message}`); }
  const dirKey = [...streams.keys()].find(k => k === 'vba/dir' || k.endsWith('/vba/dir'));
  if (!dirKey) return fail('VBA_DIR_STREAM_MISSING', 'Flux VBA/dir introuvable : ce n’est pas un projet VBA exploitable.');
  const root = dirKey.slice(0, dirKey.length - 'vba/dir'.length); // '' pour .xlsm, '_vba_project_cur/' pour .xls
  const maxModuleBytes = Number.isFinite(options.maxModuleBytes) ? options.maxModuleBytes : DEFAULT_MAX_OUTPUT_BYTES;

  let parsed;
  try {
    const dir = decompressVba(streams.get(dirKey).content, { maxOutputBytes: 4 * 1024 * 1024 });
    const first = dir.length >= 2 ? dir[0] | (dir[1] << 8) : -1;
    if (first !== 0x01) throw new Error('premier enregistrement inattendu (PROJECTSYSKIND absent)');
    // La page de code (enregistrement 0x03) précède les noms : on la lit d'abord pour décoder correctement.
    const codepageProbe = (() => { try { return parseDirStream(dir, { decode: b => new TextDecoder('latin1').decode(b) }).project.codepage; } catch { return 1252; } })();
    const decoder = makeDecoder(codepageProbe, diagnostics);
    parsed = { ...parseDirStream(dir, decoder), decoder };
  } catch (error) { return fail('VBA_DIR_STREAM_INVALID', `Flux VBA/dir invalide : ${error.message}`); }
  const { project, modules: declared, decoder } = parsed;
  if (!parsed.complete) diagnostics.push(diag('warning', 'VBA_DIR_STREAM_TRUNCATED', 'Le flux VBA/dir se termine sans terminateur : la liste des modules peut être incomplète.'));

  const projectStreamKey = `${root}project`;
  const projectInfo = streams.has(projectStreamKey) ? parseProjectStream(streams.get(projectStreamKey).content, decoder) : null;
  if (!projectInfo) diagnostics.push(diag('info', 'VBA_PROJECT_STREAM_MISSING', 'Flux PROJECT absent : impossible de distinguer feuilles/classeur, classes et formulaires ; les modules de type classe sont traités comme « class ».'));
  if (projectInfo?.locked) diagnostics.push(diag('info', 'VBA_PROJECT_LOCKED', 'Projet VBA verrouillé à la lecture dans Excel (CMG/DPB/GC). Ce verrouillage n’est qu’un indicateur de l’interface : le code source reste lisible dans le fichier et a été extrait.'));

  const modules = [], used = new Set();
  let totalBytes = 0;
  for (const decl of declared) {
    const streamKey = `${root}vba/${(decl.streamName || decl.name).toLowerCase()}`;
    const stream = streams.get(streamKey);
    if (!stream) { diagnostics.push(diag('warning', 'VBA_MODULE_STREAM_MISSING', `Flux du module « ${decl.name} » introuvable : module ignoré.`, { module: decl.name })); continue; }
    if (decl.textOffset > stream.content.length) { diagnostics.push(diag('warning', 'VBA_MODULE_OFFSET_INVALID', `Décalage de texte invalide pour « ${decl.name} » : module ignoré.`, { module: decl.name })); continue; }
    let sourceBytes;
    try { sourceBytes = decompressVba(stream.content.subarray(decl.textOffset), { maxOutputBytes: maxModuleBytes }); }
    catch (error) { diagnostics.push(diag('warning', 'VBA_MODULE_DECOMPRESS_FAILED', `Décompression du module « ${decl.name} » impossible : ${error.message}`, { module: decl.name })); continue; }
    totalBytes += sourceBytes.length;
    if (totalBytes > MAX_TOTAL_SOURCE_BYTES) { diagnostics.push(diag('error', 'VBA_SOURCE_TOO_LARGE', 'Volume total de code VBA trop important : extraction interrompue.')); break; }
    let end = sourceBytes.length; // un chunk brut est complété par des zéros jusqu'à 4096 octets
    while (end > 0 && sourceBytes[end - 1] === 0) end--;
    const source = decoder.decode(sourceBytes.subarray(0, end)).replace(/\r\n?/g, '\n');
    const kind = decl.type === 'procedural' ? 'standard' : (projectInfo?.kinds.get(decl.name.toLowerCase()) ?? 'class');
    if (decl.type === 'procedural' && projectInfo && projectInfo.kinds.get(decl.name.toLowerCase()) && projectInfo.kinds.get(decl.name.toLowerCase()) !== 'standard') {
      diagnostics.push(diag('info', 'VBA_MODULE_KIND_CONFLICT', `Le module « ${decl.name} » est de type procédural dans dir mais déclaré autrement dans PROJECT ; type de dir conservé.`, { module: decl.name }));
    }
    // Les designers UserForms sont des stockages CFB sous VBA/<nom>/ (souvent f/o).
    // Le nom de stockage peut être préfixé par VBA/ : ne pas confondre avec un chemin racine.
    const designerEntries = kind === 'form'
      ? [...streams.values()].filter(item => {
          const normalized = item.path.toLowerCase().replace(/\\/g, '/');
          const segments = normalized.split('/');
          return segments.some((segment, index) => segment === String(decl.name).toLowerCase() && index < segments.length - 1);
        })
      : [];
    const designerPresent = designerEntries.length > 0;
    if (kind === 'form') diagnostics.push(diag('info', designerPresent ? 'VBA_USERFORM_DESIGNER_PRESERVED' : 'VBA_USERFORM_DESIGNER_MISSING', designerPresent
      ? `Formulaire « ${decl.name} » : code-behind extrait et ${designerEntries.length} flux binaires du designer préservés ; leur conversion en contrôles BERKIOS reste à effectuer.`
      : `Formulaire « ${decl.name} » : aucun stockage de designer retrouvé ; code-behind extrait, interface à vérifier.`, { module: decl.name, streams: designerEntries.map(item => item.path) }));
    modules.push({
      name: decl.name, streamName: decl.streamName || decl.name, kind,
      fileName: safeFileStem(decl.name, used) + EXTENSIONS[kind],
      source, hasCode: hasExecutableCode(source), textOffset: decl.textOffset, readOnly: decl.readOnly, private: decl.private, designerPresent,
      designerStreams: designerEntries.map(item => ({ path: item.path, content: item.content })),
    });
  }
  const designers = modules.filter(module => module.kind === 'form').flatMap(module => module.designerStreams.map(stream => ({ formName: module.name, path: stream.path, content: stream.content })));
  return { ok: true, project: { name: project.name, codepage: project.codepage, encoding: decoder.label, locked: Boolean(projectInfo?.locked), references: project.references, constants: project.constants || null }, modules, designers, diagnostics };
}
