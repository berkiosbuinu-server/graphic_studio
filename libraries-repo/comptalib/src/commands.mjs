/**
 * Commandes BERKIOS de comptaLib — SOURCE UNIQUE de vérité.
 * L'exécution, le catalogue et `comptalib.manifest.json` en sont tous dérivés.
 *
 * Permissions (à accorder explicitement dans le consentement du Bridge) :
 *   compta.read    états, consultation, calculs et générateurs d'écritures (rien n'est modifié)
 *   compta.write   plan comptable, saisie, validation, extourne, lettrage
 *   compta.manage  initialisation, exercices, verrouillage, clôture, import
 */
import { fail } from './errors.mjs';
import { VERSION } from './constants.mjs';
import { calculerTva, ecritureDotation, ecritureFacture, ecriturePaie, ecritureReglement, planAmortissement } from './outils.mjs';

const MAX_JSON = 4_000_000;

const str = (a, i, label, max = 200) => {
  const v = a[i];
  if (typeof v !== 'string' || !v || v.length > max || v.includes('\0')) throw fail('argument_invalide', `${label} invalide.`);
  return v;
};
const opt = (a, i, label, max = 200) => (a[i] === undefined || a[i] === null || a[i] === '' ? undefined : str(a, i, label, max));
/** Objet ou tableau fourni tel quel ou en texte JSON. */
const json = (v, label) => {
  if (typeof v === 'string') {
    if (v.length > MAX_JSON) throw fail('argument_invalide', `${label} : JSON trop volumineux.`);
    try { return JSON.parse(v); } catch { throw fail('argument_invalide', `${label} : JSON invalide.`); }
  }
  return v;
};
const optJson = (a, i, label) => (a[i] === undefined || a[i] === null || a[i] === '' ? {} : (json(a[i], label) ?? {}));
const reqJson = (a, i, label) => {
  const v = json(a[i], label);
  if (v === undefined || v === null || v === '') throw fail('argument_invalide', `${label} : obligatoire.`);
  return v;
};

const R = 'compta.read', W = 'compta.write', M = 'compta.manage';

