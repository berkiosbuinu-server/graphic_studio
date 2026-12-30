# comptaLib — comptabilité en partie double pour BERKIOS

Bibliothèque **native** (module du Bridge, comme KPartage) : 37 commandes `compta-*`, aucune dépendance, aucun accès disque ni réseau. Le livre vit en mémoire ; `compta-exporter` / `compta-importer` assurent la sauvegarde.

## Ce qu'elle fait
- **Plan comptable** : extrait *simplifié* inspiré du SYSCOHADA révisé (≈ 55 comptes courants : capital, immobilisations, tiers, trésorerie, charges, produits, paie, TVA), extensible ; plan vide possible.
- **Écritures en partie double** : équilibre exact contrôlé, brouillons, **validation avec numérotation continue** par journal et exercice (`VTE-2026-00001`), **immuabilité** (correction par extourne), période verrouillable, exercices clos.
- **États** : grand livre, balance à 8 colonnes, journal, solde, compte de résultat (exploitation, HAO, impôt), bilan simplifié, contrôle d'intégrité.
- **Clôture d'exercice** : solde des classes 6, 7, 8 vers 131/139, ouverture de l'exercice suivant, à-nouveaux.
- **Lettrage** des lignes d'un compte.
- **Outils** : TVA (depuis HT ou TTC), plans d'amortissement linéaire et dégressif (30/360), générateurs d'écritures de **facture/avoir**, **règlement**, **paie** (bulletins de l'exemple « paie enseignants » reconnus) et **dotation**.
- **Exports** : sauvegarde JSON, CSV `;` (journal, balance, grand livre) protégé contre l'injection de formule.

## Principes
- **Aucun flottant dans un montant** : entiers `BigInt` en unités mineures, arrondi « demi supérieur » une seule fois par calcul, jusqu'à 15 chiffres d'unités (testé à 999 999 999 999 999,99).
- **Devise configurable** (`{ code, decimales }`, défaut `CDF`/2 ; `XOF`/0 fonctionne).
- **Déterministe** : l'horloge est injectable (`maintenant`) ; les états ne lisent que les écritures validées.

## Utilisation (Node ≥ 22)
```js
import { comptalib, ecritureFacture, ecritureReglement } from './src/index.mjs';

const livre = comptalib.creer({ exercice: { debut: '2026-01-01', fin: '2026-12-31' } });
livre.saisir(ecritureFacture({ sens: 'vente', date: '2026-03-01', ht: '1000', tauxTva: 16, tiers: 'ACME', piece: 'F1' }));
livre.saisir(ecritureReglement({ sens: 'encaissement', date: '2026-03-15', montant: '1160' }));
livre.balance().equilibre;      // true
livre.resultat().resultatNet;   // "1000.00"
livre.cloturerExercice('2026'); // 131 ← 1000.00, exercice 2027 ouvert avec à-nouveaux
```
Via le Bridge : `executeComptaCommand(livre, 'compta-solde', ['521'])` → `{ value }`. Liste complète : [`COMMANDES.md`](COMMANDES.md).

## Limites assumées
- Le plan SYSCOHADA est un **extrait** à faire valider par un expert-comptable ; ce n'est ni le plan officiel complet, ni une liasse fiscale. Le bilan est présenté **par signe de solde** (pas la présentation officielle : amortissements non rapprochés des immobilisations).
- Pas de multi-devises, pas de comptabilité analytique (classe 9), pas de rapprochement bancaire, pas d'affectation automatique du résultat (131/139 → 12x : à passer en écriture d'OD).
- L'amortissement dégressif exige un coefficient fourni par l'utilisateur ; la bascule au linéaire suit la règle usuelle (max des deux).
- Le compte INPP est crédité sur 431 par défaut (option `compteInpp` pour le séparer) ; l'impôt sur salaires va au 447 : à adapter à votre plan.
- **Non branché au Bridge** : aucun adaptateur `bridge/comptalib-commands.mjs`, aucune entrée dans le registre des commandes système. Modèle à suivre : `bridge/kpartage-commands.mjs`.

## Développement
```
npm test                          # 33 tests (node:test)
node scripts/generate-manifest.mjs   # comptalib.manifest.json (--check pour vérifier)
node scripts/generate-docs.mjs       # COMMANDES.md (--check pour vérifier)
```
