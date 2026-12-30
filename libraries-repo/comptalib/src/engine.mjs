/**
 * Moteur comptable comptaLib — partie double, en mémoire, sans disque, sans réseau, sans horloge implicite.
 *
 * Principes :
 *  - montants en unités mineures entières (BigInt), voir money.mjs ;
 *  - une écriture validée est IMMUABLE : on la corrige par extourne, jamais par modification ;
 *  - numérotation continue (sans trou) par journal et par exercice, attribuée à la validation ;
 *  - un exercice clos ou une période verrouillée n'accepte plus aucune écriture ;
 *  - les états (grand livre, balance, résultat, bilan) ne lisent que les écritures validées.
 */
import { fail } from './errors.mjs';
import { absBig, formaterMontant, parseMontant, MAX_DIGITS } from './money.mjs';
import { ajouterAnnees, ajouterJours, exigerDate } from './dates.mjs';
import { COMPTES_SYSCOHADA, JOURNAUX_DEFAUT, TYPES_JOURNAL, natureCompte } from './plan.mjs';

export const SNAPSHOT_FORMAT = 'comptalib-snapshot/1';
const MAX_LIGNES = 500;
const RE_COMPTE = /^[1-9]\d{1,9}$/;
const RE_JOURNAL = /^[A-Z][A-Z0-9]{1,7}$/;
const RE_EXERCICE = /^[A-Za-z0-9_-]{1,20}$/;

const texte = (v, champ, max, { vide = false } = {}) => {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string' || v.includes('\0') || v.length > max) throw fail('argument_invalide', `${champ} : texte de ${max} caractères au plus attendu.`);
  const t = v.trim();
  if (!t && !vide) throw fail('argument_invalide', `${champ} : valeur obligatoire.`);
  return t;
};

export class ComptaLib {
  /**
   * @param {{devise?:{code?:string, decimales?:number}, plan?:'syscohada'|'vide', maintenant?:()=>string, exercice?:{debut:string, fin:string, id?:string}}} options
   *   `maintenant` fournit l'horodatage ISO des écritures (injecté dans les tests pour des résultats reproductibles).
   */
  constructor(options = {}) {
    this.maintenant = options.maintenant ?? (() => new Date().toISOString());
    this.#initialiser(options);
  }

