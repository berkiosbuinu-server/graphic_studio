/** Registre déclaratif versionné des commandes système BERKIOS.
 * Le registre décrit les commandes activées; il n'accorde pas de permissions à lui seul.
 */
import { SYSTEM_COMMANDS } from './system-commands.mjs';
import { EXTRA_DEFINITIONS } from './system-command-definitions-extra.mjs';
import { PROJECT_BUILD_DEFINITIONS } from './project-build-commands.mjs';
import { KPARTAGE_DEFINITIONS } from './kpartage-commands.mjs';
import { KCONNECT_DEFINITIONS } from './kconnect-commands.mjs';
import { FTPLAB_DEFINITIONS } from './ftplab-commands.mjs';

const DATA_MEDIA_DEFINITIONS = {
  'tableau-creer': ['donnees', 'Crée un tableau de lignes structurées', 'Create a table of structured rows', 'Crea una tabla de filas estructuradas', 'Unda jedwali la safu zilizopangwa', ['rows?'], 'object[]', ['desktop','server','web','android'], 'data.transform'],
  'tableau-ligne': ['donnees', 'Ajoute une ligne au tableau', 'Append a row to a table', 'Añade una fila a una tabla', 'Ongeza safu kwenye jedwali', ['table','row'], 'object[]', ['desktop','server','web','android'], 'data.transform'],
  'tableau-colonne': ['donnees', 'Ajoute une colonne au tableau', 'Add a column to a table', 'Añade una columna a una tabla', 'Ongeza safu wima kwenye jedwali', ['table','name','values?'], 'object[]', ['desktop','server','web','android'], 'data.transform'],
  'tableau-trier-par-colonne': ['donnees', 'Trie le tableau selon une colonne', 'Sort a table by column', 'Ordena una tabla por columna', 'Panga jedwali kwa safu wima', ['table','column','direction?'], 'object[]', ['desktop','server','web','android'], 'data.transform'],
  'tableau-filtrer': ['donnees', 'Filtre les lignes selon une condition', 'Filter rows by condition', 'Filtra filas por condición', 'Chuja safu kwa sharti', ['table','column','operator','expected'], 'object[]', ['desktop','server','web','android'], 'data.transform'],
  'tableau-agreger': ['donnees', 'Regroupe et agrège les lignes', 'Group and aggregate rows', 'Agrupa y agrega filas', 'Kundi na jumlisha safu', ['table','groupBy','aggregates?'], 'object[]', ['desktop','server','web','android'], 'data.transform'],
  'tableau-pivoter': ['donnees', 'Construit un tableau croisé', 'Build a pivot table', 'Crea una tabla dinámica', 'Unda jedwali egemeo', ['table','options'], 'object[]', ['desktop','server','web','android'], 'data.transform'],
  'image-charger': ['medias', 'Charge une image via l’hôte', 'Load an image through the host', 'Carga una imagen mediante el host', 'Pakia picha kupitia mwenyeji', ['source'], 'object', ['desktop','web','android'], 'media.read'],
  'image-redimensionner': ['medias', 'Redimensionne une image', 'Resize an image', 'Redimensiona una imagen', 'Badilisha ukubwa wa picha', ['image','width','height'], 'object', ['desktop','web','android'], 'media.write'],
  'image-compresser': ['medias', 'Compresse une image', 'Compress an image', 'Comprime una imagen', 'Finyaza picha', ['image','quality?'], 'object', ['desktop','web','android'], 'media.write'],
  'photo-prendre': ['medias', 'Prend une photo avec la caméra', 'Capture a photo with the camera', 'Toma una foto con la cámara', 'Piga picha kwa kamera', ['options?'], 'object', ['desktop','android'], 'media.camera'],
  'fichier-choisir': ['medias', 'Ouvre le sélecteur de fichiers', 'Open the file picker', 'Abre el selector de archivos', 'Fungua kichagua faili', ['options?'], 'object', ['desktop','web','android'], 'media.files'],
  'audio-jouer': ['medias', 'Joue un fichier audio', 'Play an audio file', 'Reproduce un archivo de audio', 'Cheza faili la sauti', ['source','options?'], 'object', ['desktop','web','android'], 'media.audio'],
  'audio-enregistrer': ['medias', 'Enregistre le son du microphone', 'Record microphone audio', 'Graba audio del micrófono', 'Rekodi sauti ya maikrofoni', ['options?'], 'object', ['desktop','android'], 'media.microphone'],
  'sql-executer': ['sql', 'Exécute une instruction SQL autorisée', 'Execute an authorized SQL statement', 'Ejecuta una instrucción SQL autorizada', 'Tekeleza amri ya SQL iliyoidhinishwa', ['sql','params?'], 'object', ['desktop','server'], 'sql.execute'],
  'sql-lire': ['sql', 'Lit des lignes depuis une table SQL', 'Read rows from a SQL table', 'Lee filas de una tabla SQL', 'Soma safu kutoka jedwali la SQL', ['table','filters?'], 'object', ['desktop','server'], 'sql.read'],
  'sql-inserer': ['sql', 'Insère une ligne SQL', 'Insert a SQL row', 'Inserta una fila SQL', 'Ingiza safu ya SQL', ['table','data'], 'object', ['desktop','server'], 'sql.write'],
  'sql-mettre-a-jour': ['sql', 'Met à jour des lignes SQL', 'Update SQL rows', 'Actualiza filas SQL', 'Sasisha safu za SQL', ['table','data','where'], 'object', ['desktop','server'], 'sql.write'],
  'sql-supprimer': ['sql', 'Supprime des lignes SQL avec conditions', 'Delete SQL rows with conditions', 'Elimina filas SQL con condiciones', 'Futa safu za SQL kwa masharti', ['table','where'], 'object', ['desktop','server'], 'sql.delete'],
  'sql-transaction': ['sql', 'Exécute une transaction avec rollback', 'Run a transaction with rollback', 'Ejecuta una transacción con rollback', 'Tekeleza muamala wenye rollback', ['actions'], 'object', ['desktop','server'], 'sql.transaction'],
  'sql-requete-parametree': ['sql', 'Exécute une requête SQL paramétrée', 'Execute a parameterized SQL query', 'Ejecuta una consulta SQL parametrizada', 'Tekeleza swali la SQL lenye vigezo', ['sql','params?'], 'object', ['desktop','server'], 'sql.read'],
  'stocker': ['stockage', 'Enregistre une valeur persistante', 'Store a persistent value', 'Guarda un valor persistente', 'Hifadhi thamani ya kudumu', ['key','value'], 'object', ['desktop','server','web','android'], 'storage.write'],
  'charger': ['stockage', 'Charge une valeur enregistrée', 'Load a stored value', 'Carga un valor guardado', 'Pakia thamani iliyohifadhiwa', ['key'], 'object', ['desktop','server','web','android'], 'storage.read'],
  'oublier': ['stockage', 'Supprime une valeur enregistrée', 'Delete a stored value', 'Elimina un valor guardado', 'Futa thamani iliyohifadhiwa', ['key'], 'object', ['desktop','server','web','android'], 'storage.write'],
};

