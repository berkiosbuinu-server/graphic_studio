// ORM BERKIOS — une seule API de données, deux fournisseurs interchangeables :
//   • LocalProvider  : base SQLite locale (data-core) — application autonome / desktop ;
//   • RemoteProvider : ApiBerkios hébergé sur berkios_server — application client/serveur.
// Le code de l'application ne change pas : seul le fournisseur est choisi (par la configuration du projet).
//
//   const db = connect(createRemoteProvider({ baseUrl, apiKey }), manifest);
//   const clients = db.model("Clients");
//   await clients.create({ Prénom: "Awa" });
//   await clients.list({ where: { Actif: true }, orderBy: [{ field: "Prénom", dir: "asc" }], limit: 20 });
export { createLocalProvider } from "./local-provider.mjs";
export { createRemoteProvider } from "./remote-provider.mjs";

/**
 * @typedef {{ id:string, values:Record<string,unknown>, createdAt?:string, updatedAt:string }} BerkiosRecord
 * @typedef {{ where?:object|Array<{field:string,op?:string,value?:unknown}>, orderBy?:Array<{field:string,dir?:"asc"|"desc"}>, limit?:number, offset?:number }} ListQuery
 * @typedef {{ list(ref,q?):Promise<{data:BerkiosRecord[],total:number}>, get(ref,id):Promise<BerkiosRecord|null>, create(ref,values):Promise<BerkiosRecord>, update(ref,id,values):Promise<BerkiosRecord>, delete(ref,id):Promise<{id:string}> }} DataProvider
 */

/** Résout « Clients », l'identifiant du modèle ou le nom de ressource d'après le manifeste ApiBerkios. */
export function resolveModel(manifest, nameOrId) {
  const wanted = String(nameOrId);
  const m = manifest.models.find((x) => x.id === wanted || x.name === wanted || x.resource === wanted);
  if (!m) throw new Error(`Modèle inconnu : « ${wanted} ».`);
  return { id: m.id, resource: m.resource, name: m.name };
}

/** @param {DataProvider} provider */
export function connect(provider, manifest) {
  return {
    model(nameOrId) {
      const ref = resolveModel(manifest, nameOrId);
      return {
        name: ref.name,
        list: (query) => provider.list(ref, query),
        get: (id) => provider.get(ref, id),
        create: (values) => provider.create(ref, values),
        update: (id, values) => provider.update(ref, id, values),
        delete: (id) => provider.delete(ref, id),
        /** Premier enregistrement qui correspond (ou null). */
        async first(where) { const r = await provider.list(ref, { where, limit: 1 }); return r.data[0] ?? null; },
      };
    },
  };
}
