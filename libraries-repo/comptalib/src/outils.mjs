/**
 * Outils comptables purs (aucun état) : TVA, plans d'amortissement, et générateurs de lignes d'écriture
 * (facture, règlement, paie, dotation). Les générateurs RETOURNENT une écriture prête pour `saisir` ; ils n'écrivent rien.
 */
import { fail } from './errors.mjs';
import { appliquerTaux, formaterMontant, mulDiv, parseMontant, parseTaux } from './money.mjs';
import { exigerDate, jours360JusquaFinAnnee } from './dates.mjs';

const objet = (o, champ) => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw fail('argument_invalide', `${champ} : objet attendu.`);
  return o;
};
const compte = (v, defaut, champ) => {
  const c = v === undefined || v === null || v === '' ? defaut : String(v);
  if (!/^[1-9]\d{1,9}$/.test(c)) throw fail('compte_invalide', `${champ} : numéro de compte invalide.`);
  return c;
};

/** TVA : `base` = « ht » (montant hors taxe) ou « ttc » (montant toutes taxes comprises). */
export function calculerTva({ montant, taux, base = 'ht' }, decimales = 2) {
  if (!['ht', 'ttc'].includes(base)) throw fail('argument_invalide', 'Base : ht ou ttc.');
  const m = parseMontant(montant, decimales, 'Montant');
  const t = parseTaux(taux, 'Taux de TVA');
  let ht, tva;
  if (base === 'ht') { tva = appliquerTaux(m, t); ht = m; }
  else { ht = mulDiv(m, 1000000n, 1000000n + t); tva = m - ht; }
  const f = (n) => formaterMontant(n, decimales);
  return { ht: f(ht), tva: f(tva), ttc: f(ht + tva), taux: formaterMontant(t, 4).replace(/\.?0+$/, '') };
}

/**
 * Facture de vente ou d'achat → écriture. Vente : 411 débit TTC ; 701 crédit HT ; 4431 crédit TVA.
 * Achat : 601 débit HT ; 4452 débit TVA ; 401 crédit TTC. `avoir: true` inverse tous les sens.
 */
export function ecritureFacture(o, decimales = 2) {
  objet(o, 'Facture');
  if (!['vente', 'achat'].includes(o.sens)) throw fail('argument_invalide', 'Sens de la facture : vente ou achat.');
  exigerDate(o.date, 'Date');
  const vente = o.sens === 'vente';
  const { ht, tva, ttc } = calculerTva({ montant: o.ht, taux: o.tauxTva ?? 0, base: 'ht' }, decimales);
  if (parseMontant(ht, decimales) <= 0n) throw fail('montant_invalide', 'Le montant hors taxe doit être strictement positif.');
  const avoir = Boolean(o.avoir);
  const tiers = o.tiers ? String(o.tiers) : '';
  const cTiers = compte(o.compteTiers, vente ? '411' : '401', 'Compte tiers');
  const cHt = compte(o.compteHt, vente ? '701' : '601', 'Compte HT');
  const cTva = compte(o.compteTva, vente ? '4431' : '4452', 'Compte TVA');
  // « normal » : sens du côté tiers (vente → débit ; achat → crédit) ; l'avoir inverse tout.
  const tiersDebit = vente !== avoir;
  const ligne = (c, montant, cote, libelle) => ({ compte: c, [cote]: montant, libelle, tiers: c === cTiers ? tiers : '' });
  const cote = (debit) => (debit ? 'debit' : 'credit');
  const lignes = [ligne(cTiers, ttc, cote(tiersDebit), `${vente ? 'Client' : 'Fournisseur'}${tiers ? ` ${tiers}` : ''}`), ligne(cHt, ht, cote(!tiersDebit), vente ? 'Ventes HT' : 'Achats HT')];
  if (parseMontant(tva, decimales) > 0n) lignes.push(ligne(cTva, tva, cote(!tiersDebit), vente ? 'TVA facturée' : 'TVA récupérable'));
  return {
    journal: o.journal ?? (vente ? 'VTE' : 'ACH'), date: o.date, piece: o.piece ?? '',
    libelle: o.libelle ?? `${avoir ? 'Avoir' : 'Facture'} ${vente ? 'client' : 'fournisseur'}${o.piece ? ` ${o.piece}` : ''}${tiers ? ` — ${tiers}` : ''}`,
    lignes,
  };
}

