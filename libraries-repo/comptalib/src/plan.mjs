/**
 * Plan comptable de départ : extrait SIMPLIFIÉ inspiré du SYSCOHADA révisé (zone OHADA, dont la RDC).
 * Ce n'est PAS le plan officiel complet : il couvre les comptes courants (capital, immobilisations, tiers, trésorerie,
 * charges, produits, paie, TVA). Complétez-le avec `compta-compte-ajouter` et faites-le valider par un expert-comptable
 * avant tout usage légal.
 */
export const COMPTES_SYSCOHADA = Object.freeze([
  ['101', 'Capital social'],
  ['106', 'Écarts de réévaluation'],
  ['111', 'Réserve légale'],
  ['118', 'Autres réserves'],
  ['121', 'Report à nouveau créditeur'],
  ['129', 'Report à nouveau débiteur'],
  ['131', 'Résultat net de l’exercice : bénéfice'],
  ['139', 'Résultat net de l’exercice : perte'],
  ['161', 'Emprunts auprès des établissements de crédit'],
  ['211', 'Frais de développement'],
  ['213', 'Logiciels'],
  ['221', 'Terrains agricoles et forestiers'],
  ['231', 'Bâtiments industriels, agricoles et commerciaux'],
  ['241', 'Matériel et outillage industriel'],
  ['244', 'Matériel et mobilier de bureau'],
  ['245', 'Matériel de transport'],
  ['2813', 'Amortissements des logiciels'],
  ['2831', 'Amortissements des bâtiments'],
  ['2841', 'Amortissements du matériel et outillage'],
  ['2844', 'Amortissements du matériel et mobilier de bureau'],
  ['2845', 'Amortissements du matériel de transport'],
  ['311', 'Marchandises'],
  ['321', 'Matières premières et fournitures liées'],
  ['401', 'Fournisseurs'],
  ['409', 'Fournisseurs débiteurs (avances, RRR à obtenir)'],
  ['411', 'Clients'],
  ['419', 'Clients créditeurs (avances reçues)'],
  ['421', 'Personnel : avances et acomptes'],
  ['422', 'Personnel : rémunérations dues'],
  ['431', 'Sécurité sociale'],
  ['441', 'État : impôt sur les bénéfices'],
  ['4431', 'TVA facturée sur ventes'],
  ['4441', 'État : TVA due'],
  ['4452', 'TVA récupérable sur achats'],
  ['447', 'État : impôts retenus à la source'],
  ['471', 'Débiteurs et créditeurs divers'],
  ['476', 'Charges constatées d’avance'],
  ['477', 'Produits constatés d’avance'],
  ['521', 'Banques'],
  ['571', 'Caisse'],
  ['601', 'Achats de marchandises'],
  ['602', 'Achats de matières premières et fournitures liées'],
  ['605', 'Autres achats'],
  ['622', 'Locations et charges locatives'],
  ['626', 'Frais postaux et de télécommunications'],
  ['631', 'Frais bancaires'],
  ['641', 'Impôts et taxes directs'],
  ['661', 'Rémunérations directes versées au personnel national'],
  ['664', 'Charges sociales'],
  ['681', 'Dotations aux amortissements d’exploitation'],
  ['701', 'Ventes de marchandises'],
  ['706', 'Services vendus'],
  ['771', 'Intérêts de prêts et créances diverses'],
  ['781', 'Transferts de charges d’exploitation'],
]);

export const JOURNAUX_DEFAUT = Object.freeze([
  ['ACH', 'Journal des achats', 'achats'],
  ['VTE', 'Journal des ventes', 'ventes'],
  ['BQ', 'Journal de banque', 'banque'],
  ['CAI', 'Journal de caisse', 'caisse'],
  ['PAIE', 'Journal de paie', 'paie'],
  ['OD', 'Opérations diverses', 'od'],
  ['AN', 'À-nouveaux', 'an'],
]);

export const TYPES_JOURNAL = Object.freeze(['achats', 'ventes', 'banque', 'caisse', 'paie', 'od', 'an']);

/**
 * Nature d'un compte déduite de son numéro (règles SYSCOHADA) :
 *   classe 6 → charge ; classe 7 → produit ; classe 8 → 81, 83, 85, 87, 89 charges HAO ; 82, 84, 86, 88 produits HAO ;
 *   classes 1 à 5 → bilan ; classe 9 → analytique (ignorée des états).
 */
export function natureCompte(numero) {
  const c = numero[0];
  if (c === '6') return 'charge';
  if (c === '7') return 'produit';
  if (c === '8') return Number(numero[1] ?? 1) % 2 === 1 ? 'charge' : 'produit';
  if (c === '9') return 'analytique';
  return 'bilan';
}