/** [id, [libellé fr, libellé en], paramètres, retour, permission, exécuteur(engine, args)] */
const TABLE = [
  ['compta-version', ['Retourne la version de comptaLib', 'Return the comptaLib version'], [], 'string', R, () => VERSION],
  ['compta-etat', ['Résume le livre : devise, nombre de comptes, exercices, écritures, brouillons', 'Summarize the book: currency, accounts, fiscal years, entries, drafts'], [], 'object', R, (e) => e.etat()],
  ['compta-initialiser', ['Remet le livre à zéro (options : devise, plan « syscohada » ou « vide », exercice)', 'Reset the book (options: currency, plan "syscohada" or "vide", fiscal year)'], ['options?'], 'object', M, (e, a) => e.initialiser(optJson(a, 0, 'Options'))],

  ['compta-compte-ajouter', ['Ajoute un compte au plan comptable', 'Add an account to the chart of accounts'], ['numero', 'libelle'], 'object', W, (e, a) => e.ajouterCompte(str(a, 0, 'Numéro', 10), str(a, 1, 'Libellé', 120))],
  ['compta-compte-lire', ['Lit un compte (libellé, classe, nature)', 'Read an account (label, class, nature)'], ['numero'], 'object', R, (e, a) => e.lireCompte(str(a, 0, 'Numéro', 10))],
  ['compta-comptes-lister', ['Liste les comptes, éventuellement par préfixe (ex. « 4 », « 40 »)', 'List accounts, optionally by prefix (e.g. "4", "40")'], ['prefixe?'], 'object[]', R, (e, a) => e.listerComptes(opt(a, 0, 'Préfixe', 10) ?? '')],
  ['compta-compte-supprimer', ['Supprime un compte jamais utilisé', 'Delete an account that has never been used'], ['numero'], 'boolean', M, (e, a) => e.supprimerCompte(str(a, 0, 'Numéro', 10))],

  ['compta-journal-ajouter', ['Ajoute un journal (type : achats, ventes, banque, caisse, paie, od, an)', 'Add a journal (type: achats, ventes, banque, caisse, paie, od, an)'], ['code', 'libelle', 'type?'], 'object', M, (e, a) => e.ajouterJournal(str(a, 0, 'Code', 8), str(a, 1, 'Libellé', 120), opt(a, 2, 'Type', 20) ?? 'od')],
  ['compta-journaux-lister', ['Liste les journaux', 'List the journals'], [], 'object[]', R, (e) => e.listerJournaux()],

  ['compta-exercice-ouvrir', ['Ouvre un exercice comptable (début, fin, identifiant facultatif)', 'Open a fiscal year (start, end, optional id)'], ['debut', 'fin', 'id?'], 'object', M, (e, a) => e.ouvrirExercice({ debut: str(a, 0, 'Début', 10), fin: str(a, 1, 'Fin', 10), id: opt(a, 2, 'Identifiant', 20) })],
  ['compta-exercices-lister', ['Liste les exercices et leur état (clos ou non)', 'List fiscal years and whether they are closed'], [], 'object[]', R, (e) => e.listerExercices()],
  ['compta-periode-verrouiller', ['Interdit toute saisie jusqu’à une date (incluse) ; ne recule jamais', 'Forbid any entry up to a date (inclusive); can never move backwards'], ['date'], 'string', M, (e, a) => e.verrouillerJusquau(str(a, 0, 'Date', 10))],
  ['compta-exercice-cloturer', ['Clôture un exercice : solde 6/7/8 vers 131/139, ouvre le suivant, reporte les soldes (à-nouveaux)', 'Close a fiscal year: clear 6/7/8 into 131/139, open the next, carry balances forward'], ['exercice', 'options?'], 'object', M, (e, a) => e.cloturerExercice(str(a, 0, 'Exercice', 20), optJson(a, 1, 'Options'))],

  ['compta-ecriture-saisir', ['Saisit une écriture en partie double (validée, ou brouillon avec brouillon:true)', 'Enter a double-entry journal entry (validated, or draft with brouillon:true)'], ['ecriture'], 'object', W, (e, a) => e.saisir(reqJson(a, 0, 'Écriture'))],
  ['compta-ecriture-valider', ['Valide un brouillon : contrôle l’équilibre et attribue le numéro', 'Validate a draft: check balance and assign the number'], ['id'], 'object', W, (e, a) => e.valider(str(a, 0, 'Identifiant', 20))],
  ['compta-ecriture-supprimer', ['Supprime un brouillon (une écriture validée s’extourne)', 'Delete a draft (a validated entry is reversed instead)'], ['id'], 'boolean', W, (e, a) => e.supprimer(str(a, 0, 'Identifiant', 20))],
  ['compta-ecriture-lire', ['Lit une écriture par son identifiant', 'Read an entry by its id'], ['id'], 'object', R, (e, a) => e.lire(str(a, 0, 'Identifiant', 20))],
  ['compta-ecritures-lister', ['Liste les écritures (filtre : journal, du, au, statut, compte, exercice, limite)', 'List entries (filter: journal, du, au, statut, compte, exercice, limite)'], ['filtre?'], 'object[]', R, (e, a) => e.lister(optJson(a, 0, 'Filtre'))],
  ['compta-ecriture-extourner', ['Annule une écriture validée par l’écriture inverse (options : date, libelle)', 'Cancel a validated entry with its mirror entry (options: date, libelle)'], ['id', 'options?'], 'object', W, (e, a) => e.extourner(str(a, 0, 'Identifiant', 20), optJson(a, 1, 'Options'))],

  ['compta-lettrer', ['Lettre des lignes d’un compte (références E000001:1) dont le débit égale le crédit', 'Match lines of an account (refs E000001:1) whose debit equals credit'], ['compte', 'lignes'], 'object', W, (e, a) => e.lettrer(str(a, 0, 'Compte', 10), reqJson(a, 1, 'Lignes'))],
  ['compta-delettrer', ['Annule un lettrage (compte, code)', 'Undo a matching (account, code)'], ['compte', 'code'], 'integer', W, (e, a) => e.delettrer(str(a, 0, 'Compte', 10), str(a, 1, 'Code', 10))],

  ['compta-grand-livre', ['Grand livre (options : compte, prefixe, du, au, exercice)', 'General ledger (options: compte, prefixe, du, au, exercice)'], ['options?'], 'object', R, (e, a) => e.grandLivre(optJson(a, 0, 'Options'))],
  ['compta-balance', ['Balance générale à 8 colonnes (options : prefixe, du, au, exercice, sansMouvement)', 'Trial balance (options: prefixe, du, au, exercice, sansMouvement)'], ['options?'], 'object', R, (e, a) => e.balance(optJson(a, 0, 'Options'))],
  ['compta-journal-lire', ['Journal d’une période avec totaux (options : du, au, exercice)', 'Journal for a period with totals (options: du, au, exercice)'], ['journal', 'options?'], 'object', R, (e, a) => e.journal({ ...optJson(a, 1, 'Options'), journal: str(a, 0, 'Journal', 8) })],
  ['compta-solde', ['Solde d’un compte à une date (sens et montant)', 'Balance of an account at a date (side and amount)'], ['compte', 'date?'], 'object', R, (e, a) => e.solde(str(a, 0, 'Compte', 10), opt(a, 1, 'Date', 10))],
  ['compta-resultat', ['Compte de résultat simplifié : charges, produits, HAO, impôt, résultat net', 'Simplified income statement: expenses, income, extraordinary items, tax, net result'], ['options?'], 'object', R, (e, a) => e.resultat(optJson(a, 0, 'Options'))],
  ['compta-bilan', ['Bilan simplifié par signe de solde (options : au, exercice)', 'Simplified balance sheet by balance sign (options: au, exercice)'], ['options?'], 'object', R, (e, a) => e.bilan(optJson(a, 0, 'Options'))],
  ['compta-verifier', ['Contrôle d’intégrité : équilibre, numérotation continue, comptes et exercices valides', 'Integrity check: balance, gapless numbering, valid accounts and fiscal years'], [], 'object', R, (e) => e.verifier()],

  ['compta-tva-calculer', ['Calcule HT, TVA et TTC depuis un montant HT (base « ht ») ou TTC (base « ttc »)', 'Compute net, VAT and gross from a net ("ht") or gross ("ttc") amount'], ['montant', 'taux', 'base?'], 'object', R, (e, a) => calculerTva({ montant: a[0], taux: a[1], base: opt(a, 2, 'Base', 3) ?? 'ht' }, e.devise.decimales)],
  ['compta-amortissement-plan', ['Plan d’amortissement linéaire ou dégressif (30/360, prorata la 1re année)', 'Straight-line or declining-balance depreciation schedule (30/360, pro rata in year 1)'], ['options'], 'object', R, (e, a) => planAmortissement(reqJson(a, 0, 'Options'), e.devise.decimales)],
  ['compta-facture-generer', ['Prépare l’écriture d’une facture ou d’un avoir (vente/achat) ; à passer avec compta-ecriture-saisir', 'Prepare the entry for a sales/purchase invoice or credit note; post with compta-ecriture-saisir'], ['options'], 'object', R, (e, a) => ecritureFacture(reqJson(a, 0, 'Options'), e.devise.decimales)],
  ['compta-reglement-generer', ['Prépare l’écriture d’un encaissement client ou d’un paiement fournisseur', 'Prepare the entry for a customer receipt or a supplier payment'], ['options'], 'object', R, (e, a) => ecritureReglement(reqJson(a, 0, 'Options'), e.devise.decimales)],
  ['compta-paie-generer', ['Prépare l’écriture de paie depuis un ou plusieurs bulletins (brut, cotisations, impôt, retenues, net)', 'Prepare the payroll entry from one or more payslips (gross, contributions, tax, deductions, net)'], ['options'], 'object', R, (e, a) => ecriturePaie(reqJson(a, 0, 'Options'), e.devise.decimales)],
  ['compta-dotation-generer', ['Prépare l’écriture d’une dotation aux amortissements', 'Prepare the entry for a depreciation charge'], ['options'], 'object', R, (e, a) => ecritureDotation(reqJson(a, 0, 'Options'), e.devise.decimales)],

  ['compta-exporter', ['Exporte tout le livre en JSON (sauvegarde)', 'Export the whole book as JSON (backup)'], [], 'object', R, (e) => e.exporter()],
  ['compta-importer', ['Remplace le livre par un export ; refusé si l’intégrité n’est pas parfaite', 'Replace the book with an export; rejected unless integrity is perfect'], ['donnees'], 'object', M, (e, a) => e.importer(reqJson(a, 0, 'Données'))],
  ['compta-export-csv', ['Exporte en CSV « ; » : journal, balance ou grand-livre', 'Export as ";" CSV: journal, balance or grand-livre'], ['type', 'options?'], 'string', R, (e, a) => e.exporterCsv(str(a, 0, 'Type', 20), optJson(a, 1, 'Options'))],
];

