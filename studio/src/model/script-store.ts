// Mémorisation des commandes « stocker / lire / oublier » dans l'aperçu du Studio : une portée par projet (v0.7.100).
// Avant, toutes les clés étaient communes à tous les projets ouverts dans le même navigateur (préfixe « v1 »).

/** Préfixe des clés du localStorage (v2 : la clé contient la portée du projet ; les anciennes clés « berkios.script.store.v1: » ne sont plus lues). */
export const SCRIPT_STORE_PREFIX = "berkios.script.store.v2:";
/**
 * Portée de mémorisation d'un projet : son identifiant de bibliothèque quand il est enregistré, sinon son nom
 * (même repli que le brouillon de code). Le texte renvoyé est encodé : il ne contient jamais « : ».
 */
export function scriptStoreScope(projectId: string | null | undefined, projectName: string | null | undefined): string {
  const id = (projectId ?? "").trim();
  const raw = id ? `id:${id}` : `nom:${(projectName ?? "").trim() || "Projet sans nom"}`;
  return encodeURIComponent(raw);
}

/** Clé complète (localStorage et mémoire) d'une valeur mémorisée par un script, dans la portée d'un projet. */
export function scriptStoreKey(scope: string, key: string): string {
  return `${SCRIPT_STORE_PREFIX}${scope}:${key}`;
}
