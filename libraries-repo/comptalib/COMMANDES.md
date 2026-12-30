# Commandes comptaLib

37 commandes natives exécutées par le Bridge (domaine `compta`). Fichier **généré** par `node scripts/generate-docs.mjs` depuis `src/commands.mjs`. Un paramètre suffixé `?` est facultatif. Les paramètres JSON (`ecriture`, `options`, `filtre`, `lignes`, `donnees`) acceptent un objet ou son texte JSON.

Permissions à accorder explicitement : `compta.read`, `compta.write`, `compta.manage`.
Les générateurs (`compta-*-generer`) ne font que **proposer** une écriture (permission `compta.read`) ; elle n'entre dans le livre que lorsqu'on la passe à `compta-ecriture-saisir`.

## Livre

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `compta-version` | — | `string` | `compta.read` | Retourne la version de comptaLib |
| `compta-etat` | — | `object` | `compta.read` | Résume le livre : devise, nombre de comptes, exercices, écritures, brouillons |
| `compta-initialiser` | `options?` | `object` | `compta.manage` | Remet le livre à zéro (options : devise, plan « syscohada » ou « vide », exercice) |

## Plan comptable

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `compta-compte-ajouter` | `numero`, `libelle` | `object` | `compta.write` | Ajoute un compte au plan comptable |
| `compta-compte-lire` | `numero` | `object` | `compta.read` | Lit un compte (libellé, classe, nature) |
| `compta-comptes-lister` | `prefixe?` | `object[]` | `compta.read` | Liste les comptes, éventuellement par préfixe (ex. « 4 », « 40 ») |
| `compta-compte-supprimer` | `numero` | `boolean` | `compta.manage` | Supprime un compte jamais utilisé |

## Journaux

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `compta-journal-ajouter` | `code`, `libelle`, `type?` | `object` | `compta.manage` | Ajoute un journal (type : achats, ventes, banque, caisse, paie, od, an) |
| `compta-journaux-lister` | — | `object[]` | `compta.read` | Liste les journaux |

## Exercices et clôture

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `compta-exercice-ouvrir` | `debut`, `fin`, `id?` | `object` | `compta.manage` | Ouvre un exercice comptable (début, fin, identifiant facultatif) |
| `compta-exercices-lister` | — | `object[]` | `compta.read` | Liste les exercices et leur état (clos ou non) |
| `compta-periode-verrouiller` | `date` | `string` | `compta.manage` | Interdit toute saisie jusqu’à une date (incluse) ; ne recule jamais |
| `compta-exercice-cloturer` | `exercice`, `options?` | `object` | `compta.manage` | Clôture un exercice : solde 6/7/8 vers 131/139, ouvre le suivant, reporte les soldes (à-nouveaux) |

## Écritures

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `compta-ecriture-saisir` | `ecriture` | `object` | `compta.write` | Saisit une écriture en partie double (validée, ou brouillon avec brouillon:true) |
| `compta-ecriture-valider` | `id` | `object` | `compta.write` | Valide un brouillon : contrôle l’équilibre et attribue le numéro |
| `compta-ecriture-supprimer` | `id` | `boolean` | `compta.write` | Supprime un brouillon (une écriture validée s’extourne) |
| `compta-ecriture-lire` | `id` | `object` | `compta.read` | Lit une écriture par son identifiant |
| `compta-ecritures-lister` | `filtre?` | `object[]` | `compta.read` | Liste les écritures (filtre : journal, du, au, statut, compte, exercice, limite) |
| `compta-ecriture-extourner` | `id`, `options?` | `object` | `compta.write` | Annule une écriture validée par l’écriture inverse (options : date, libelle) |

## Lettrage

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `compta-lettrer` | `compte`, `lignes` | `object` | `compta.write` | Lettre des lignes d’un compte (références E000001:1) dont le débit égale le crédit |
| `compta-delettrer` | `compte`, `code` | `integer` | `compta.write` | Annule un lettrage (compte, code) |

## États

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `compta-grand-livre` | `options?` | `object` | `compta.read` | Grand livre (options : compte, prefixe, du, au, exercice) |
| `compta-balance` | `options?` | `object` | `compta.read` | Balance générale à 8 colonnes (options : prefixe, du, au, exercice, sansMouvement) |
| `compta-journal-lire` | `journal`, `options?` | `object` | `compta.read` | Journal d’une période avec totaux (options : du, au, exercice) |
| `compta-solde` | `compte`, `date?` | `object` | `compta.read` | Solde d’un compte à une date (sens et montant) |
| `compta-resultat` | `options?` | `object` | `compta.read` | Compte de résultat simplifié : charges, produits, HAO, impôt, résultat net |
| `compta-bilan` | `options?` | `object` | `compta.read` | Bilan simplifié par signe de solde (options : au, exercice) |
| `compta-verifier` | — | `object` | `compta.read` | Contrôle d’intégrité : équilibre, numérotation continue, comptes et exercices valides |

