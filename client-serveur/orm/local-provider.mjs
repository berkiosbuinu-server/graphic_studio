// Fournisseur local : délègue à une BerkiosDatabase (data-core). Même forme de réponse que le fournisseur distant.
/** @param {{list:Function,get:Function,create:Function,update:Function,delete:Function,count:Function}} database */
export function createLocalProvider(database) {
  return {
    kind: "local",
    async list(ref, query = {}) {
      return { data: database.list(ref.id, { ...query, includeNulls: true }), total: database.count(ref.id, query.where) };
    },
    async get(ref, id) { return database.get(ref.id, id, { includeNulls: true }); },
    async create(ref, values) { return database.create(ref.id, values); },
    async update(ref, id, values) { return database.update(ref.id, id, values); },
    async delete(ref, id) { return database.delete(ref.id, id); },
  };
}
