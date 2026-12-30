"use strict";
// Noms SQL sûrs dérivés des noms du Studio (accents, espaces, mots réservés…).
// Tous les identifiants sont ensuite cités ("nom"), mais on les normalise pour rester portables (SQLite, PostgreSQL).

/** « Prénom du client » → « prenom_du_client ». Jamais vide, jamais commencé par un chiffre ni par « _ » (réservé aux colonnes techniques). */
function identOf(name, fallback = "x") {
  let s = String(name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!s) s = String(fallback).replace(/[^a-z0-9_]+/gi, "_").toLowerCase() || "x";
  if (/^[0-9]/.test(s)) s = "c_" + s;
  return s.slice(0, 60);
}

/** Rend `base` unique dans `used` (ajoute _2, _3…) et l'y enregistre. */
function uniqueIdent(base, used) {
  let candidate = base, n = 2;
  while (used.has(candidate)) candidate = `${base}_${n++}`.slice(0, 64);
  used.add(candidate);
  return candidate;
}

/** Cite un identifiant SQL (les identifiants produits par identOf n'ont déjà aucun guillemet ; on double par sécurité). */
const q = (id) => `"${String(id).replace(/"/g, '""')}"`;

/** Nom de base de données autorisé : lettres, chiffres, _ et -, 1 à 64 caractères. */
const DB_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
function validDatabaseName(name) {
  const n = String(name ?? "").trim();
  if (!DB_NAME_RE.test(n)) throw new Error("Nom de base invalide : 1 à 64 caractères (lettres, chiffres, _ ou -), sans espace ni point.");
  return n;
}
/** Transforme le nom d'un projet en nom de base valide (« Gestion de stock » → « gestion-de-stock »). */
function slugifyDatabaseName(projectName, fallback = "berkios-local") {
  const s = String(projectName ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
  return DB_NAME_RE.test(s) ? s : fallback;
}

module.exports = { identOf, uniqueIdent, q, validDatabaseName, slugifyDatabaseName, DB_NAME_RE };
