/** Dates ISO « AAAA-MM-JJ » : validation calendaire stricte, sans fuseau horaire ni horloge. */
import { fail } from './errors.mjs';

export function dateValide(texte) {
  if (typeof texte !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texte)) return false;
  const [a, m, j] = texte.split('-').map(Number);
  if (a < 1900 || a > 2999 || m < 1 || m > 12 || j < 1) return false;
  return j <= joursDuMois(a, m);
}

export const bissextile = (a) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
export const joursDuMois = (a, m) => [31, bissextile(a) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

export function exigerDate(texte, champ = 'Date') {
  if (!dateValide(texte)) throw fail('date_invalide', `${champ} : date AAAA-MM-JJ valide attendue (reçu « ${String(texte).slice(0, 20)} »).`);
  return texte;
}

const pad = (n, l = 2) => String(n).padStart(l, '0');

/** Ajoute `n` jours (positif ou négatif) à une date ISO. */
export function ajouterJours(texte, n) {
  const [a, m, j] = texte.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j + n));
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Ajoute `n` années ; le 29 février devient le 28 les années non bissextiles. */
export function ajouterAnnees(texte, n) {
  const [a, m, j] = texte.split('-').map(Number);
  const b = a + n;
  return `${pad(b, 4)}-${pad(m)}-${pad(Math.min(j, joursDuMois(b, m)))}`;
}

/** Nombre de jours « 30/360 » entre la date de mise en service et la fin de son année civile, jour de mise en service inclus. */
export function jours360JusquaFinAnnee(texte) {
  const [, m, j] = texte.split('-').map(Number);
  return (12 - m) * 30 + (30 - Math.min(j, 30)) + 1;
}
