/** Fonctions exécutables des commandes tableaux, médias, SQL et stockage BERKIOS.
 * Les accès plateforme (caméra/fichiers/audio) et SQL sont fournis par l'hôte via des adaptateurs explicites.
 */


const fail = (message, code = 'invalid_argument') => Object.assign(new Error(message), { code, status: 400 });
const arr = (v, name = 'tableau') => { if (!Array.isArray(v)) throw fail(`${name} doit être une liste.`); return v; };
const obj = (v, name = 'ligne') => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw fail(`${name} doit être un objet.`); return v; };
const ident = (v) => { if (typeof v !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(v)) throw fail(`Identifiant SQL invalide : ${v}`); return `"${v}"`; };
const stableKey = (v) => JSON.stringify(v);

export function tableauCreer(rows = []) { return arr(rows, 'lignes').map((r) => ({ ...obj(r) })); }
export function tableauLigne(table, row) { return [...tableauCreer(table), { ...obj(row) }]; }
export function tableauColonne(table, name, values = null) {
  const rows = tableauCreer(table); if (typeof name !== 'string' || !name.trim()) throw fail('Nom de colonne requis.');
  if (values !== null && (!Array.isArray(values) || values.length !== rows.length)) throw fail('La liste des valeurs doit correspondre au nombre de lignes.');
  return rows.map((r, i) => ({ ...r, [name]: values === null ? null : values[i] }));
}
export function tableauTrierParColonne(table, column, direction = 'asc') {
  if (!['asc', 'desc'].includes(String(direction).toLowerCase())) throw fail('Le sens doit être asc ou desc.');
  const sign = String(direction).toLowerCase() === 'desc' ? -1 : 1;
  return tableauCreer(table).sort((a, b) => { const x = a[column], y = b[column]; if (x == null) return y == null ? 0 : 1; if (y == null) return -1; if (typeof x === 'number' && typeof y === 'number') return (x-y)*sign; return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' })*sign; });
}
export function tableauFiltrer(table, column, operator, expected) {
  const ops = { egal: (a,b)=>a===b, different: (a,b)=>a!==b, contient: (a,b)=>String(a ?? '').toLocaleLowerCase().includes(String(b ?? '').toLocaleLowerCase()), superieur: (a,b)=>a>b, inferieur: (a,b)=>a<b, superieur_ou_egal: (a,b)=>a>=b, inferieur_ou_egal: (a,b)=>a<=b };
  if (!ops[operator]) throw fail(`Opérateur de filtre inconnu : ${operator}`);
  return tableauCreer(table).filter(row => ops[operator](row[column], expected));
}
export function tableauAgreger(table, groupBy, aggregates = {}) {
  const rows = tableauCreer(table), groups = new Map();
  for (const row of rows) { const key = stableKey(row[groupBy]); if (!groups.has(key)) groups.set(key, { [groupBy]: row[groupBy], __rows: [] }); groups.get(key).__rows.push(row); }
  return [...groups.values()].map(g => { const out = { [groupBy]: g[groupBy] }; for (const [name, spec] of Object.entries(aggregates)) { const { column, operation = 'count' } = spec; const vals = g.__rows.map(r=>r[column]).filter(v=>v != null); if (operation==='count') out[name]=column ? vals.length : g.__rows.length; else if (['sum','avg','min','max'].includes(operation)) { if (vals.some(v=>typeof v!=='number' || !Number.isFinite(v))) throw fail(`La colonne ${column} doit contenir des nombres pour ${operation}.`); out[name] = operation==='sum' ? vals.reduce((a,b)=>a+b,0) : operation==='avg' ? (vals.length ? vals.reduce((a,b)=>a+b,0)/vals.length : null) : operation==='min' ? (vals.length ? Math.min(...vals) : null) : (vals.length ? Math.max(...vals) : null); } else throw fail(`Agrégation inconnue : ${operation}`); } return out; });
}
export function tableauPivoter(table, { index, column, value, operation = 'sum' }) {
  const rows = tableauCreer(table), grouped = new Map();
  for (const r of rows) { const key=stableKey(r[index]); if (!grouped.has(key)) grouped.set(key,{ [index]:r[index], __cells:new Map() }); const g=grouped.get(key), k=String(r[column]); if (!g.__cells.has(k)) g.__cells.set(k,[]); g.__cells.get(k).push(r[value]); }
  return [...grouped.values()].map(g=>{ const out={ [index]:g[index] }; for (const [k,vs] of g.__cells) { const nums=vs.filter(v=>typeof v==='number'); if(operation==='count') out[k]=vs.length; else if(operation==='sum') { if(nums.length!==vs.length) throw fail('Le pivot sum exige des nombres.'); out[k]=nums.reduce((a,b)=>a+b,0); } else if(operation==='avg') out[k]=nums.length ? nums.reduce((a,b)=>a+b,0)/nums.length : null; else throw fail(`Agrégation de pivot inconnue : ${operation}`); } return out; });
}

/** storage: Map ou adaptateur async {get,set,delete}. */
export async function stockageCommande(command, key, value, storage) {
  if (!storage) throw fail('Aucun stockage persistant n’est configuré pour cet hôte.', 'storage_unavailable');
  if (typeof key !== 'string' || !key.trim()) throw fail('La clé de stockage est obligatoire.');
  if (command === 'stocker') { if (storage instanceof Map) storage.set(key, value); else await storage.set(key, value); return { stored: true, key }; }
  if (command === 'charger') return { key, value: storage instanceof Map ? storage.get(key) ?? null : await storage.get(key) ?? null };
  if (command === 'oublier') { const existed = storage instanceof Map ? storage.has(key) : (await storage.get(key)) !== undefined; if (storage instanceof Map) storage.delete(key); else await storage.delete(key); return { deleted: true, existed, key }; }
  throw fail(`Commande stockage inconnue : ${command}`);
}

/** db adapter contract: prepare(sql).run(...params), .get(...params), .all(...params), .exec(sql).
 * SQL libre uniquement pour sql-executer (permission sql.execute requise côté hôte). Les CRUD valident les identifiants et paramètrent les valeurs.
 */
export async function sqlCommande(command, args, db) {
  if (!db) throw fail('Aucun adaptateur SQL n’est configuré.', 'sql_unavailable');
  const [table, data, where, params] = args;
  const run = async (sql, values=[]) => { const s=db.prepare(sql); return await s.run(...values); };
  const all = async (sql, values=[]) => { const s=db.prepare(sql); return await s.all(...values); };
  if (command==='sql-requete-parametree') { const [sql, values=[]] = args; if (typeof sql!=='string' || !Array.isArray(values)) throw fail('SQL et liste de paramètres requis.'); return { rows: await all(sql, values) }; }
  if (command==='sql-lire') { const [tbl, filters={}] = args; obj(filters,'filtres'); const names=Object.keys(filters); const clause=names.length ? ` WHERE ${names.map(k=>`${ident(k)} = ?`).join(' AND ')}` : ''; return { rows: await all(`SELECT * FROM ${ident(tbl)}${clause}`, names.map(k=>filters[k])) }; }
  if (command==='sql-inserer') { const row=obj(data,'données'); const keys=Object.keys(row); if (!keys.length) throw fail('Au moins une colonne est requise.'); const result=await run(`INSERT INTO ${ident(table)} (${keys.map(ident).join(', ')}) VALUES (${keys.map(()=>'?').join(', ')})`, keys.map(k=>row[k])); return { changes: result.changes ?? result.changesCount ?? 1, lastInsertRowid: result.lastInsertRowid }; }
  if (command==='sql-mettre-a-jour') { const row=obj(data,'données'), filters=obj(where,'conditions'); const keys=Object.keys(row), conditions=Object.keys(filters); if (!keys.length || !conditions.length) throw fail('Données et conditions non vides requises.'); const result=await run(`UPDATE ${ident(table)} SET ${keys.map(k=>`${ident(k)} = ?`).join(', ')} WHERE ${conditions.map(k=>`${ident(k)} = ?`).join(' AND ')}`, [...keys.map(k=>row[k]), ...conditions.map(k=>filters[k])]); return { changes: result.changes ?? result.changesCount ?? 0 }; }
  if (command==='sql-supprimer') { const [tbl, filters] = args; const f=obj(filters,'conditions'), keys=Object.keys(f); if (!keys.length) throw fail('Suppression sans condition interdite.'); const result=await run(`DELETE FROM ${ident(tbl)} WHERE ${keys.map(k=>`${ident(k)} = ?`).join(' AND ')}`, keys.map(k=>f[k])); return { changes: result.changes ?? result.changesCount ?? 0 }; }
  if (command==='sql-executer') { const [sql, values=[]] = args; if (typeof sql!=='string' || !Array.isArray(values)) throw fail('SQL et paramètres requis.'); return { result: await run(sql, values) }; }
  if (command==='sql-transaction') { const [actions=[]] = args; if (!Array.isArray(actions)) throw fail('La transaction attend une liste d’actions.'); if (typeof db.transaction==='function') { const tx=db.transaction(()=>actions.map(a=>{ if(!a || typeof a.sql!=='string' || !Array.isArray(a.params??[])) throw fail('Action de transaction invalide.'); return db.prepare(a.sql).run(...(a.params??[])); })); return { results: await tx() }; } if (typeof db.exec==='function') { await db.exec('BEGIN'); try { const results=[]; for(const a of actions) results.push(await run(a.sql,a.params??[])); await db.exec('COMMIT'); return { results }; } catch(e) { await db.exec('ROLLBACK'); throw e; } } throw fail('Adaptateur SQL sans prise en charge des transactions.'); }
  throw fail(`Commande SQL inconnue : ${command}`);
}

/** Délègue les fonctions dépendantes de l’appareil à un adaptateur explicitement autorisé. */
export async function mediaCommande(command, args, media = {}) {
  const methods = { 'image-charger':'loadImage', 'image-redimensionner':'resizeImage', 'image-compresser':'compressImage', 'photo-prendre':'takePhoto', 'fichier-choisir':'chooseFile', 'audio-jouer':'playAudio', 'audio-enregistrer':'recordAudio' };
  const method=methods[command]; if(!method) throw fail(`Commande média inconnue : ${command}`);
  if(typeof media[method] !== 'function') throw fail(`Fonction ${method} indisponible sur cette plateforme.`, 'media_unavailable');
  return await media[method](...args);
}

export const DATA_MEDIA_SQL_COMMANDS = Object.freeze([
 'tableau-creer','tableau-ligne','tableau-colonne','tableau-trier-par-colonne','tableau-filtrer','tableau-agreger','tableau-pivoter',
 'image-charger','image-redimensionner','image-compresser','photo-prendre','fichier-choisir','audio-jouer','audio-enregistrer',
 'sql-executer','sql-lire','sql-inserer','sql-mettre-a-jour','sql-supprimer','sql-transaction','sql-requete-parametree','stocker','charger','oublier'
]);