/** Règlement : encaissement client (trésorerie au débit, 411 au crédit) ou décaissement fournisseur (401 au débit, trésorerie au crédit). */
export function ecritureReglement(o, decimales = 2) {
  objet(o, 'Règlement');
  if (!['encaissement', 'decaissement'].includes(o.sens)) throw fail('argument_invalide', 'Sens du règlement : encaissement ou decaissement.');
  exigerDate(o.date, 'Date');
  const enc = o.sens === 'encaissement';
  const m = parseMontant(o.montant, decimales, 'Montant');
  if (m <= 0n) throw fail('montant_invalide', 'Le montant doit être strictement positif.');
  const cTres = compte(o.compteTresorerie, '521', 'Compte de trésorerie');
  const cTiers = compte(o.compteTiers, enc ? '411' : '401', 'Compte tiers');
  const montant = formaterMontant(m, decimales);
  const tiers = o.tiers ? String(o.tiers) : '';
  return {
    journal: o.journal ?? (cTres.startsWith('57') ? 'CAI' : 'BQ'), date: o.date, piece: o.piece ?? '',
    libelle: o.libelle ?? `${enc ? 'Encaissement' : 'Paiement'}${tiers ? ` ${tiers}` : ''}${o.piece ? ` (${o.piece})` : ''}`,
    lignes: [
      { compte: cTres, [enc ? 'debit' : 'credit']: montant, libelle: enc ? 'Encaissement' : 'Paiement', tiers: '' },
      { compte: cTiers, [enc ? 'credit' : 'debit']: montant, libelle: enc ? 'Règlement client' : 'Règlement fournisseur', tiers },
    ],
  };
}

const CHAMPS_BULLETIN = [
  ['brut', 'brut'], ['cotisationSalariale', 'cotisation_salariale'], ['impot', 'impot'], ['retenues', 'retenues'],
  ['net', 'net'], ['cotisationPatronale', 'cotisation_patronale'], ['inpp', 'inpp'],
];

/**
 * Paie (un bulletin, ou plusieurs agrégés) → écriture :
 *   661 D brut ; 664 D charges patronales (cotisation patronale + INPP) ;
 *   431 C cotisations (salariale + patronale) ; INPP C (431 par défaut, `compteInpp` pour le séparer) ;
 *   447 C impôt retenu ; 421 C retenues/avances récupérées ; 422 C net à payer.
 * Accepte les champs des bulletins de l'exemple « paie enseignants » (snake_case) ou en camelCase.
 * Contrôle : brut = cotisation salariale + impôt + retenues + net.
 */
export function ecriturePaie(o, decimales = 2) {
  objet(o, 'Paie');
  exigerDate(o.date, 'Date');
  const sources = Array.isArray(o.bulletins) ? o.bulletins : [o];
  if (!sources.length || sources.length > 5000) throw fail('argument_invalide', 'Bulletins : 1 à 5000 attendus.');
  const T = Object.fromEntries(CHAMPS_BULLETIN.map(([k]) => [k, 0n]));
  for (const [i, b] of sources.entries()) {
    objet(b, `Bulletin ${i + 1}`);
    for (const [camel, snake] of CHAMPS_BULLETIN) {
      const v = b[camel] ?? b[snake];
      if (v === undefined || v === null || v === '') { if (['brut', 'net'].includes(camel)) throw fail('paie_incomplete', `Bulletin ${i + 1} : « ${camel} » manquant.`); continue; }
      const n = parseMontant(v, decimales, `Bulletin ${i + 1} : ${camel}`);
      if (n < 0n) throw fail('montant_invalide', `Bulletin ${i + 1} : ${camel} négatif.`);
      T[camel] += n;
    }
  }
  if (T.brut <= 0n) throw fail('montant_invalide', 'Le brut total doit être strictement positif.');
  if (T.brut !== T.cotisationSalariale + T.impot + T.retenues + T.net) {
    const f = (n) => formaterMontant(n, decimales);
    throw fail('paie_desequilibree', `Brut ${f(T.brut)} ≠ cotisation salariale + impôt + retenues + net (${f(T.cotisationSalariale + T.impot + T.retenues + T.net)}).`);
  }
  const f = (n) => formaterMontant(n, decimales);
  const cInpp = compte(o.compteInpp, '431', 'Compte INPP');
  const patron = T.cotisationPatronale + T.inpp;
  const L = [];
  const add = (c, cote, n, libelle) => { if (n > 0n) L.push({ compte: c, [cote]: f(n), libelle, tiers: '' }); };
  add(compte(o.compteSalaires, '661', 'Compte salaires'), 'debit', T.brut, 'Rémunérations brutes');
  add(compte(o.compteChargesSociales, '664', 'Compte charges sociales'), 'debit', patron, 'Charges patronales');
  add(compte(o.compteSecuriteSociale, '431', 'Compte sécurité sociale'), 'credit', T.cotisationSalariale + T.cotisationPatronale, 'Cotisations sociales (salariales + patronales)');
  add(cInpp, 'credit', T.inpp, 'INPP');
  add(compte(o.compteImpot, '447', 'Compte impôt'), 'credit', T.impot, 'Impôt retenu à la source');
  add(compte(o.compteAvances, '421', 'Compte avances'), 'credit', T.retenues, 'Retenues et avances récupérées');
  add(compte(o.compteNet, '422', 'Compte net à payer'), 'credit', T.net, 'Net à payer au personnel');
  return {
    journal: o.journal ?? 'PAIE', date: o.date, piece: o.piece ?? '',
    libelle: o.libelle ?? `Paie${o.periode ? ` ${o.periode}` : ''}${sources.length > 1 ? ` (${sources.length} bulletins)` : ''}`,
    lignes: L,
  };
}

