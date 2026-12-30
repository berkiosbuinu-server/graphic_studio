import { compile } from "./parser.mjs";
export function postgresConfig(env = process.env) {
 return {
  host:env.BERKIOS_SQL_HOST||env.PGHOST||"127.0.0.1",port:Number(env.BERKIOS_SQL_PORT||env.PGPORT||5432),
  user:env.BERKIOS_SQL_USER||env.PGUSER||"postgres",password:env.BERKIOS_SQL_PASSWORD??env.PGPASSWORD??"",
  database:env.BERKIOS_SQL_ADMIN_DATABASE||"postgres",ssl:env.BERKIOS_SQL_SSL==="true"?{rejectUnauthorized:true}:undefined,
  connectionTimeoutMillis:Number(env.BERKIOS_SQL_TIMEOUT||10000)
 };
}
export async function execute(source,options={}) {
 const commands=compile(source),pg=options.Client?null:await import("pg"),Client=options.Client??pg.Client,results=[];
 let transactionClient=null,transactionDatabase=null;
 const connect = async database => {
  const client=new Client({...postgresConfig(),...(options.connection??{}),database});
  await client.connect();
  return client;
 };
 try {
  for(let index=0;index<commands.length;index++){
   const command=commands[index];
   if(command.object==="transaction"){
    if(command.action==="begin"){
     if(transactionClient)throw new Error("Une transaction est déjà ouverte.");
     const next=commands.slice(index+1).find(item=>item.object!=="transaction"&&item.object!=="database"&&item.database);
     if(!next)throw new Error("Une transaction doit contenir des commandes ciblant une base.");
     transactionDatabase=next.database;
     transactionClient=await connect(transactionDatabase);
     await transactionClient.query("BEGIN");
     results.push({...command,executed:true});continue;
    }
    if(!transactionClient)throw new Error("Aucune transaction ouverte.");
    await transactionClient.query(command.sql);
    results.push({...command,executed:true});
    await transactionClient.end();transactionClient=null;transactionDatabase=null;
    continue;
   }
   if(transactionClient){
    if(command.object==="database"||command.object==="role"||command.database!==transactionDatabase){
     throw new Error("Une transaction ne peut pas changer de base ni gérer les bases/rôles.");
    }
    await transactionClient.query(command.sql);
    results.push({...command,executed:true});
    continue;
   }
   let database;
   if(command.object==="database"||command.object==="role")database=postgresConfig(options.env).database;
   else {
    if(!command.database)throw new Error(`La base cible doit être indiquée avec DANS / IN pour ${command.name??command.table??command.action}.`);
    database=command.database;
   }
   const client=await connect(database);
   try{
    if(command.object==="database"){
     const exists=await client.query("SELECT 1 FROM pg_database WHERE datname = $1",[command.name]);
     if(command.action==="create"&&exists.rowCount){results.push({...command,skipped:true});continue;}
     if(command.action==="drop"&&!exists.rowCount){results.push({...command,skipped:true});continue;}
     if(command.action==="drop"){
      const active=await client.query("SELECT current_database() AS name");
      if(active.rows[0]?.name===command.name)throw new Error("Impossible de supprimer la base actuellement utilisée.");
     }
    }
    await client.query(command.sql);results.push({...command,executed:true});
   }finally{await client.end();}
  }
  if(transactionClient)throw new Error("Transaction non terminée : ajoutez VALIDER / COMMIT ou ANNULER / ROLLBACK.");
  return results;
 } catch(error) {
  if(transactionClient){
   try{await transactionClient.query("ROLLBACK");}catch{}
   try{await transactionClient.end();}catch{}
  }
  throw error;
 }
}