const definitions = {
  ...DATA_MEDIA_DEFINITIONS,
  ...EXTRA_DEFINITIONS,
  ...PROJECT_BUILD_DEFINITIONS,
  ...KPARTAGE_DEFINITIONS,
  ...KCONNECT_DEFINITIONS,
  ...FTPLAB_DEFINITIONS,
  'disque-existe': ['fichiers', 'Vérifie si un chemin existe', 'Check whether a path exists', 'Comprueba si una ruta existe', 'Hakikisha kama njia ipo', ['path'], 'boolean', ['desktop', 'server'], 'workspace.read'],
  'disque-type': ['fichiers', 'Retourne le type d’un chemin', 'Return the type of a path', 'Devuelve el tipo de una ruta', 'Rudisha aina ya njia', ['path'], 'string', ['desktop', 'server'], 'workspace.read'],
  'disque-taille': ['fichiers', 'Retourne la taille en octets', 'Return size in bytes', 'Devuelve el tamaño en bytes', 'Rudisha ukubwa kwa baiti', ['path'], 'integer', ['desktop', 'server'], 'workspace.read'],
  'disque-copier': ['fichiers', 'Copie un fichier sans écraser la destination', 'Copy a file without overwriting the destination', 'Copia un archivo sin sobrescribir el destino', 'Nakili faili bila kubadilisha lengwa', ['source', 'destination'], 'object', ['desktop', 'server'], 'workspace.write'],
  'disque-deplacer': ['fichiers', 'Déplace un fichier dans l’espace autorisé', 'Move a file inside the allowed workspace', 'Mueve un archivo dentro del espacio permitido', 'Hamisha faili ndani ya eneo linaloruhusiwa', ['source', 'destination'], 'object', ['desktop', 'server'], 'workspace.write'],
  'disque-renommer': ['fichiers', 'Renomme un fichier ou dossier', 'Rename a file or folder', 'Renombra un archivo o carpeta', 'Badilisha jina la faili au folda', ['source', 'destination'], 'object', ['desktop', 'server'], 'workspace.write'],
  'disque-supprimer-fichier': ['fichiers', 'Supprime uniquement un fichier', 'Delete a file only', 'Elimina solo un archivo', 'Futa faili pekee', ['path'], 'object', ['desktop', 'server'], 'workspace.delete'],
  'disque-lire-lignes': ['fichiers', 'Lit un fichier texte sous forme de lignes', 'Read a text file as lines', 'Lee un archivo de texto como líneas', 'Soma faili ya maandishi kama mistari', ['path'], 'string[]', ['desktop', 'server'], 'workspace.read'],
  'disque-ecrire-lignes': ['fichiers', 'Crée un fichier à partir de lignes', 'Create a file from lines', 'Crea un archivo a partir de líneas', 'Unda faili kutoka mistari', ['path', 'lines'], 'object', ['desktop', 'server'], 'workspace.write'],
  'disque-ajouter-texte': ['fichiers', 'Ajoute du texte à un fichier', 'Append text to a file', 'Añade texto a un archivo', 'Ongeza maandishi kwenye faili', ['path', 'text'], 'object', ['desktop', 'server'], 'workspace.write'],
  'disque-rechercher': ['fichiers', 'Recherche du texte dans les fichiers du dossier', 'Search text in files in a folder', 'Busca texto en archivos de una carpeta', 'Tafuta maandishi kwenye faili za folda', ['directory', 'text'], 'string[]', ['desktop', 'server'], 'workspace.read'],
  'disque-filtrer-extension': ['fichiers', 'Liste les fichiers par extension', 'List files by extension', 'Lista archivos por extensión', 'Orodhesha faili kwa kiendelezi', ['directory', 'extension'], 'string[]', ['desktop', 'server'], 'workspace.read'],
  'disque-compter-fichiers': ['fichiers', 'Compte les fichiers directs d’un dossier', 'Count direct files in a folder', 'Cuenta los archivos directos de una carpeta', 'Hesabu faili za moja kwa moja kwenye folda', ['directory'], 'integer', ['desktop', 'server'], 'workspace.read'],
  'disque-creer-fichier': ['fichiers', 'Crée un nouveau fichier sans écraser', 'Create a new file without overwriting', 'Crea un archivo nuevo sin sobrescribir', 'Unda faili mpya bila kubadilisha iliyopo', ['path', 'content?'], 'object', ['desktop', 'server'], 'workspace.write'],
  'disque-vider-fichier': ['fichiers', 'Vide le contenu d’un fichier', 'Empty a file', 'Vacía un archivo', 'Futa yaliyomo ndani ya faili', ['path'], 'object', ['desktop', 'server'], 'workspace.write'],
  'systeme-nom': ['systeme', 'Retourne le type du système', 'Return operating system type', 'Devuelve el tipo de sistema operativo', 'Rudisha aina ya mfumo wa uendeshaji', [], 'string', ['desktop', 'server'], 'system.info'],
  'systeme-version': ['systeme', 'Retourne la version du noyau système', 'Return system kernel version', 'Devuelve la versión del núcleo del sistema', 'Rudisha toleo la kernel ya mfumo', [], 'string', ['desktop', 'server'], 'system.info'],
  'systeme-architecture': ['systeme', 'Retourne l’architecture processeur', 'Return processor architecture', 'Devuelve la arquitectura del procesador', 'Rudisha usanifu wa kichakataji', [], 'string', ['desktop', 'server'], 'system.info'],
  'systeme-utilisateur': ['systeme', 'Retourne le nom de l’utilisateur du processus', 'Return process user name', 'Devuelve el nombre del usuario del proceso', 'Rudisha jina la mtumiaji wa mchakato', [], 'string', ['desktop', 'server'], 'system.info'],
  'systeme-langue': ['systeme', 'Retourne une indication de langue système', 'Return a system language hint', 'Devuelve una indicación de idioma del sistema', 'Rudisha dalili ya lugha ya mfumo', [], 'string', ['desktop', 'server'], 'system.info'],
  'systeme-fuseau-horaire': ['systeme', 'Retourne le fuseau horaire local', 'Return local time zone', 'Devuelve la zona horaria local', 'Rudisha eneo la saa la ndani', [], 'string', ['desktop', 'server'], 'system.info'],
  'systeme-repertoire': ['systeme', 'Retourne le workspace système autorisé', 'Return the allowed system workspace', 'Devuelve el espacio de trabajo permitido', 'Rudisha eneo la kazi linaloruhusiwa', [], 'string', ['desktop', 'server'], 'workspace.read'],
  'systeme-temporaire': ['systeme', 'Retourne le dossier temporaire système', 'Return the system temporary directory', 'Devuelve la carpeta temporal del sistema', 'Rudisha folda ya muda ya mfumo', [], 'string', ['desktop', 'server'], 'system.info'],
  'systeme-variable-lire': ['systeme', 'Lit une variable non sensible autorisée', 'Read an allowed non-sensitive environment variable', 'Lee una variable de entorno no sensible permitida', 'Soma kigezo kisicho nyeti kinachoruhusiwa', ['name'], 'string|null', ['desktop', 'server'], 'system.environment.read'],
  'systeme-memoire': ['systeme', 'Retourne la mémoire totale et disponible', 'Return total and free memory', 'Devuelve la memoria total y libre', 'Rudisha kumbukumbu jumla na inayopatikana', [], 'object', ['desktop', 'server'], 'system.info'],
  'systeme-processeurs': ['systeme', 'Retourne le nombre de processeurs logiques', 'Return logical processor count', 'Devuelve el número de procesadores lógicos', 'Rudisha idadi ya vichakataji vya kimantiki', [], 'integer', ['desktop', 'server'], 'system.info'],
  'systeme-uptime': ['systeme', 'Retourne la durée de fonctionnement du système en secondes', 'Return system uptime in seconds', 'Devuelve el tiempo de actividad del sistema en segundos', 'Rudisha muda wa mfumo kufanya kazi kwa sekunde', [], 'number', ['desktop', 'server'], 'system.info'],
  'systeme-date-heure': ['systeme', 'Retourne la date et l’heure au format ISO', 'Return date and time in ISO format', 'Devuelve fecha y hora en formato ISO', 'Rudisha tarehe na saa kwa muundo wa ISO', [], 'string', ['desktop', 'server'], 'system.info'],
  'fichier-hachage': ['securite', 'Calcule le hachage SHA-256 d’un fichier', 'Calculate a file SHA-256 hash', 'Calcula el hash SHA-256 de un archivo', 'Hesabu hash ya SHA-256 ya faili', ['path'], 'string', ['desktop', 'server'], 'workspace.read'],
  'fichier-checksum': ['securite', 'Calcule la somme de contrôle SHA-256', 'Calculate a SHA-256 checksum', 'Calcula la suma de verificación SHA-256', 'Hesabu checksum ya SHA-256', ['path'], 'string', ['desktop', 'server'], 'workspace.read'],
  'chaine-encoder-base64': ['donnees', 'Encode une chaîne en Base64', 'Encode a string as Base64', 'Codifica una cadena en Base64', 'Encode maandishi kwa Base64', ['text'], 'string', ['desktop', 'server'], 'data.transform'],
  'chaine-decoder-base64': ['donnees', 'Décode une chaîne Base64 UTF-8', 'Decode a UTF-8 Base64 string', 'Decodifica una cadena Base64 UTF-8', 'Decode maandishi ya Base64 UTF-8', ['base64'], 'string', ['desktop', 'server'], 'data.transform'],
  'secret-generer': ['securite', 'Génère une chaîne aléatoire cryptographiquement sûre', 'Generate a cryptographically secure random string', 'Genera una cadena aleatoria criptográficamente segura', 'Tengeneza mfuatano salama wa nasibu', ['length?'], 'string', ['desktop', 'server'], 'security.generate'],
  'chemin-normaliser': ['fichiers', 'Normalise la forme d’un chemin', 'Normalize a path representation', 'Normaliza la representación de una ruta', 'Sawazisha muundo wa njia', ['path'], 'string', ['desktop', 'server'], 'path.normalize'],
  'chemin-securise': ['securite', 'Vérifie qu’un chemin reste dans le workspace', 'Check that a path stays inside the workspace', 'Comprueba que una ruta permanezca en el espacio de trabajo', 'Hakikisha njia inabaki ndani ya eneo la kazi', ['path'], 'string|false', ['desktop', 'server'], 'workspace.read'],
};