## Calculs et générateurs d’écritures

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `compta-tva-calculer` | `montant`, `taux`, `base?` | `object` | `compta.read` | Calcule HT, TVA et TTC depuis un montant HT (base « ht ») ou TTC (base « ttc ») |
| `compta-amortissement-plan` | `options` | `object` | `compta.read` | Plan d’amortissement linéaire ou dégressif (30/360, prorata la 1re année) |
| `compta-facture-generer` | `options` | `object` | `compta.read` | Prépare l’écriture d’une facture ou d’un avoir (vente/achat) ; à passer avec compta-ecriture-saisir |
| `compta-reglement-generer` | `options` | `object` | `compta.read` | Prépare l’écriture d’un encaissement client ou d’un paiement fournisseur |
| `compta-paie-generer` | `options` | `object` | `compta.read` | Prépare l’écriture de paie depuis un ou plusieurs bulletins (brut, cotisations, impôt, retenues, net) |
| `compta-dotation-generer` | `options` | `object` | `compta.read` | Prépare l’écriture d’une dotation aux amortissements |

## Sauvegarde et exports

| Commande | Paramètres | Retour | Permission | Description |
|---|---|---|---|---|
| `compta-exporter` | — | `object` | `compta.read` | Exporte tout le livre en JSON (sauvegarde) |
| `compta-importer` | `donnees` | `object` | `compta.manage` | Remplace le livre par un export ; refusé si l’intégrité n’est pas parfaite |
| `compta-export-csv` | `type`, `options?` | `string` | `compta.read` | Exporte en CSV « ; » : journal, balance ou grand-livre |

## Formes des paramètres

- **Écriture** : `{ journal, date, libelle, piece?, brouillon?, lignes: [{ compte, debit | credit, libelle?, tiers? }] }`. Dates `AAAA-MM-JJ`, montants en texte ou nombre (« 1234.50 », « 1234,50 »). Chaque ligne porte soit un débit, soit un crédit, strictement positif.
- **Options de période** (états) : `{ du?, au?, exercice? }`. Sans option : le dernier exercice. Une période commençant au milieu d'un exercice reprend le report depuis le début de l'exercice.
- **Facture** : `{ sens: 'vente'|'achat', date, ht, tauxTva?, tiers?, piece?, avoir?, compteTiers?, compteHt?, compteTva?, journal? }`.
- **Règlement** : `{ sens: 'encaissement'|'decaissement', date, montant, tiers?, piece?, compteTresorerie?, compteTiers?, journal? }`.
- **Paie** : un bulletin `{ date, brut, cotisation_salariale | cotisationSalariale, impot, retenues, net, cotisation_patronale | cotisationPatronale, inpp, periode?, compteInpp? }` (les champs des bulletins de l'exemple « paie enseignants » sont reconnus tels quels) ou `{ date, bulletins: [...] }` pour une écriture agrégée. Contrôle : brut = cotisation salariale + impôt + retenues + net.
- **Amortissement** : `{ valeur, dureeAnnees, miseEnService, valeurResiduelle?, methode?: 'lineaire'|'degressif', coefficient? }`. Le coefficient dégressif est **obligatoire** (il dépend de la règle fiscale applicable). Calcul en jours 30/360, prorata temporis la première année.
- **Lettrage** : références de lignes `E000001:2` (identifiant d'écriture : numéro de ligne à partir de 1), fournies par `compta-grand-livre` (champ `ref`).
- **Clôture** : options `{ journal?: 'OD', journalAn?: 'AN', prochain?: { debut, fin, id? } }`.

## Codes d'erreur stables

`argument_invalide`, `argument_manquant`, `montant_invalide`, `montant_trop_grand`, `taux_invalide`, `date_invalide`, `compte_invalide`, `compte_inconnu`, `compte_existant`, `compte_utilise`, `journal_invalide`, `journal_inconnu`, `journal_existant`, `ecriture_invalide`, `ligne_invalide`, `ecriture_desequilibree`, `ecriture_validee`, `ecriture_inconnue`, `deja_extournee`, `etat_invalide`, `hors_exercice`, `exercice_clos`, `exercice_inconnu`, `exercice_existant`, `exercice_chevauche`, `exercice_invalide`, `exercice_precedent_ouvert`, `brouillons_en_attente`, `periode_verrouillee`, `verrou_recul`, `lettrage_invalide`, `lettrage_desequilibre`, `lettrage_inconnu`, `paie_desequilibree`, `paie_incomplete`, `import_invalide`, `import_incoherent`, `command_unavailable`, `invalid_arguments`.

## Où est conservé l'état

comptaLib garde le livre **en mémoire** et n'écrit aucun fichier. La persistance est à la charge de l'appelant : `compta-exporter` produit une sauvegarde JSON, `compta-importer` la restaure (refus complet si l'intégrité n'est pas parfaite).
