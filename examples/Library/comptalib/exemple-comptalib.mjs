import { comptalib, ecritureFacture, ecritureReglement } from '../../../libraries-repo/comptalib/src/index.mjs';

const livre = comptalib.creer({ exercice: { debut: '2026-01-01', fin: '2026-12-31' } });
livre.saisir(ecritureFacture({ sens: 'vente', date: '2026-03-01', ht: '1000', tauxTva: 16, tiers: 'ACME', piece: 'F1' }));
livre.saisir(ecritureReglement({ sens: 'encaissement', date: '2026-03-15', montant: '1160' }));
console.log('Balance équilibrée :', livre.balance().equilibre);
console.log('Résultat net :', livre.resultat().resultatNet);
