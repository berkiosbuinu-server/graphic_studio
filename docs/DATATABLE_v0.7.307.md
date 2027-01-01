# DataTable — tableau de données moderne, rempli par le code (v0.7.307)

Composant **Données & tableaux › Tableau de données** (`type: "datatable"`, id catalogue `data.datatable.moderne`). Contrairement au composant « Tableau » (lié à un modèle de données ou à des lignes fixes), le DataTable est conçu pour être **rempli et piloté par le code BERKIOS** : colonnes typées, lignes ajoutées/modifiées/supprimées, tri, recherche, filtres, pagination, sélection, totaux, export.

Exemple complet : `examples/berkios-code/1.3/donnees/` (Suivi de stock). Moteur : `studio/src/model/datatable.ts` (module pur, sans DOM). Tests : `studio/tests/datatable*.test.ts`, `example-datatable.test.ts`.

## Colonnes
`dt-colonnes "Table" "clé:Libellé:type[:option], …"` — séparées par des virgules ou des lignes (ou un tableau JSON).

| Type | Mots acceptés | Affichage |
|---|---|---|
| texte | `texte`, `text` | tel quel |
| nombre | `nombre`, `entier`, `number` | séparateurs de milliers ; option = décimales (`stock:Stock:nombre:0`) |
| monnaie | `monnaie`, `devise`, `prix` | `1 234,50 €` ; option = devise ISO (`prix:Prix:monnaie:XOF:0`) |
| pourcentage | `pourcentage`, `percent` | `12,5 %` |
| date | `date` | AAAA-MM-JJ ou JJ/MM/AAAA en entrée, JJ/MM/AAAA affiché |
| booleen | `booleen`, `oui/non` | pastille ✓ |
| badge | `badge`, `statut` | pastille colorée (couleur automatique : Payé/En stock = vert, En attente/Stock faible = orange, Annulé/Rupture = rouge) |
| progression | `progression`, `barre` | barre 0–100 % |

Un `>` / `<` / `=` devant le libellé aligne à droite / gauche / centré. En JSON, une colonne accepte aussi `width`, `sortable`, `decimals`, `currency`, `hidden` et `badges` (`{"Ouvert":"vert","Clos":"gris"}`). Les valeurs sont **converties selon le type** (`"12,5"` → 12.5, `"non"` → faux) ; une valeur impossible à convertir arrête le script avec un message clair, sans modifier le tableau.

## Commandes (catégorie « Tableau de données », 32)
Chaque commande a un alias anglais `datatable-…`. Le 1er argument est toujours le composant.

| Besoin | Commandes |
|---|---|
| Structure | `dt-colonnes`, `dt-colonne-visible` |
| Remplir | `dt-remplir` (JSON : objets ou listes), `dt-importer-csv`, `dt-ajouter`, `dt-ajouter-objet`, `dt-vider` |
| Modifier | `dt-modifier`, `dt-supprimer`, `dt-supprimer-selection` |
| Vue | `dt-trier`, `dt-tri-effacer`, `dt-chercher`, `dt-filtrer`, `dt-filtres-effacer`, `dt-page`, `dt-taille-page` |
| Sélection | `dt-selectionner`, `dt-selection`, `dt-selection-valeur` |
| Lire | `dt-ligne` (JSON), `dt-valeur`, `dt-derniere-ligne`, `dt-compter`, `dt-calculer`, `dt-page-info`, `dt-exporter` |
| Apparence | `dt-option` (rayures, survol, recherche, entete-fixe, numeros, edition, redimensionnement, densite, selection, message-vide, langue), `dt-chargement`, `dt-pied`, `dt-largeur` |
| Modification par l'utilisateur | `dt-derniere-modification` (valeur, avant, ligne, colonne, json) |

Syntaxe complète et rôle de chacune : `formation/08-cent-nouvelles-commandes.md` (section « Tableau de données »).

### Exemple
```text
quand chargement
  dt-colonnes "ventes" "produit:Produit, qte:>Qté:nombre:0, prix:>Prix:monnaie:EUR, statut:Statut:badge"
  dt-remplir "ventes" '[{"produit":"Stylo","qte":10,"prix":1.5,"statut":"Payé"},{"produit":"Cahier","qte":4,"prix":3,"statut":"En attente"}]'
  dt-ajouter "ventes" "Gomme" 7 "0,8" "Payé"
  dt-trier "ventes" prix decroissant
  dt-pied "ventes" qte somme
  dt-calculer "ventes" "$total" qte somme
  set "Résumé" "{$total} unités"

quand changement
  dt-selection-valeur "ventes" produit "$p"
  set "Détail" "Sélection : {$p}"
```