/** Dotation aux amortissements : débit dotation (681), crédit compte d'amortissement (28xx). */
export function ecritureDotation(o, decimales = 2) {
  objet(o, 'Dotation');
  exigerDate(o.date, 'Date');
  const m = parseMontant(o.montant, decimales, 'Montant');
  if (m <= 0n) throw fail('montant_invalide', 'Le montant doit être strictement positif.');
  const s = formaterMontant(m, decimales);
  return {
    journal: o.journal ?? 'OD', date: o.date, piece: o.piece ?? '', libelle: o.libelle ?? 'Dotation aux amortissements',
    lignes: [
      { compte: compte(o.compteDotation, '681', 'Compte de dotation'), debit: s, libelle: 'Dotation', tiers: '' },
      { compte: compte(o.compteAmortissement, undefined, 'Compte d’amortissement'), credit: s, libelle: 'Amortissement', tiers: '' },
    ],
  };
}

/**
 * Plan d'amortissement, calcul en jours « 30/360 » (année = 360 jours, prorata temporis la première année).
 *   linéaire  : chaque période = VNC × jours ÷ jours restants.
 *   dégressif : chaque période = max(linéaire sur le reste, VNC × coefficient ÷ durée × jours ÷ 360) ; le coefficient est à fournir.
 * Chaque dotation est arrondie à l'unité mineure ; la dernière solde exactement la base (valeur − valeur résiduelle).
 */
export function planAmortissement(o, decimales = 2) {
  objet(o, 'Amortissement');
  const methode = o.methode ?? 'lineaire';
  if (!['lineaire', 'degressif'].includes(methode)) throw fail('argument_invalide', 'Méthode : lineaire ou degressif.');
  const valeur = parseMontant(o.valeur, decimales, 'Valeur');
  const residuel = o.valeurResiduelle === undefined || o.valeurResiduelle === '' ? 0n : parseMontant(o.valeurResiduelle, decimales, 'Valeur résiduelle');
  const base = valeur - residuel;
  if (valeur <= 0n || residuel < 0n || base <= 0n) throw fail('montant_invalide', 'La valeur doit être positive et supérieure à la valeur résiduelle.');
  const duree = Number(o.dureeAnnees);
  if (!Number.isInteger(duree) || duree < 1 || duree > 100) throw fail('argument_invalide', 'Durée : nombre entier d’années de 1 à 100.');
  exigerDate(o.miseEnService, 'Mise en service');
  let coef = 0n;
  if (methode === 'degressif') {
    if (o.coefficient === undefined || o.coefficient === '') throw fail('argument_invalide', 'Amortissement dégressif : fournissez le coefficient (selon la règle fiscale applicable).');
    coef = parseMontant(o.coefficient, 4, 'Coefficient');
    if (coef < 10000n || coef > 50000n) throw fail('argument_invalide', 'Coefficient dégressif : entre 1 et 5.');
  }
  const total = BigInt(duree) * 360n;
  let restant = total, periode = BigInt(jours360JusquaFinAnnee(o.miseEnService)), vnc = base, cumul = 0n;
  let annee = Number(o.miseEnService.slice(0, 4));
  const annuites = [];
  while (vnc > 0n && restant > 0n) {
    const jours = periode < restant ? periode : restant;
    let dot;
    if (jours === restant) dot = vnc;
    else {
      dot = mulDiv(vnc, jours, restant);
      if (methode === 'degressif') {
        const deg = mulDiv(vnc, coef * jours, BigInt(duree) * 360n * 10000n);
        if (deg > dot) dot = deg;
      }
      if (dot > vnc) dot = vnc;
    }
    vnc -= dot; cumul += dot; restant -= jours;
    annuites.push({ annee, jours: Number(jours), dotation: formaterMontant(dot, decimales), cumul: formaterMontant(cumul, decimales), vnc: formaterMontant(vnc + residuel, decimales) });
    periode = 360n; annee += 1;
  }
  return { methode, valeur: formaterMontant(valeur, decimales), valeurResiduelle: formaterMontant(residuel, decimales), base: formaterMontant(base, decimales), dureeAnnees: duree, miseEnService: o.miseEnService, annuites, totalAmorti: formaterMontant(cumul, decimales) };
}