const INTEGER_PARAMETERS = new Set(['port', 'count', 'min', 'max', 'visible', 'length', 'limit', 'timeoutMs', 'delayMs', 'intervalMs', 'capacity', 'delta', 'ttl', 'window', 'duration', 'maxAge']);
const parameterType = (name) => { const base = name.replace(/\?$/, ''); if (['rows','table','row','values','data','where','filters','aggregates','options','actions','params','image','sources','initialState','action','payload','claims','carte','hierarchy','details','variables','args','jobs','items','item','payload'].includes(base)) return 'json'; if (base === 'lines') return 'string[]'; if (base === 'value' || base === 'expected') return 'json'; if (base === 'sql' || base === 'source' || base === 'key' || base === 'name' || base === 'column' || base === 'groupBy' || base === 'operator' || base === 'direction') return 'string'; return INTEGER_PARAMETERS.has(base) ? 'integer' : 'string'; };
const translations = (id, def) => ({ fr: def[1], en: def[2], es: def[3], sw: def[4] });
export const SYSTEM_COMMAND_REGISTRY = Object.freeze(SYSTEM_COMMANDS.map((id) => {
  const def = definitions[id];
  if (!def) throw new Error(`Commande sans métadonnées dans le registre: ${id}`);
  return Object.freeze({
    id, name: id, version: '1.0.0', domain: def[0], labels: translations(id, def),
    parameters: Object.freeze(def[5].map((name, index) => Object.freeze({ name, position: index, type: parameterType(name), required: !name.endsWith('?') }))),
    returns: def[6], platforms: Object.freeze([...def[7]]), permission: def[8], status: 'implemented',
    execution: 'bridge', deterministic: false,
  });
}));

const byId = new Map(SYSTEM_COMMAND_REGISTRY.map(command => [command.id, command]));
export function resolveSystemCommand(name, language = 'fr') {
  if (typeof name !== 'string') return null;
  const direct = byId.get(name);
  if (direct) return direct;
  const lang = ['fr', 'en', 'es', 'sw'].includes(language) ? language : 'fr';
  return SYSTEM_COMMAND_REGISTRY.find(command => command.labels[lang].toLocaleLowerCase() === name.trim().toLocaleLowerCase()) || null;
}