### Règles d'arguments
- Noms de colonnes, mots-clés et valeurs sont lus **tels quels** ; une valeur variable s'écrit `$variable` ou `{Composant}`. Une vraie colonne (ou une vraie ligne) l'emporte toujours sur un composant du même nom ; si le texte n'est ni une colonne ni une ligne mais le nom d'un composant, sa valeur est utilisée : `dt-trier "T" "Choix colonne"` avec une liste déroulante fonctionne.
- `dt-remplir` et `dt-importer-csv` lisent leur texte **sans interpréter les accolades** ; une `$variable` ou un composant contenant le JSON/CSV peut le fournir.
- Une ligne se désigne par son identifiant (`r3`, ou celui fourni dans l'objet : `"id":"A-001"`) ou sa position dans l'ordre d'ajout (`#3`). Une colonne se désigne par sa clé, son libellé ou son numéro.

## Événements
`quand clic` : clic (ou Entrée/Espace) sur une ligne. `quand changement` : la sélection a changé (clic sur une ligne, case, « tout sélectionner ») **ou** l'utilisateur a modifié une cellule (voir ci-dessous) ; `dt-derniere-modification` distingue les deux (vide pour un simple changement de sélection). Pour savoir quelle ligne est visée, activez la **sélection** (propriété « Sélection des lignes » ou `dt-option "T" selection simple|multiple`) puis lisez `dt-selection` / `dt-selection-valeur`. Les modifications faites par le code ne déclenchent pas d'événement (pas de boucle).

## Propriétés (panneau « Tableau de données »)
Colonnes, données initiales (JSON ou CSV), sélection (aucune / une ligne / plusieurs), densité, lignes par page (0 = tout), barre de recherche, lignes alternées, en-tête fixe, numéros de lignes, message si vide, **cellules modifiables**, **colonnes redimensionnables**. Les données et colonnes de départ sont remplacées par celles du code.

## Édition des cellules et redimensionnement des colonnes
- **Édition** (propriété « Cellules modifiables » ou `dt-option "T" edition vrai`) : double-clic sur une cellule (ou F2 sur une ligne ; double toucher sur Flutter) ouvre un champ de saisie. Entrée valide, Échap annule, Tab valide et passe à la cellule modifiable suivante. La valeur est convertie selon le type de la colonne ; si elle est invalide, un message s'affiche et la cellule reste en édition. Les cases booléennes se basculent d'un clic. Une colonne déclarée `"readonly": true` (JSON) n'est pas modifiable à la main (le code peut toujours la modifier).
- **Redimensionnement** (actif par défaut ; `dt-option "T" redimensionnement faux` pour le couper) : glisser le bord droit d'un en-tête ; double-clic = largeur automatique. `dt-largeur "T" colonne 180|auto` fait la même chose par code (48 à 1200 px).
- **Après une modification** `quand changement` est déclenché ; `dt-derniere-modification "T" "$v"` lit la nouvelle valeur, `… "$a" avant` l'ancienne, `ligne`, `colonne`, ou `json`.

## Export site web et application Flutter
- **Site web** : le moteur Site publie le tableau avec **toutes ses lignes dans le HTML** (lisible sans JavaScript, indexable), puis un petit script `datatable.js` (le même moteur que le Studio, généré par `scripts/generate-site-datatable.mjs`) ajoute recherche, tri, pagination et sélection. Pas d'édition sur le site. Un site statique n'exécute pas le code BERKIOS : un tableau rempli seulement par code est publié **vide** (avertissement) ; renseignez colonnes et données initiales pour qu'il soit publié plein.
- **Flutter** : widget natif (en-tête triable, recherche, pages, sélection, badges, progression, pied de totaux, édition par double toucher, redimensionnement par glissement) et moteur `bridge/runtime/berkios_datatable.dart` (port en Dart du moteur du Studio) ; les 32 commandes `dt-*` sont exécutées par l'interpréteur Dart. **Non compilé ici** (pas de SDK Flutter dans l'environnement de création) : tests structurels seulement, à valider par `flutter analyze` et un essai sur appareil.

## Accessibilité
Tableau sémantique (`th scope`, `aria-sort`, `aria-selected`, `aria-rowcount`), boutons de tri focalisables, lignes accessibles au clavier (Tab, Entrée/Espace), zone défilante focalisable, `aria-live` sur le résumé de pagination, mouvement réduit respecté.

## Limites
- 100 colonnes et 100 000 lignes au plus ; les 20 000 lignes se trient, se filtrent et se paginent en moins de 4 s (test).
- Studio (édition, aperçu, mode Application) : oui. Export site web : oui (lecture, tri, recherche, pages ; pas d'édition ni de code). Application Flutter : widget natif, non compilé ici.
- L'écart de rendu Flutter/Studio est possible : formats de nombre et de date réimplémentés sans la bibliothèque Intl (fr-FR et en-US seulement), tri « naturel » approché.
- Le redimensionnement ajuste une colonne à la fois ; les largeurs ne sont pas enregistrées dans le projet (elles viennent de `dt-colonnes` en JSON ou de `dt-largeur`).
