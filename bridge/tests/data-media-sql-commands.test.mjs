import test from 'node:test';
import assert from 'node:assert/strict';
import { tableauCreer, tableauLigne, tableauColonne, tableauTrierParColonne, tableauFiltrer, tableauAgreger, tableauPivoter, stockageCommande, sqlCommande, mediaCommande, DATA_MEDIA_SQL_COMMANDS } from '../data-media-sql-commands.mjs';

test('tableau: create, row, column, sort, filter', () => {
 const rows=tableauCreer([{name:'B',n:2},{name:'A',n:1}]);
 assert.equal(tableauLigne(rows,{name:'C',n:3}).length,3);
 assert.deepEqual(tableauColonne(rows,'ok',[true,false]).map(x=>x.ok),[true,false]);
 assert.deepEqual(tableauTrierParColonne(rows,'n').map(x=>x.n),[1,2]);
 assert.deepEqual(tableauFiltrer(rows,'n','superieur',1).map(x=>x.name),['B']);
});
test('tableau: aggregate and pivot', () => {
 const rows=[{team:'A',month:'jan',sales:2},{team:'A',month:'jan',sales:3},{team:'A',month:'feb',sales:4},{team:'B',month:'jan',sales:7}];
 assert.deepEqual(tableauAgreger(rows,'team',{total:{column:'sales',operation:'sum'},count:{operation:'count'}}),[{team:'A',total:9,count:3},{team:'B',total:7,count:1}]);
 assert.deepEqual(tableauPivoter(rows,{index:'team',column:'month',value:'sales',operation:'sum'}),[{team:'A',jan:5,feb:4},{team:'B',jan:7}]);
});
test('storage supports Map and refuses absent adapter', async () => {
 const map=new Map(); await stockageCommande('stocker','draft','Note',map);
 assert.deepEqual(await stockageCommande('charger','draft',undefined,map),{key:'draft',value:'Note'});
 assert.equal((await stockageCommande('oublier','draft',undefined,map)).existed,true);
 await assert.rejects(()=>stockageCommande('charger','x',undefined,null),/Aucun stockage/);
});
test('SQL CRUD uses placeholders and rejects unsafe identifiers / unguarded deletes', async () => {
 const calls=[]; const db={prepare(sql){calls.push(sql); return {run:async(...p)=>({changes:1,lastInsertRowid:9,params:p}),all:async(...p)=>[{sql,params:p}]};}};
 await sqlCommande('sql-inserer',['users',{name:"O'Reilly"}],db);
 assert.match(calls[0],/VALUES \(\?\)/); assert.doesNotMatch(calls[0],/O'Reilly/);
 const got=await sqlCommande('sql-lire',['users',{id:2}],db); assert.deepEqual(got.rows[0].params,[2]);
 await assert.rejects(()=>sqlCommande('sql-supprimer',['users',{}],db),/sans condition/);
 await assert.rejects(()=>sqlCommande('sql-lire',['users; DROP TABLE users',{ }],db),/Identifiant SQL invalide/);
});
test('SQL transaction rolls back on failure', async () => {
 const log=[]; const db={prepare(sql){return {run:async()=>{if(sql==='BAD') throw new Error('boom'); log.push(sql);}}},exec:async sql=>log.push(sql)};
 await assert.rejects(()=>sqlCommande('sql-transaction',[[{sql:'INSERT',params:[]},{sql:'BAD',params:[]}]],db),/boom/);
 assert.deepEqual(log,['BEGIN','INSERT','ROLLBACK']);
});
test('media commands require an explicit host adapter', async () => {
 await assert.rejects(()=>mediaCommande('photo-prendre',[],{}),e=>e.code==='media_unavailable');
 assert.deepEqual(await mediaCommande('photo-prendre',[],{takePhoto:async()=>({uri:'file://photo'})}),{uri:'file://photo'});
});
test('all requested commands are registered',()=>{
 for(const id of ['tableau-creer','tableau-ligne','tableau-colonne','tableau-trier-par-colonne','tableau-filtrer','tableau-agreger','tableau-pivoter','image-charger','image-redimensionner','image-compresser','photo-prendre','fichier-choisir','audio-jouer','audio-enregistrer','sql-executer','sql-lire','sql-inserer','sql-mettre-a-jour','sql-supprimer','sql-transaction','sql-requete-parametree','stocker','charger','oublier']) assert.ok(DATA_MEDIA_SQL_COMMANDS.includes(id),id);
});

test('Bridge dispatcher executes newly registered table commands', async () => {
 const { executeSystemCommand } = await import('../system-commands.mjs');
 const result=await executeSystemCommand('tableau-trier-par-colonne',[[{n:3},{n:1}], 'n','asc']);
 assert.deepEqual(result.value,[{n:1},{n:3}]);
});