export const COMMANDS = Object.freeze(TABLE.map(([id, labels, parameters, returns, permission, run]) => Object.freeze({
  id, labels: Object.freeze({ fr: labels[0], en: labels[1] }), parameters: Object.freeze(parameters), returns, permission, run,
})));

export const COMMAND_IDS = Object.freeze(COMMANDS.map((c) => c.id));
export const PERMISSIONS = Object.freeze([R, W, M]);
const byId = new Map(COMMANDS.map((c) => [c.id, c]));

/** Exécute une commande sur un `ComptaLib`. Résultat au format du Bridge : `{ value }`. */
export async function executeComptaCommand(engine, id, args = []) {
  const command = byId.get(id);
  if (!command) throw fail('command_unavailable', `Commande comptaLib inconnue : ${String(id).slice(0, 80)}`, 501);
  if (!Array.isArray(args) || args.length > command.parameters.length) throw fail('invalid_arguments', `${id} attend au plus ${command.parameters.length} argument(s).`);
  const required = command.parameters.filter((p) => !p.endsWith('?')).length;
  if (args.length < required) throw fail('argument_manquant', `${id} attend au moins ${required} argument(s).`);
  return { value: await command.run(engine, args) };
}

/** Manifeste natif dérivé de la table (voir scripts/generate-manifest.mjs). */
export function buildManifest() {
  return {
    format: 'berkios-native-library/1', id: 'comptalib', version: VERSION,
    title: 'comptaLib — comptabilité en partie double',
    description: 'Bibliothèque de comptabilité : plan comptable (extrait SYSCOHADA), journaux, écritures validées et extournables, grand livre, balance, compte de résultat, bilan simplifié, clôture d’exercice, lettrage, TVA, amortissements, écritures de facture, de règlement et de paie. Montants en entiers (aucun flottant), sans dépendance, sans accès disque ni réseau.',
    license: 'MIT', runtime: { node: '>=22' }, permissions: [...PERMISSIONS],
    commands: COMMANDS.map((c) => ({ id: c.id, labels: { ...c.labels }, parameters: [...c.parameters], returns: c.returns, permission: c.permission, execution: 'bridge' })),
  };
}
