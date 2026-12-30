import { tokenize } from "./lexer.mjs";

const WORDS = {
 create:["creer","créer","create"], database:["base","basededonnees","base_de_donnees","database"],
 table:["table"], as:["comme","as"], in:["dans","in"], into:["vers","into"], drop:["supprimer","drop"],
 alter:["modifier","alter"], add:["ajouter","add"], column:["colonne","column"], type:["type"],
 index:["index","indice"], on:["sur","on"],
 integer:["entier","integer","int"], bigint:["grandentier","bigint"], text:["texte","text"], varchar:["chaine","chaîne","varchar"],
 boolean:["booleen","booléen","logique","boolean","bool"], date:["date"], timestamp:["horodatage","timestamp"], decimal:["decimal","décimal","nombredecimal","numeric"], serial:["autoentier","serial"],
 primary:["primaire","primary"], key:["cle","clé","key"], not:["non","not"], null:["nul","null"], unique:["unique"], default:["defaut","défaut","default"],
 references:["reference","référence","references","références"], foreign:["etrangere","étrangère","foreign"], cascade:["cascade"], restrict:["restreindre","restrict"],
 insert:["inserer","insérer","insert"], values:["valeurs","values"], select:["lire","afficher","select"], update:["modifier","update"], delete:["supprimer","suppression","delete"], from:["de","depuis","from"],
 where:["si","where"], and:["et","and"], or:["ou","or"], set:["definir","définir","set"], limit:["limite","limit"], offset:["decalage","décalage","offset"],
 begin:["debut","début","begin"], transaction:["transaction"], commit:["valider","commit"], rollback:["annuler","rollback"],
 role:["role","rôle"], grant:["accorder","grant"], revoke:["retirer","revoke"], to:["a","à","to"], for:["pour","for"],
};
const norm=s=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[\s_-]/g,"");
const lookup=new Map(Object.entries(WORDS).flatMap(([k,vs])=>vs.map(v=>[norm(v),k])));
const is=(t,k)=>t?.type==="word"&&(lookup.get(norm(t.value))===k || (norm(t.value)==="modifier" && (k==="alter"||k==="update")) || (norm(t.value)==="supprimer" && (k==="drop"||k==="delete")));
const quote=s=>`"${s.replace(/"/g,'""')}"`;
function ident(t,label="Identifiant") {
 if(!t||!["word","string"].includes(t.type)) throw new SyntaxError(`${label} attendu.`);
 if(!/^[\p{L}_][\p{L}\p{N}_$]{0,62}$/u.test(t.value)) throw new SyntaxError(`${label} PostgreSQL invalide (maximum 63 caractères).`);
 return t.value;
}
function parseType(ts,state) {
 const t=ts[state.i++]; if(!t||t.type!=="word") throw new SyntaxError("Un type de donnée est attendu.");
 const k=lookup.get(norm(t.value)); let type;
 if(k==="integer")type="INTEGER";else if(k==="bigint")type="BIGINT";else if(k==="text")type="TEXT";else if(k==="boolean")type="BOOLEAN";else if(k==="date")type="DATE";else if(k==="timestamp")type="TIMESTAMP";else if(k==="serial")type="SERIAL";else if(k==="decimal")type="NUMERIC";
 else if(k==="varchar"){let n=255;if(ts[state.i]?.type==="("){state.i++;const v=ts[state.i++];if(v?.type!=="number"||!Number.isInteger(Number(v.value)))throw new SyntaxError("Longueur VARCHAR entière attendue.");n=Number(v.value);if(ts[state.i++]?.type!==")")throw new SyntaxError("Parenthèse fermante attendue.");if(n<1||n>10485760)throw new SyntaxError("Longueur VARCHAR invalide.");}type=`VARCHAR(${n})`;}
 else throw new SyntaxError(`Type non pris en charge: ${t.value}`);
 return type;
}
function value(ts,state) {
 const t=ts[state.i++];
 if(!t||!["string","number","word"].includes(t.type)) throw new SyntaxError("Valeur attendue.");
 if(t.type==="string") return {sql:`'${t.value.replace(/'/g,"''")}'`,value:t.value};
 if(t.type==="number") return {sql:t.value,value:Number(t.value)};
 const v=norm(t.value);
 const literals={vrai:"TRUE",faux:"FALSE",nul:"NULL"};
 if(Object.hasOwn(literals,v)) return {sql:literals[v],value:v==="nul"?null:v==="vrai"};
 if(["true","false","null"].includes(v)) return {sql:v.toUpperCase(),value:v==="null"?null:v==="true"};
 throw new SyntaxError(`Valeur non reconnue : ${t.value}. Utilisez une chaîne, un nombre, VRAI, FAUX ou NUL.`);
}
function parseConstraints(ts,state) {
 const constraints=[]; let reference=null, more=true;
 while(more){
  if(is(ts[state.i],"primary")){state.i++;if(!is(ts[state.i],"key"))throw new SyntaxError("CLE attendu après PRIMAIRE.");state.i++;constraints.push("PRIMARY KEY");}
  else if(is(ts[state.i],"not")){state.i++;if(!is(ts[state.i],"null"))throw new SyntaxError("NUL attendu après NON.");state.i++;constraints.push("NOT NULL");}
  else if(is(ts[state.i],"unique")){state.i++;constraints.push("UNIQUE");}
  else if(is(ts[state.i],"default")){state.i++;constraints.push(`DEFAULT ${value(ts,state).sql}`);}
  else if(is(ts[state.i],"references")){state.i++;const table=ident(ts[state.i++],"Table référencée");let column="id";if(ts[state.i]?.type==="("){state.i++;column=ident(ts[state.i++],"Colonne référencée");if(ts[state.i++]?.type!==")")throw new SyntaxError("Parenthèse fermante attendue.");}reference={table,column,onDelete:null};if(is(ts[state.i],"on")){state.i++;if(!is(ts[state.i],"delete"))throw new SyntaxError("SUPPRESSION attendue après SUR.");state.i++;if(is(ts[state.i],"cascade")){state.i++;reference.onDelete="CASCADE";}else if(is(ts[state.i],"restrict")){state.i++;reference.onDelete="RESTRICT";}}}
  else more=false;
 }
 return {constraints,reference};
}
function finish(ts,state){if(ts[state.i]?.type===";")state.i++;else if(state.i<ts.length)throw new SyntaxError(`Élément inattendu: ${ts[state.i].value}`);}
function parseConditions(ts,state) {
 const conditions=[];
 while(state.i<ts.length){
  const column=ident(ts[state.i++],"Colonne de condition");
  const op=ts[state.i++];
  if(!op||!["=","operator"].includes(op.type))throw new SyntaxError("Opérateur de comparaison attendu.");
  const operator=op.value;
  if(!["=","!=","<>",">",">=","<","<="].includes(operator))throw new SyntaxError("Opérateur de comparaison non autorisé.");
  const val=value(ts,state);
  conditions.push({column,operator,value:val.value,sql:`${quote(column)} ${operator} ${val.sql}`});
  if(is(ts[state.i],"and")){state.i++;continue;}
  if(is(ts[state.i],"or")||norm(ts[state.i]?.value||"")==="ou"){state.i++;conditions.push({logical:"OR"});continue;}
  break;
 }
 if(!conditions.length)throw new SyntaxError("Condition SI attendue.");
 return conditions;
}
function parseColumnList(ts,state) {
 const cols=[ident(ts[state.i++],"Nom de colonne")];
 while(ts[state.i]?.type===","){state.i++;cols.push(ident(ts[state.i++],"Nom de colonne"));}
 return cols;
}
function parseValues(ts,state) {
 if(ts[state.i++]?.type!=="(")throw new SyntaxError("Parenthèse ouvrante attendue avant les valeurs.");
 const vals=[value(ts,state)];
 while(ts[state.i]?.type===","){state.i++;vals.push(value(ts,state));}
 if(ts[state.i++]?.type!==")")throw new SyntaxError("Parenthèse fermante attendue après les valeurs.");
 return vals;
}
export function parse(source) {
 const ts=tokenize(source), state={i:0}, commands=[];
 const take=()=>ts[state.i++];
 const need=(type,msg)=>{if(ts[state.i]?.type!==type)throw new SyntaxError(msg);return take();};
 while(state.i<ts.length){
  if(ts[state.i].type===";"){state.i++;continue;}
  if(is(ts[state.i],"begin")||is(ts[state.i],"commit")||is(ts[state.i],"rollback")){
   const action=is(ts[state.i],"begin")?"begin":is(ts[state.i],"commit")?"commit":"rollback";state.i++;
   if(is(ts[state.i],"transaction"))state.i++;finish(ts,state);
   commands.push({action,object:"transaction"});continue;
  }
  if(is(ts[state.i],"insert")){
   state.i++;if(!(is(ts[state.i],"into")||is(ts[state.i],"in")))throw new SyntaxError("DANS attendu après INSERER.");state.i++;
   const name=ident(take(),"Nom de table");let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}
   let columns=null;if(ts[state.i]?.type==="("){state.i++;columns=parseColumnList(ts,state);need(")","Parenthèse fermante attendue après les colonnes.");}
   if(!is(ts[state.i],"values"))throw new SyntaxError("VALEURS attendu.");state.i++;
   const rows=[parseValues(ts,state)];while(ts[state.i]?.type===","){state.i++;rows.push(parseValues(ts,state));}
   if(columns&&rows.some(r=>r.length!==columns.length))throw new SyntaxError("Le nombre de valeurs doit correspondre au nombre de colonnes.");
   finish(ts,state);commands.push({action:"insert",object:"table",name,database,columns,rows});continue;
  }
  if(is(ts[state.i],"select")){
   state.i++;let columns=[];
   if(ts[state.i]?.type==="*"){state.i++;columns=["*"];}else columns=parseColumnList(ts,state);
   if(!is(ts[state.i],"from"))throw new SyntaxError("DE attendu après les colonnes.");state.i++;
   const name=ident(take(),"Nom de table");let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}
   let conditions=null;if(is(ts[state.i],"where")){state.i++;conditions=parseConditions(ts,state);}
   let limit=null,offset=null;
   if(is(ts[state.i],"limit")){state.i++;const n=take();if(n?.type!=="number"||!Number.isInteger(Number(n.value)))throw new SyntaxError("LIMITE doit être un nombre entier.");limit=Number(n.value);}
   if(is(ts[state.i],"offset")){state.i++;const n=take();if(n?.type!=="number"||!Number.isInteger(Number(n.value)))throw new SyntaxError("DECALAGE doit être un nombre entier.");offset=Number(n.value);}
   finish(ts,state);commands.push({action:"select",object:"table",name,database,columns,conditions,limit,offset});continue;
  }
  if(is(ts[state.i],"update")&&!is(ts[state.i+1],"table")){
   state.i++;const name=ident(take(),"Nom de table");let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}
   if(!is(ts[state.i],"set"))throw new SyntaxError("DEFINIR attendu après le nom de la table.");state.i++;
   const assignments=[];
   do{const column=ident(take(),"Colonne à modifier");need("=","Signe = attendu.");const val=value(ts,state);assignments.push({column,value:val.value,sql:`${quote(column)} = ${val.sql}`});if(ts[state.i]?.type!==",")break;state.i++;}while(true);
   let conditions=null;if(is(ts[state.i],"where")){state.i++;conditions=parseConditions(ts,state);}
   if(!conditions)throw new SyntaxError("MODIFIER exige une condition SI pour éviter de modifier toute la table.");
   finish(ts,state);commands.push({action:"update",object:"table",name,database,assignments,conditions});continue;
  }
  if(is(ts[state.i],"delete")&&is(ts[state.i+1],"from")){
   state.i++;if(!is(ts[state.i],"from"))throw new SyntaxError("DE attendu après SUPPRIMER.");state.i++;
   const name=ident(take(),"Nom de table");let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}
   let conditions=null;if(is(ts[state.i],"where")){state.i++;conditions=parseConditions(ts,state);}
   if(!conditions)throw new SyntaxError("SUPPRIMER exige une condition SI pour éviter de supprimer toute la table.");
   finish(ts,state);commands.push({action:"delete",object:"table",name,database,conditions});continue;
  }
  if(is(ts[state.i],"grant")||is(ts[state.i],"revoke")){
   const action=is(ts[state.i],"grant")?"grant":"revoke";state.i++;
   const privileges=[];do{const p=take();if(p?.type!=="word")throw new SyntaxError("Privilège attendu.");const privilegeNames={lire:"SELECT",inserer:"INSERT",modifier:"UPDATE",supprimer:"DELETE",tout:"ALL"};const key=norm(p.value);const v=privilegeNames[key]||key.toUpperCase();if(!["SELECT","INSERT","UPDATE","DELETE","ALL"].includes(v))throw new SyntaxError(`Privilège non pris en charge : ${p.value}. Utilisez LIRE, INSERER, MODIFIER, SUPPRIMER ou TOUT.`);privileges.push(v);if(ts[state.i]?.type!==",")break;state.i++;}while(true);
   if(!is(ts[state.i],"on"))throw new SyntaxError("SUR attendu.");state.i++;if(!is(ts[state.i],"table"))throw new SyntaxError("TABLE attendu.");state.i++;
   const table=ident(take(),"Nom de table");let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}
   if(!(is(ts[state.i],"to")||is(ts[state.i],"for")||(action==="revoke"&&is(ts[state.i],"from"))))throw new SyntaxError("A ou POUR attendu.");state.i++;
   const role=ident(take(),"Nom du rôle");finish(ts,state);commands.push({action,object:"permission",privileges,table,database,role});continue;
  }
  if(is(ts[state.i],"drop")&&is(ts[state.i+1],"from")){
   state.i+=2;const name=ident(take(),"Nom de table");let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}
   if(!is(ts[state.i],"where"))throw new SyntaxError("SUPPRIMER DE exige une condition SI.");
   state.i++;const conditions=parseConditions(ts,state);finish(ts,state);commands.push({action:"delete",object:"table",name,database,conditions});continue;
  }
  let action=is(ts[state.i],"create")?"create":is(ts[state.i],"drop")?"drop":is(ts[state.i],"alter")?"alter":null;
  if(!action)throw new SyntaxError(`Commande inconnue: ${ts[state.i]?.value??"fin de fichier"}`);state.i++;
  if(action==="alter"&&!is(ts[state.i],"table")){
   const name=ident(take(),"Nom de table");let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}
   if(!is(ts[state.i],"set"))throw new SyntaxError("DEFINIR attendu après le nom de la table.");state.i++;
   const assignments=[];
   do{const column=ident(take(),"Colonne à modifier");need("=","Signe = attendu.");const val=value(ts,state);assignments.push({column,value:val.value,sql:`${quote(column)} = ${val.sql}`});if(ts[state.i]?.type!==",")break;state.i++;}while(true);
   let conditions=null;if(is(ts[state.i],"where")){state.i++;conditions=parseConditions(ts,state);}
   if(!conditions)throw new SyntaxError("MODIFIER exige une condition SI.");
   finish(ts,state);commands.push({action:"update",object:"table",name,database,assignments,conditions});continue;
  }
  if(action==="alter"){
   if(!is(ts[state.i],"table"))throw new SyntaxError("TABLE attendu après MODIFIER.");state.i++;
   const name=ident(take(),"Nom de table");let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}
   if(is(ts[state.i],"add")){state.i++;if(is(ts[state.i],"column"))state.i++;const column=ident(take(),"Nom de colonne");const type=parseType(ts,state);const parsed=parseConstraints(ts,state);finish(ts,state);commands.push({action:"add_column",object:"table",name,database,column,type,constraints:parsed.constraints,reference:parsed.reference});continue;}
   if(is(ts[state.i],"alter")){state.i++;const column=ident(take(),"Nom de colonne");if(!is(ts[state.i],"type"))throw new SyntaxError("TYPE attendu après le nom de colonne.");state.i++;const type=parseType(ts,state);finish(ts,state);commands.push({action:"alter_column_type",object:"table",name,database,column,type});continue;}
   if(is(ts[state.i],"drop")){state.i++;if(is(ts[state.i],"column"))state.i++;const column=ident(take(),"Nom de colonne");finish(ts,state);commands.push({action:"drop_column",object:"table",name,database,column});continue;}
   throw new SyntaxError("Action attendue : AJOUTER, MODIFIER TYPE ou SUPPRIMER COLONNE.");
  }
  if(is(ts[state.i],"database")){state.i++;const name=ident(take(),"Nom de base");finish(ts,state);commands.push({action,object:"database",name});continue;}
  if(is(ts[state.i],"role")){state.i++;const name=ident(take(),"Nom de rôle");finish(ts,state);commands.push({action,object:"role",name});continue;}
  if(is(ts[state.i],"table")&&action==="drop"){state.i++;const name=ident(take(),"Nom de table");let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}finish(ts,state);commands.push({action:"drop_table",object:"table",name,database});continue;}
  if(is(ts[state.i],"index")&&action==="create"){state.i++;const name=ident(take(),"Nom d'index");if(!is(ts[state.i],"on"))throw new SyntaxError("SUR attendu après le nom de l'index.");state.i++;const table=ident(take(),"Nom de table");let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}need("(","Parenthèse ouvrante attendue.");const columns=parseColumnList(ts,state);need(")","Parenthèse fermante attendue.");finish(ts,state);commands.push({action:"create_index",object:"index",name,table,database,columns});continue;}
  let name;
  if(is(ts[state.i],"table")){state.i++;name=ident(take(),"Nom de table");}
  else{name=ident(take(),"Nom d'objet");if(action==="create"&&is(ts[state.i],"as"))state.i++;if(is(ts[state.i],"database")){state.i++;finish(ts,state);commands.push({action,object:"database",name});continue;}if(!is(ts[state.i],"table"))throw new SyntaxError("Mot-clé TABLE ou BASE attendu.");state.i++;}
  let database=null;if(is(ts[state.i],"in")){state.i++;database=ident(take(),"Nom de base");}
  need("(","Parenthèse ouvrante attendue après le nom de table.");const columns=[],foreignKeys=[];
  while(state.i<ts.length&&ts[state.i].type!==")"){
   if(is(ts[state.i],"foreign") || (is(ts[state.i],"key") && is(ts[state.i+1],"foreign"))){if(is(ts[state.i],"key")){state.i++;state.i++;}else{state.i++;if(!is(ts[state.i],"key"))throw new SyntaxError("CLE attendu après ETRANGERE.");state.i++;}need("(","Parenthèse attendue après CLE ETRANGERE.");const local=parseColumnList(ts,state);need(")","Parenthèse fermante attendue.");if(!is(ts[state.i],"references"))throw new SyntaxError("REFERENCE attendu.");state.i++;const table=ident(take(),"Table référencée");need("(","Parenthèse attendue après la table référencée.");const remote=parseColumnList(ts,state);need(")","Parenthèse fermante attendue.");if(local.length!==remote.length)throw new SyntaxError("Les colonnes locales et référencées doivent être en nombre égal.");let onDelete=null;if(is(ts[state.i],"on")){state.i++;if(!is(ts[state.i],"delete"))throw new SyntaxError("SUPPRESSION attendue après SUR.");state.i++;if(is(ts[state.i],"cascade")){state.i++;onDelete="CASCADE";}else if(is(ts[state.i],"restrict")){state.i++;onDelete="RESTRICT";}}foreignKeys.push({local,table,remote,onDelete});}
   else {const column=ident(take(),"Nom de colonne");const type=parseType(ts,state);const parsed=parseConstraints(ts,state);columns.push({name:column,type,constraints:parsed.constraints,reference:parsed.reference});}
   if(ts[state.i]?.type===","){state.i++;continue;}if(ts[state.i]?.type!==")")throw new SyntaxError("Virgule ou parenthèse fermante attendue.");
  }
  if(!columns.length)throw new SyntaxError("Une table doit contenir au moins une colonne.");need(")","Parenthèse fermante attendue.");finish(ts,state);commands.push({action,object:"table",name,database,columns,foreignKeys});
 }
 if(!commands.length)throw new SyntaxError("Aucune commande BERKIOS SQL fournie.");return commands;
}
function whereSql(conditions) {
 if(!conditions?.length)return "";
 let sql="", pending="AND";for(const c of conditions){if(c.logical){pending=c.logical;continue;}sql+=(sql?` ${pending} `:"")+c.sql;pending="AND";}return ` WHERE ${sql}`;
}
export function compile(source){return parse(source).map(c=>{
 if(c.object==="database")return {...c,sql:`${c.action==="create"?"CREATE":"DROP"} DATABASE ${quote(c.name)}`};
 if(c.action==="create"&&c.object==="table"){const defs=c.columns.map(x=>`${quote(x.name)} ${x.type}${x.constraints.length?" "+x.constraints.join(" "):""}${x.reference?` REFERENCES ${quote(x.reference.table)} (${quote(x.reference.column)})${x.reference.onDelete?` ON DELETE ${x.reference.onDelete}`:""}`:""}`);for(const fk of c.foreignKeys||[])defs.push(`FOREIGN KEY (${fk.local.map(quote).join(", ")}) REFERENCES ${quote(fk.table)} (${fk.remote.map(quote).join(", ")})${fk.onDelete?` ON DELETE ${fk.onDelete}`:""}`);return {...c,sql:`CREATE TABLE ${quote(c.name)} (${defs.join(", ")})`};}
 if(c.action==="drop_table")return {...c,sql:`DROP TABLE ${quote(c.name)}`};
 if(c.action==="add_column")return {...c,sql:`ALTER TABLE ${quote(c.name)} ADD COLUMN ${quote(c.column)} ${c.type}${c.constraints.length?" "+c.constraints.join(" "):""}${c.reference?` REFERENCES ${quote(c.reference.table)} (${quote(c.reference.column)})`:""}`};
 if(c.action==="alter_column_type")return {...c,sql:`ALTER TABLE ${quote(c.name)} ALTER COLUMN ${quote(c.column)} TYPE ${c.type}`};
 if(c.action==="drop_column")return {...c,sql:`ALTER TABLE ${quote(c.name)} DROP COLUMN ${quote(c.column)}`};
 if(c.action==="create_index")return {...c,sql:`CREATE INDEX ${quote(c.name)} ON ${quote(c.table)} (${c.columns.map(quote).join(", ")})`};
 if(c.action==="insert"){const cols=c.columns?.length?` (${c.columns.map(quote).join(", ")})`:"";const rows=c.rows.map(r=>`(${r.map(v=>v.sql).join(", ")})`).join(", ");return {...c,sql:`INSERT INTO ${quote(c.name)}${cols} VALUES ${rows}`};}
 if(c.action==="select")return {...c,sql:`SELECT ${c.columns.map(x=>x==="*"?"*":quote(x)).join(", ")} FROM ${quote(c.name)}${whereSql(c.conditions)}${c.limit!==null?` LIMIT ${c.limit}`:""}${c.offset!==null?` OFFSET ${c.offset}`:""}`};
 if(c.action==="update")return {...c,sql:`UPDATE ${quote(c.name)} SET ${c.assignments.map(x=>x.sql).join(", ")}${whereSql(c.conditions)}`};
 if(c.action==="delete")return {...c,sql:`DELETE FROM ${quote(c.name)}${whereSql(c.conditions)}`};
 if(c.object==="transaction")return {...c,sql:({begin:"BEGIN",commit:"COMMIT",rollback:"ROLLBACK"})[c.action]};
 if(c.object==="role")return {...c,sql:`${c.action==="create"?"CREATE":"DROP"} ROLE ${quote(c.name)}`};
 if(c.object==="permission")return {...c,sql:`${c.action==="grant"?"GRANT":"REVOKE"} ${c.privileges.join(", ")} ON TABLE ${quote(c.table)} ${c.action==="grant"?"TO":"FROM"} ${quote(c.role)}`};
 throw new SyntaxError("Commande non prise en charge.");
});}
