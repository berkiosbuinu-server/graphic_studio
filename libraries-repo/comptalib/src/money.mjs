/**
 * Montants en « unités mineures » entières (BigInt) : aucun nombre flottant ne touche un montant.
 * Entrées acceptées : texte décimal (« 1234.50 », « 1234,50 », « -12 »), entier JS sûr, BigInt.
 * Sorties : texte à `decimales` décimales (« 1234.50 »).
 */
import { fail } from './errors.mjs';

export const MAX_DIGITS = 15; // 15 chiffres d'unités : largement au-delà de tout montant réaliste, loin de tout risque de dépassement

/** Texte / nombre → BigInt mis à l'échelle (arrondi « demi supérieur en valeur absolue » si trop de décimales). */
export function parseMontant(valeur, decimales = 2, champ = 'Montant') {
  if (typeof valeur === 'bigint') return valeur;
  let texte;
  if (typeof valeur === 'number') {
    if (!Number.isFinite(valeur)) throw fail('montant_invalide', `${champ} : nombre fini attendu.`);
    texte = String(valeur);
    if (/e/i.test(texte)) texte = valeur.toFixed(Math.max(decimales, 0) + 2);
  } else if (typeof valeur === 'string') {
    texte = valeur.trim().replace(/\s/g, '').replace(',', '.');
  } else {
    throw fail('montant_invalide', `${champ} : texte ou nombre attendu.`);
  }
  if (!/^[+-]?\d+(\.\d+)?$/.test(texte)) throw fail('montant_invalide', `${champ} : nombre décimal attendu (reçu « ${String(valeur).slice(0, 40)} »).`);
  const negatif = texte.startsWith('-');
  const [entier, fraction = ''] = texte.replace(/^[+-]/, '').split('.');
  if (entier.replace(/^0+/, '').length > MAX_DIGITS) throw fail('montant_trop_grand', `${champ} : plus de ${MAX_DIGITS} chiffres.`);
  const garde = fraction.padEnd(decimales + 1, '0');
  let n = BigInt(entier + garde.slice(0, decimales));
  if (garde.charCodeAt(decimales) >= 53) n += 1n; // chiffre suivant ≥ 5 → arrondi supérieur
  return negatif ? -n : n;
}

/** BigInt mis à l'échelle → « 1234.50 ». */
export function formaterMontant(entier, decimales = 2) {
  const negatif = entier < 0n;
  const abs = (negatif ? -entier : entier).toString().padStart(decimales + 1, '0');
  const coupe = abs.length - decimales;
  return `${negatif ? '-' : ''}${abs.slice(0, coupe)}${decimales ? `.${abs.slice(coupe)}` : ''}`;
}

/** a × b ÷ d, arrondi au demi supérieur en valeur absolue (d > 0). Fonctionne pour les signes mixtes. */
export function mulDiv(a, b, d) {
  if (d <= 0n) throw fail('division_invalide', 'Diviseur nul ou négatif.');
  const p = a * b;
  const neg = p < 0n;
  const abs = neg ? -p : p;
  const q = (abs * 2n + d) / (2n * d);
  return neg ? -q : q;
}

/** Taux en pourcentage (« 18 », « 16.5 ») → entier ×10 000 (18 % → 180 000). */
export function parseTaux(valeur, champ = 'Taux') {
  const t = parseMontant(valeur, 4, champ);
  if (t < 0n || t > 1000000n) throw fail('taux_invalide', `${champ} : pourcentage compris entre 0 et 100 attendu.`);
  return t;
}

/** Montant × taux % arrondi à l'unité mineure. */
export const appliquerTaux = (montant, taux) => mulDiv(montant, taux, 1000000n);

export const absBig = (n) => (n < 0n ? -n : n);