  // ───────────────────────── état ─────────────────────────
  #initialiser({ devise, plan = 'syscohada', exercice } = {}) {
    const code = String(devise?.code ?? 'CDF').toUpperCase();
    const decimales = devise?.decimales ?? 2;
    if (!/^[A-Z]{3}$/.test(code)) throw fail('devise_invalide', 'Code de devise : 3 lettres (ISO 4217).');
    if (!Number.isInteger(decimales) || decimales < 0 || decimales > 4) throw fail('devise_invalide', 'Décimales de la devise : entier de 0 à 4.');
    if (!['syscohada', 'vide'].includes(plan)) throw fail('plan_inconnu', 'Plan comptable : « syscohada » ou « vide ».');
    this.devise = Object.freeze({ code, decimales });
    this.comptes = new Map();
    this.journaux = new Map();
    this.exercices = [];
    this.ecritures = [];
    this.compteurs = new Map();      // `${journal}|${exercice}` → dernier numéro attribué
    this.lettrages = new Map();      // compte → dernier rang de lettrage
    this.sequence = 0;
    this.verrou = null;              // date jusqu'à laquelle (incluse) la saisie est interdite
    if (plan === 'syscohada') {
      for (const [n, l] of COMPTES_SYSCOHADA) this.comptes.set(n, { numero: n, libelle: l, classe: Number(n[0]), nature: natureCompte(n) });
      for (const [c, l, t] of JOURNAUX_DEFAUT) this.journaux.set(c, { code: c, libelle: l, type: t });
    }
    if (exercice) this.ouvrirExercice(exercice);
  }

  /** Remet le livre à zéro (plan, devise et exercice initial au choix). */
  initialiser(options = {}) { this.#initialiser(options); return this.etat(); }

  etat() {
    const valides = this.ecritures.filter((e) => e.statut === 'valide').length;
    return {
      devise: { ...this.devise },
      comptes: this.comptes.size, journaux: this.journaux.size,
      exercices: this.exercices.map((x) => ({ ...x })),
      ecritures: valides, brouillons: this.ecritures.length - valides,
      verrouJusquau: this.verrou,
    };
  }

  // ───────────────────────── plan comptable ─────────────────────────
  ajouterCompte(numero, libelle) {
    if (typeof numero !== 'string' || !RE_COMPTE.test(numero)) throw fail('compte_invalide', 'Numéro de compte : 2 à 10 chiffres, sans zéro initial.');
    if (this.comptes.has(numero)) throw fail('compte_existant', `Le compte ${numero} existe déjà.`);
    const c = { numero, libelle: texte(libelle, 'Libellé', 120), classe: Number(numero[0]), nature: natureCompte(numero) };
    this.comptes.set(numero, c);
    return { ...c };
  }

  lireCompte(numero) {
    const c = this.comptes.get(String(numero));
    if (!c) throw fail('compte_inconnu', `Compte inconnu : ${String(numero).slice(0, 20)}.`, 404);
    return { ...c };
  }

  listerComptes(prefixe = '') {
    const p = String(prefixe ?? '');
    if (!/^\d*$/.test(p)) throw fail('argument_invalide', 'Préfixe de compte : chiffres uniquement.');
    return [...this.comptes.values()].filter((c) => c.numero.startsWith(p)).sort(comparerComptes).map((c) => ({ ...c }));
  }

  supprimerCompte(numero) {
    if (!this.comptes.has(numero)) throw fail('compte_inconnu', `Compte inconnu : ${String(numero).slice(0, 20)}.`, 404);
    if (this.ecritures.some((e) => e.lignes.some((l) => l.compte === numero))) throw fail('compte_utilise', `Le compte ${numero} est utilisé par des écritures : suppression refusée.`, 409);
    return this.comptes.delete(numero);
  }

  // ───────────────────────── journaux ─────────────────────────
  ajouterJournal(code, libelle, type = 'od') {
    if (typeof code !== 'string' || !RE_JOURNAL.test(code)) throw fail('journal_invalide', 'Code de journal : 2 à 8 caractères, majuscules et chiffres, commençant par une lettre.');
    if (!TYPES_JOURNAL.includes(type)) throw fail('journal_invalide', `Type de journal : ${TYPES_JOURNAL.join(', ')}.`);
    if (this.journaux.has(code)) throw fail('journal_existant', `Le journal ${code} existe déjà.`);
    const j = { code, libelle: texte(libelle, 'Libellé', 120), type };
    this.journaux.set(code, j);
    return { ...j };
  }

  listerJournaux() { return [...this.journaux.values()].map((j) => ({ ...j })); }

  // ───────────────────────── exercices et verrouillage ─────────────────────────
  ouvrirExercice({ debut, fin, id }) {
    exigerDate(debut, 'Début'); exigerDate(fin, 'Fin');
    if (fin < debut) throw fail('exercice_invalide', 'La fin de l’exercice précède son début.');
    if (this.exercices.some((x) => debut <= x.fin && fin >= x.debut)) throw fail('exercice_chevauche', 'Cet exercice chevauche un exercice existant.', 409);
    const xid = id === undefined || id === null || id === '' ? fin.slice(0, 4) : String(id);
    if (!RE_EXERCICE.test(xid)) throw fail('exercice_invalide', 'Identifiant d’exercice : lettres, chiffres, tiret, 20 caractères au plus.');
    if (this.exercices.some((x) => x.id === xid)) throw fail('exercice_existant', `L’exercice ${xid} existe déjà.`, 409);
    const x = { id: xid, debut, fin, clos: false };
    this.exercices.push(x);
    this.exercices.sort((a, b) => (a.debut < b.debut ? -1 : 1));
    return { ...x };
  }

  listerExercices() { return this.exercices.map((x) => ({ ...x })); }

  #exerciceDe(date) { return this.exercices.find((x) => date >= x.debut && date <= x.fin); }

  #exercice(id) {
    const x = this.exercices.find((e) => e.id === String(id));
    if (!x) throw fail('exercice_inconnu', `Exercice inconnu : ${String(id).slice(0, 20)}.`, 404);
    return x;
  }

  verrouillerJusquau(date) {
    exigerDate(date, 'Date de verrouillage');
    if (this.verrou && date < this.verrou) throw fail('verrou_recul', `Le verrouillage ne peut pas reculer (actuellement ${this.verrou}).`, 409);
    this.verrou = date;
    return this.verrou;
  }

  // ───────────────────────── écritures ─────────────────────────
  /**
   * Saisit une écriture. `brouillon: true` la laisse modifiable/supprimable et non numérotée ; sinon elle est validée.
   * @param {{journal:string, date:string, libelle:string, piece?:string, brouillon?:boolean,
   *          lignes:{compte:string, debit?:string|number, credit?:string|number, libelle?:string, tiers?:string}[]}} saisie
   */
  saisir(saisie, { extourneDe = null } = {}) {
    if (!saisie || typeof saisie !== 'object' || Array.isArray(saisie)) throw fail('ecriture_invalide', 'Écriture : objet attendu.');
    const e = {
      id: `E${String(this.sequence + 1).padStart(6, '0')}`,
      numero: null,
      journal: String(saisie.journal ?? ''),
      date: saisie.date,
      piece: texte(saisie.piece, 'Pièce', 60, { vide: true }),
      libelle: texte(saisie.libelle, 'Libellé', 200),
      statut: 'brouillon',
      exercice: null,
      lignes: this.#lignes(saisie.lignes),
      extourneDe, extourneePar: null,
      creeLe: this.maintenant(), valideLe: null,
    };
    if (!this.journaux.has(e.journal)) throw fail('journal_inconnu', `Journal inconnu : ${e.journal.slice(0, 20)}.`, 404);
    exigerDate(e.date);
    this.sequence += 1;
    this.ecritures.push(e);
    if (!saisie.brouillon) {
      try { this.#valider(e); } catch (err) { this.ecritures.pop(); this.sequence -= 1; throw err; }
    }
    return this.#vue(e);
  }

  #lignes(brutes) {
    if (!Array.isArray(brutes) || brutes.length < 2) throw fail('ecriture_invalide', 'Une écriture comporte au moins deux lignes.');
    if (brutes.length > MAX_LIGNES) throw fail('ecriture_invalide', `Une écriture comporte ${MAX_LIGNES} lignes au plus.`);
    const d = this.devise.decimales;
    return brutes.map((b, i) => {
      if (!b || typeof b !== 'object') throw fail('ligne_invalide', `Ligne ${i + 1} : objet attendu.`);
      const compte = String(b.compte ?? '');
      if (!this.comptes.has(compte)) throw fail('compte_inconnu', `Ligne ${i + 1} : compte inconnu « ${compte.slice(0, 20)} ».`, 404);
      const debit = vide(b.debit) ? 0n : parseMontant(b.debit, d, `Ligne ${i + 1} : débit`);
      const credit = vide(b.credit) ? 0n : parseMontant(b.credit, d, `Ligne ${i + 1} : crédit`);
      if (debit < 0n || credit < 0n) throw fail('ligne_invalide', `Ligne ${i + 1} : un montant ne peut pas être négatif (inversez débit et crédit).`);
      if ((debit > 0n) === (credit > 0n)) throw fail('ligne_invalide', `Ligne ${i + 1} : renseignez soit un débit, soit un crédit, strictement positif.`);
      return { compte, debit, credit, libelle: texte(b.libelle, 'Libellé de ligne', 200, { vide: true }), tiers: texte(b.tiers, 'Tiers', 60, { vide: true }), lettrage: null };
    });
  }

  /** Contrôles de validation : équilibre, exercice ouvert, période non verrouillée. */
  #controler(e) {
    const debit = e.lignes.reduce((s, l) => s + l.debit, 0n);
    const credit = e.lignes.reduce((s, l) => s + l.credit, 0n);
    if (debit !== credit) {
      const d = this.devise.decimales;
      throw fail('ecriture_desequilibree', `Écriture déséquilibrée : débit ${formaterMontant(debit, d)} ≠ crédit ${formaterMontant(credit, d)}.`);
    }
    if (absBig(debit).toString().length > MAX_DIGITS + this.devise.decimales) throw fail('montant_trop_grand', 'Total de l’écriture trop grand.');
    const x = this.#exerciceDe(e.date);
    if (!x) throw fail('hors_exercice', `Aucun exercice ne couvre la date ${e.date}.`, 409);
    if (x.clos) throw fail('exercice_clos', `L’exercice ${x.id} est clos.`, 409);
    if (this.verrou && e.date <= this.verrou) throw fail('periode_verrouillee', `La période est verrouillée jusqu’au ${this.verrou}.`, 409);
    return x;
  }

  #valider(e) {
    const x = this.#controler(e);
    const cle = `${e.journal}|${x.id}`;
    const n = (this.compteurs.get(cle) ?? 0) + 1;
    this.compteurs.set(cle, n);
    e.exercice = x.id;
    e.numero = `${e.journal}-${x.id}-${String(n).padStart(5, '0')}`;
    e.statut = 'valide';
    e.valideLe = this.maintenant();
  }

  #trouver(id) {
    const e = this.ecritures.find((x) => x.id === String(id));
    if (!e) throw fail('ecriture_inconnue', `Écriture inconnue : ${String(id).slice(0, 20)}.`, 404);
    return e;
  }

  valider(id) {
    const e = this.#trouver(id);
    if (e.statut === 'valide') throw fail('etat_invalide', `L’écriture ${e.id} est déjà validée.`, 409);
    this.#valider(e);
    return this.#vue(e);
  }

  supprimer(id) {
    const e = this.#trouver(id);
    if (e.statut === 'valide') throw fail('ecriture_validee', 'Une écriture validée ne se supprime pas : extournez-la.', 409);
    this.ecritures.splice(this.ecritures.indexOf(e), 1);
    return true;
  }

  lire(id) { return this.#vue(this.#trouver(id)); }

  lister({ journal, du, au, statut, compte, exercice, limite = 1000 } = {}) {
    if (du) exigerDate(du, 'Du'); if (au) exigerDate(au, 'Au');
    if (statut && !['brouillon', 'valide'].includes(statut)) throw fail('argument_invalide', 'Statut : brouillon ou valide.');
    return this.ecritures
      .filter((e) => (!journal || e.journal === journal) && (!du || e.date >= du) && (!au || e.date <= au) && (!statut || e.statut === statut)
        && (!exercice || e.exercice === String(exercice)) && (!compte || e.lignes.some((l) => l.compte === compte)))
      .sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1))
      .slice(0, Math.max(1, Math.min(Number(limite) || 1000, 10000)))
      .map((e) => this.#vue(e));
  }

  /** Crée et valide l'écriture inverse. La date par défaut est celle de l'original (à préciser si sa période est verrouillée). */
  extourner(id, { date, libelle } = {}) {
    const o = this.#trouver(id);
    if (o.statut !== 'valide') throw fail('etat_invalide', 'Seule une écriture validée peut être extournée.', 409);
    if (o.extourneePar) throw fail('deja_extournee', `L’écriture ${o.numero} est déjà extournée (${o.extourneePar}).`, 409);
    if (o.extourneDe) throw fail('etat_invalide', 'Une extourne ne s’extourne pas : saisissez une nouvelle écriture.', 409);
    const inv = this.saisir({
      journal: o.journal, date: date ?? o.date, piece: o.piece,
      libelle: libelle ? texte(libelle, 'Libellé', 200) : `Extourne de ${o.numero}`,
      lignes: o.lignes.map((l) => ({ compte: l.compte, debit: l.credit, credit: l.debit, libelle: l.libelle, tiers: l.tiers })),
    }, { extourneDe: o.id });
    o.extourneePar = inv.id;
    return inv;
  }

  // ───────────────────────── lettrage ─────────────────────────
  /** `lignes` : références « E000001:2 » (écriture : n° de ligne, à partir de 1), toutes sur le même compte. */
  lettrer(compte, lignes) {
    if (!this.comptes.has(compte)) throw fail('compte_inconnu', `Compte inconnu : ${String(compte).slice(0, 20)}.`, 404);
    if (!Array.isArray(lignes) || lignes.length < 2) throw fail('lettrage_invalide', 'Lettrage : au moins deux lignes.');
    const vues = new Set();
    let debit = 0n, credit = 0n;
    const cibles = lignes.map((ref) => {
      const m = /^(E\d{6}):(\d{1,3})$/.exec(String(ref));
      if (!m) throw fail('lettrage_invalide', `Référence de ligne invalide : « ${String(ref).slice(0, 20)} » (attendu E000001:1).`);
      if (vues.has(ref)) throw fail('lettrage_invalide', `Ligne répétée : ${ref}.`);
      vues.add(ref);
      const e = this.#trouver(m[1]);
      const l = e.lignes[Number(m[2]) - 1];
      if (e.statut !== 'valide') throw fail('lettrage_invalide', `${ref} : écriture non validée.`, 409);
      if (!l) throw fail('lettrage_invalide', `${ref} : ligne inexistante.`, 404);
      if (l.compte !== compte) throw fail('lettrage_invalide', `${ref} : la ligne est sur le compte ${l.compte}, pas ${compte}.`);
      if (l.lettrage) throw fail('lettrage_invalide', `${ref} : déjà lettrée (${l.lettrage}).`, 409);
      debit += l.debit; credit += l.credit;
      return l;
    });
    if (debit !== credit) throw fail('lettrage_desequilibre', `Lettrage impossible : débit ${formaterMontant(debit, this.devise.decimales)} ≠ crédit ${formaterMontant(credit, this.devise.decimales)}.`);
    const rang = (this.lettrages.get(compte) ?? 0) + 1;
    this.lettrages.set(compte, rang);
    const code = codeLettrage(rang);
    for (const l of cibles) l.lettrage = code;
    return { compte, code, lignes: lignes.length, montant: formaterMontant(debit, this.devise.decimales) };
  }

  delettrer(compte, code) {
    let n = 0;
    for (const e of this.ecritures) for (const l of e.lignes) if (l.compte === compte && l.lettrage === code) { l.lettrage = null; n += 1; }
    if (!n) throw fail('lettrage_inconnu', `Aucune ligne lettrée « ${String(code).slice(0, 10)} » sur ${compte}.`, 404);
    return n;
  }

  // ───────────────────────── états ─────────────────────────
  /** Période d'un état : du/au explicites, sinon les bornes de l'exercice demandé, sinon celles du dernier exercice. */
  periode({ du, au, exercice } = {}) {
    if (du) exigerDate(du, 'Du');
    if (au) exigerDate(au, 'Au');
    if (du && au && au < du) throw fail('periode_invalide', 'La fin de période précède son début.');
    if (du || au) {
      const x = exercice ? this.#exercice(exercice) : (this.#exerciceDe(au ?? du) ?? null);
      return { du: du ?? x?.debut ?? '0000-01-01', au: au ?? x?.fin ?? '9999-12-31', exercice: x?.id ?? null };
    }
    const x = exercice ? this.#exercice(exercice) : this.exercices.at(-1);
    if (!x) return { du: '0000-01-01', au: '9999-12-31', exercice: null };
    return { du: x.debut, au: x.fin, exercice: x.id };
  }

  /** Cumuls débit/crédit par compte sur les écritures validées dont la date est dans [du, au]. */
  #cumuls(du, au) {
    const m = new Map();
    for (const e of this.ecritures) {
      if (e.statut !== 'valide' || e.date < du || e.date > au) continue;
      for (const l of e.lignes) {
        const c = m.get(l.compte) ?? { debit: 0n, credit: 0n };
        c.debit += l.debit; c.credit += l.credit;
        m.set(l.compte, c);
      }
    }
    return m;
  }

  #f(n) { return formaterMontant(n, this.devise.decimales); }

  solde(compte, date) {
    if (!this.comptes.has(compte)) throw fail('compte_inconnu', `Compte inconnu : ${String(compte).slice(0, 20)}.`, 404);
    const p = this.periode(date ? { au: date } : {});
    const c = this.#cumuls(p.du, p.au).get(compte) ?? { debit: 0n, credit: 0n };
    const s = c.debit - c.credit;
    return { compte, du: p.du, au: p.au, debit: this.#f(c.debit), credit: this.#f(c.credit), solde: this.#f(absBig(s)), sens: s > 0n ? 'debit' : s < 0n ? 'credit' : 'nul' };
  }

  grandLivre({ compte, prefixe, ...opts } = {}) {
    const p = this.periode(opts);
    // Report d'ouverture : seulement si la période démarre au milieu d'un exercice. Les écritures d'à-nouveaux portent déjà
    // l'ouverture de l'exercice ; remonter plus loin compterait deux fois les soldes reportés.
    const x = p.exercice ? this.#exercice(p.exercice) : null;
    const ouvertures = x && p.du > x.debut ? this.#cumuls(x.debut, ajouterJours(p.du, -1)) : new Map();
    const lignesParCompte = new Map();
    for (const e of this.ecritures) {
      if (e.statut !== 'valide' || e.date < p.du || e.date > p.au) continue;
      e.lignes.forEach((l, i) => {
        if (compte && l.compte !== compte) return;
        if (prefixe && !l.compte.startsWith(String(prefixe))) return;
        (lignesParCompte.get(l.compte) ?? lignesParCompte.set(l.compte, []).get(l.compte)).push({ e, l, i });
      });
    }
    const numeros = new Set([...lignesParCompte.keys(), ...[...ouvertures.keys()].filter((n) => (!compte || n === compte) && (!prefixe || n.startsWith(String(prefixe))))]);
    const comptes = [...numeros].sort(comparerNumeros).map((n) => {
      const o = ouvertures.get(n) ?? { debit: 0n, credit: 0n };
      let solde = o.debit - o.credit, td = 0n, tc = 0n;
      const lignes = (lignesParCompte.get(n) ?? [])
        .sort((a, b) => (a.e.date === b.e.date ? (a.e.id === b.e.id ? a.i - b.i : a.e.id < b.e.id ? -1 : 1) : a.e.date < b.e.date ? -1 : 1))
        .map(({ e, l, i }) => {
          td += l.debit; tc += l.credit; solde += l.debit - l.credit;
          return { date: e.date, journal: e.journal, numero: e.numero, ref: `${e.id}:${i + 1}`, piece: e.piece, libelle: l.libelle || e.libelle, tiers: l.tiers, debit: this.#f(l.debit), credit: this.#f(l.credit), solde: this.#f(solde), lettrage: l.lettrage };
        });
      return { compte: n, libelle: this.comptes.get(n)?.libelle ?? '', ouverture: this.#f(o.debit - o.credit), lignes, totalDebit: this.#f(td), totalCredit: this.#f(tc), solde: this.#f(solde) };
    });
    return { periode: p, devise: this.devise.code, comptes };
  }

  balance({ prefixe, sansMouvement = false, ...opts } = {}) {
    const p = this.periode(opts);
    const x = p.exercice ? this.#exercice(p.exercice) : null;
    const report = x && p.du > x.debut ? this.#cumuls(x.debut, ajouterJours(p.du, -1)) : new Map();
    const mouv = this.#cumuls(p.du, p.au);
    const numeros = new Set([...report.keys(), ...mouv.keys()]);
    if (sansMouvement) for (const n of this.comptes.keys()) numeros.add(n);
    const lignes = [];
    let T = { rd: 0n, rc: 0n, md: 0n, mc: 0n, sd: 0n, sc: 0n };
    for (const n of [...numeros].filter((n) => !prefixe || n.startsWith(String(prefixe))).sort(comparerNumeros)) {
      const r = report.get(n) ?? { debit: 0n, credit: 0n };
      const m = mouv.get(n) ?? { debit: 0n, credit: 0n };
      const net = r.debit + m.debit - (r.credit + m.credit);
      const sd = net > 0n ? net : 0n, sc = net < 0n ? -net : 0n;
      T = { rd: T.rd + r.debit, rc: T.rc + r.credit, md: T.md + m.debit, mc: T.mc + m.credit, sd: T.sd + sd, sc: T.sc + sc };
      lignes.push({ compte: n, libelle: this.comptes.get(n)?.libelle ?? '', reportDebit: this.#f(r.debit), reportCredit: this.#f(r.credit), debit: this.#f(m.debit), credit: this.#f(m.credit), soldeDebiteur: this.#f(sd), soldeCrediteur: this.#f(sc) });
    }
    return {
      periode: p, devise: this.devise.code, lignes,
      totaux: { reportDebit: this.#f(T.rd), reportCredit: this.#f(T.rc), debit: this.#f(T.md), credit: this.#f(T.mc), soldeDebiteur: this.#f(T.sd), soldeCrediteur: this.#f(T.sc) },
      equilibre: T.rd + T.md === T.rc + T.mc && T.sd === T.sc,
    };
  }

  journal({ journal, ...opts } = {}) {
    if (!journal || !this.journaux.has(journal)) throw fail('journal_inconnu', `Journal inconnu : ${String(journal ?? '').slice(0, 20)}.`, 404);
    const p = this.periode(opts);
    const ecritures = this.lister({ journal, du: p.du, au: p.au, statut: 'valide' });
    let d = 0n, c = 0n;
    for (const e of this.ecritures) if (e.statut === 'valide' && e.journal === journal && e.date >= p.du && e.date <= p.au) for (const l of e.lignes) { d += l.debit; c += l.credit; }
    return { periode: p, journal, ecritures, totalDebit: this.#f(d), totalCredit: this.#f(c) };
  }

  /** Compte de résultat simplifié (SYSCOHADA : 6 charges, 7 produits, 81-87 HAO, 89 impôt sur le résultat). */
  resultat(opts = {}) {
    const p = this.periode(opts);
    const cum = this.#cumuls(p.du, p.au);
    const groupes = { charges: [], produits: [], chargesHao: [], produitsHao: [], impots: [] };
    const totaux = { charges: 0n, produits: 0n, chargesHao: 0n, produitsHao: 0n, impots: 0n };
    for (const n of [...cum.keys()].sort(comparerNumeros)) {
      const nat = this.comptes.get(n)?.nature ?? natureCompte(n);
      if (nat !== 'charge' && nat !== 'produit') continue;
      const c = cum.get(n);
      const montant = nat === 'charge' ? c.debit - c.credit : c.credit - c.debit;
      if (montant === 0n) continue;
      const cle = n[0] === '6' ? 'charges' : n[0] === '7' ? 'produits' : n.startsWith('89') ? 'impots' : nat === 'charge' ? 'chargesHao' : 'produitsHao';
      groupes[cle].push({ compte: n, libelle: this.comptes.get(n)?.libelle ?? '', montant: this.#f(montant) });
      totaux[cle] += montant;
    }
    const exploitation = totaux.produits - totaux.charges;
    const hao = totaux.produitsHao - totaux.chargesHao;
    const avantImpot = exploitation + hao;
    const net = avantImpot - totaux.impots;
    return {
      periode: p, devise: this.devise.code, ...groupes,
      totaux: Object.fromEntries(Object.entries(totaux).map(([k, v]) => [k, this.#f(v)])),
      resultatExploitation: this.#f(exploitation), resultatHao: this.#f(hao), resultatAvantImpot: this.#f(avantImpot),
      resultatNet: this.#f(net), nature: net > 0n ? 'benefice' : net < 0n ? 'perte' : 'nul',
    };
  }

  /**
   * Bilan SIMPLIFIÉ par signe de solde (pas la présentation officielle) : un compte de bilan à solde débiteur va à l'actif,
   * à solde créditeur au passif ; le résultat de la période non encore clôturé est ajouté du côté qui l'équilibre.
   */
  bilan({ au, exercice } = {}) {
    const x = exercice ? this.#exercice(exercice) : au ? this.#exerciceDe(exigerDate(au, 'Au')) : this.exercices.at(-1);
    if (!x) throw fail('exercice_inconnu', 'Aucun exercice : ouvrez-en un d’abord.', 404);
    const fin = au ? exigerDate(au, 'Au') : x.fin;
    if (fin < x.debut || fin > x.fin) throw fail('periode_invalide', `La date ${fin} est hors de l’exercice ${x.id}.`);
    const cum = this.#cumuls(x.debut, fin);
    const actif = [], passif = [];
    let ta = 0n, tp = 0n, gain = 0n;
    for (const n of [...cum.keys()].sort(comparerNumeros)) {
      const c = cum.get(n);
      const net = c.debit - c.credit;
      const nat = this.comptes.get(n)?.nature ?? natureCompte(n);
      if (nat === 'charge' || nat === 'produit') { gain -= net; continue; }
      if (nat !== 'bilan' || net === 0n) continue;
      const ligne = { compte: n, libelle: this.comptes.get(n)?.libelle ?? '', montant: this.#f(absBig(net)) };
      if (net > 0n) { actif.push(ligne); ta += net; } else { passif.push(ligne); tp -= net; }
    }
    if (gain > 0n) { passif.push({ compte: '', libelle: 'Résultat de la période (non clôturé) : bénéfice', montant: this.#f(gain) }); tp += gain; }
    else if (gain < 0n) { actif.push({ compte: '', libelle: 'Résultat de la période (non clôturé) : perte', montant: this.#f(-gain) }); ta += -gain; }
    return { exercice: x.id, au: fin, devise: this.devise.code, actif, passif, totalActif: this.#f(ta), totalPassif: this.#f(tp), equilibre: ta === tp };
  }

  // ───────────────────────── clôture d'exercice ─────────────────────────
  /**
   * Clôture : solde les comptes 6, 7 et 8 vers 131 (bénéfice) ou 139 (perte), clôt l'exercice, ouvre le suivant et y reporte
   * les soldes de bilan par des écritures d'à-nouveaux (journal AN). Toute écriture non validée de l'exercice bloque la clôture.
   */
  cloturerExercice(id, { journal = 'OD', journalAn = 'AN', prochain } = {}) {
    const x = this.#exercice(id);
    if (x.clos) throw fail('exercice_clos', `L’exercice ${x.id} est déjà clos.`, 409);
    const precedent = this.exercices.find((e) => e.fin < x.debut && !e.clos);
    if (precedent) throw fail('exercice_precedent_ouvert', `Clôturez d’abord l’exercice ${precedent.id}.`, 409);
    const brouillons = this.ecritures.filter((e) => e.statut === 'brouillon' && e.date >= x.debut && e.date <= x.fin);
    if (brouillons.length) throw fail('brouillons_en_attente', `Écritures non validées dans l’exercice : ${brouillons.slice(0, 5).map((e) => e.id).join(', ')}${brouillons.length > 5 ? '…' : ''}.`, 409);
    for (const j of [journal, journalAn]) if (!this.journaux.has(j)) throw fail('journal_inconnu', `Journal inconnu : ${j}.`, 404);
    for (const c of ['131', '139']) if (!this.comptes.has(c)) throw fail('compte_inconnu', `Le compte ${c} est nécessaire à la clôture.`, 404);
    if (this.verrou && x.fin <= this.verrou) throw fail('periode_verrouillee', `La période est verrouillée jusqu’au ${this.verrou} : impossible de clôturer.`, 409);
    const debutSuivant = ajouterJours(x.fin, 1);
    const suivant = prochain ?? { debut: debutSuivant, fin: ajouterJours(ajouterAnnees(debutSuivant, 1), -1) };
    exigerDate(suivant.debut, 'Début du prochain exercice'); exigerDate(suivant.fin, 'Fin du prochain exercice');
    if (suivant.debut !== ajouterJours(x.fin, 1)) throw fail('exercice_invalide', 'Le prochain exercice doit commencer le lendemain de la clôture.');
    if (this.exercices.some((e) => e.id !== x.id && suivant.debut <= e.fin && suivant.fin >= e.debut)) throw fail('exercice_chevauche', 'Le prochain exercice chevauche un exercice existant.', 409);

    // 1) écriture de clôture
    const cum = this.#cumuls(x.debut, x.fin);
    const lignes = [];
    let gain = 0n;
    for (const n of [...cum.keys()].sort(comparerNumeros)) {
      const nat = this.comptes.get(n)?.nature ?? natureCompte(n);
      if (nat !== 'charge' && nat !== 'produit') continue;
      const net = cum.get(n).debit - cum.get(n).credit;
      if (net === 0n) continue;
      gain -= net;
      lignes.push(net > 0n ? { compte: n, credit: net } : { compte: n, debit: -net });
    }
    if (gain > 0n) lignes.push({ compte: '131', credit: gain }); else if (gain < 0n) lignes.push({ compte: '139', debit: -gain });
    const sauve = this.#sauvegarde();
    try {
      let cloture = null;
      if (lignes.length) {
        cloture = this.saisir({ journal, date: x.fin, piece: `CLOT-${x.id}`, libelle: `Clôture de l’exercice ${x.id}`, lignes: lignes.map((l) => ({ compte: l.compte, debit: l.debit, credit: l.credit })) });
      }
      // 2) à-nouveaux
      const apres = this.#cumuls(x.debut, x.fin);
      const an = [];
      for (const n of [...apres.keys()].sort(comparerNumeros)) {
        const nat = this.comptes.get(n)?.nature ?? natureCompte(n);
        if (nat !== 'bilan') continue;
        const net = apres.get(n).debit - apres.get(n).credit;
        if (net === 0n) continue;
        an.push(net > 0n ? { compte: n, debit: net } : { compte: n, credit: -net });
      }
      x.clos = true;
      const nx = this.ouvrirExercice({ debut: suivant.debut, fin: suivant.fin, id: prochain?.id });
      let report = null;
      if (an.length) report = this.saisir({ journal: journalAn, date: nx.debut, piece: `AN-${nx.id}`, libelle: `À-nouveaux de l’exercice ${nx.id}`, lignes: an });
      return { exercice: x.id, resultat: this.#f(gain), nature: gain > 0n ? 'benefice' : gain < 0n ? 'perte' : 'nul', ecritureCloture: cloture, prochainExercice: nx, ecritureAnouveaux: report };
    } catch (err) {
      this.#restaurer(sauve);
      throw err;
    }
  }

  #sauvegarde() { return { c: [...this.compteurs], s: this.sequence, ex: this.exercices.map((e) => ({ ...e })), ecr: this.ecritures.length }; }
  #restaurer(s) {
    this.ecritures.length = s.ecr; this.sequence = s.s; this.exercices = s.ex; this.compteurs = new Map(s.c);
  }

  // ───────────────────────── contrôle d'intégrité ─────────────────────────
  verifier() {
    const erreurs = [], avertissements = [];
    let D = 0n, C = 0n;
    const numeros = new Map();
    for (const e of this.ecritures) {
      if (e.statut === 'brouillon') { avertissements.push(`${e.id} : brouillon non validé.`); continue; }
      const d = e.lignes.reduce((s, l) => s + l.debit, 0n), c = e.lignes.reduce((s, l) => s + l.credit, 0n);
      if (d !== c) erreurs.push(`${e.numero} : déséquilibrée.`);
      const x = this.exercices.find((z) => z.id === e.exercice);
      if (!x || e.date < x.debut || e.date > x.fin) erreurs.push(`${e.numero} : date hors de l’exercice ${e.exercice}.`);
      D += d; C += c;
      for (const l of e.lignes) if (!this.comptes.has(l.compte)) erreurs.push(`${e.numero} : compte inconnu ${l.compte}.`);
      const cle = `${e.journal}|${e.exercice}`;
      (numeros.get(cle) ?? numeros.set(cle, []).get(cle)).push(Number(e.numero.slice(-5)));
    }
    for (const [cle, liste] of numeros) {
      liste.sort((a, b) => a - b);
      liste.forEach((n, i) => { if (n !== i + 1) erreurs.push(`${cle} : numérotation discontinue (attendu ${i + 1}, trouvé ${n}).`); });
    }
    if (D !== C) erreurs.push('Total des débits ≠ total des crédits.');
    return { ok: erreurs.length === 0, erreurs, avertissements, ecritures: this.ecritures.length, totalDebit: this.#f(D), totalCredit: this.#f(C) };
  }

  // ───────────────────────── export / import ─────────────────────────
  exporter() {
    const f = (n) => this.#f(n);
    return {
      format: SNAPSHOT_FORMAT, devise: { ...this.devise }, verrou: this.verrou, sequence: this.sequence,
      comptes: [...this.comptes.values()].map((c) => ({ numero: c.numero, libelle: c.libelle })),
      journaux: this.listerJournaux(), exercices: this.listerExercices(),
      compteurs: Object.fromEntries(this.compteurs), lettrages: Object.fromEntries(this.lettrages),
      ecritures: this.ecritures.map((e) => ({ ...e, lignes: e.lignes.map((l) => ({ ...l, debit: f(l.debit), credit: f(l.credit) })) })),
    };
  }

  /** Remplace tout le livre par un export ; l'import est refusé (livre inchangé) si l'intégrité n'est pas parfaite. */
  importer(donnees) {
    const s = typeof donnees === 'string' ? parseJson(donnees) : donnees;
    if (!s || s.format !== SNAPSHOT_FORMAT) throw fail('import_invalide', `Format attendu : ${SNAPSHOT_FORMAT}.`);
    const tmp = new ComptaLib({ devise: s.devise, plan: 'vide', maintenant: this.maintenant });
    try {
      for (const c of s.comptes ?? []) tmp.ajouterCompte(String(c.numero), c.libelle);
      for (const j of s.journaux ?? []) tmp.ajouterJournal(j.code, j.libelle, j.type);
      for (const x of s.exercices ?? []) { tmp.ouvrirExercice({ debut: x.debut, fin: x.fin, id: x.id }); tmp.exercices.find((e) => e.id === x.id).clos = Boolean(x.clos); }
      for (const e of s.ecritures ?? []) {
        if (!/^E\d{6}$/.test(e.id) || !['brouillon', 'valide'].includes(e.statut)) throw fail('import_invalide', 'Écriture mal formée.');
        exigerDate(e.date);
        if (!tmp.journaux.has(e.journal)) throw fail('import_invalide', `Journal inconnu : ${e.journal}.`);
        const lignes = tmp.#lignes(e.lignes.map((l) => ({ compte: l.compte, debit: l.debit, credit: l.credit, libelle: l.libelle, tiers: l.tiers })));
        e.lignes.forEach((l, i) => { lignes[i].lettrage = l.lettrage ?? null; });
        tmp.ecritures.push({ id: e.id, numero: e.numero ?? null, journal: e.journal, date: e.date, piece: String(e.piece ?? ''), libelle: texte(e.libelle, 'Libellé', 200), statut: e.statut, exercice: e.exercice ?? null, lignes, extourneDe: e.extourneDe ?? null, extourneePar: e.extourneePar ?? null, creeLe: String(e.creeLe ?? ''), valideLe: e.valideLe ?? null });
        if (e.statut === 'valide' && !(/^[A-Z][A-Z0-9]{1,7}-[A-Za-z0-9_-]{1,20}-\d{5}$/.test(e.numero ?? ''))) throw fail('import_invalide', `Numéro d’écriture invalide : ${e.id}.`);
      }
      tmp.compteurs = new Map(Object.entries(s.compteurs ?? {}).map(([k, v]) => [k, Number(v)]));
      tmp.lettrages = new Map(Object.entries(s.lettrages ?? {}).map(([k, v]) => [k, Number(v)]));
      tmp.sequence = Number(s.sequence ?? tmp.ecritures.length);
      tmp.verrou = s.verrou ?? null;
      const v = tmp.verifier();
      if (!v.ok) throw fail('import_incoherent', `Import refusé : ${v.erreurs.slice(0, 3).join(' ; ')}`);
    } catch (err) {
      if (err.code) throw err;
      throw fail('import_invalide', `Import impossible : ${err.message}`);
    }
    this.devise = tmp.devise; this.comptes = tmp.comptes; this.journaux = tmp.journaux; this.exercices = tmp.exercices;
    this.ecritures = tmp.ecritures; this.compteurs = tmp.compteurs; this.lettrages = tmp.lettrages; this.sequence = tmp.sequence; this.verrou = tmp.verrou;
    return this.etat();
  }

  // ───────────────────────── CSV ─────────────────────────
  /** Export CSV (séparateur « ; », fin de ligne CRLF, valeurs protégées contre l'injection de formules). */
  exporterCsv(type, opts = {}) {
    const lignes = [];
    if (type === 'journal') {
      lignes.push(['Date', 'Journal', 'Numéro', 'Pièce', 'Compte', 'Libellé', 'Tiers', 'Débit', 'Crédit', 'Lettrage']);
      const p = this.periode(opts);
      for (const e of this.lister({ ...(opts.journal ? { journal: opts.journal } : {}), du: p.du, au: p.au, statut: 'valide' }))
        for (const l of e.lignes) lignes.push([e.date, e.journal, e.numero, e.piece, l.compte, l.libelle || e.libelle, l.tiers, l.debit, l.credit, l.lettrage ?? '']);
    } else if (type === 'balance') {
      lignes.push(['Compte', 'Libellé', 'Report débit', 'Report crédit', 'Débit', 'Crédit', 'Solde débiteur', 'Solde créditeur']);
      for (const l of this.balance(opts).lignes) lignes.push([l.compte, l.libelle, l.reportDebit, l.reportCredit, l.debit, l.credit, l.soldeDebiteur, l.soldeCrediteur]);
    } else if (type === 'grand-livre') {
      lignes.push(['Compte', 'Date', 'Journal', 'Numéro', 'Pièce', 'Libellé', 'Débit', 'Crédit', 'Solde', 'Lettrage']);
      for (const c of this.grandLivre(opts).comptes) for (const l of c.lignes) lignes.push([c.compte, l.date, l.journal, l.numero, l.piece, l.libelle, l.debit, l.credit, l.solde, l.lettrage ?? '']);
    } else throw fail('argument_invalide', 'Type d’export : journal, balance ou grand-livre.');
    return `${lignes.map((l) => l.map(celluleCsv).join(';')).join('\r\n')}\r\n`;
  }

  // ───────────────────────── vue ─────────────────────────
  #vue(e) {
    let d = 0n, c = 0n;
    for (const l of e.lignes) { d += l.debit; c += l.credit; }
    return {
      id: e.id, numero: e.numero, journal: e.journal, date: e.date, piece: e.piece, libelle: e.libelle, statut: e.statut, exercice: e.exercice,
      lignes: e.lignes.map((l, i) => ({ n: i + 1, compte: l.compte, libelle: l.libelle, tiers: l.tiers, debit: this.#f(l.debit), credit: this.#f(l.credit), lettrage: l.lettrage })),
      totalDebit: this.#f(d), totalCredit: this.#f(c), equilibree: d === c,
      extourneDe: e.extourneDe, extourneePar: e.extourneePar, creeLe: e.creeLe, valideLe: e.valideLe,
    };
  }
}

const vide = (v) => v === undefined || v === null || v === '';
/** Ordre des comptes : 4, 40, 401, 4011… (comparaison sur 10 chiffres complétés par des zéros, puis par longueur). */
const comparerNumeros = (a, b) => {
  const pa = a.padEnd(10, '0'), pb = b.padEnd(10, '0');
  return pa < pb ? -1 : pa > pb ? 1 : a.length - b.length;
};
const comparerComptes = (a, b) => comparerNumeros(a.numero, b.numero);

function codeLettrage(rang) {
  let n = rang, s = '';
  while (n > 0) { n -= 1; s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26); }
  return s;
}

function celluleCsv(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; // une cellule qui commence par = + - @ serait lue comme une formule
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function parseJson(t) { try { return JSON.parse(t); } catch { throw fail('import_invalide', 'JSON invalide.'); } }
