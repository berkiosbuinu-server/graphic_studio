# Application — Suivi de stock (composant DataTable)

`suivi-stock-datatable.berkios.json` : une application de gestion de stock dont le **tableau de données (DataTable)** est entièrement rempli et piloté par le code BERKIOS. Une interface, 30 composants, cellules modifiables (double-clic), aucune bibliothèque.

## Ce que l'application montre
- **Colonnes typées** déclarées par le code : `dt-colonnes "stock" "ref:Référence, prix:>Prix:monnaie:EUR, stock:>Stock:nombre:0, etat:Niveau:badge, maj:Mis à jour:date"`.
- **Remplissage par code** : JSON (`dt-remplir`), ligne à ligne (`dt-ajouter`), et 200 articles tirés au hasard par une boucle (`repeter 200 article_hasard`) avec l'indicateur de chargement (`dt-chargement`).
- **Formulaire d'ajout** validé (`obligatoire`, `est-nombre`, `verifier`) : la nouvelle ligne est ajoutée puis sélectionnée.
- **Modification d'une cellule** : « ＋10 au stock » lit la sélection (`dt-selection`, `dt-valeur`), recalcule le niveau et réécrit les cellules (`dt-modifier`).
- **Filtres** (`dt-filtrer`, `dt-filtres-effacer`), **sélection multiple** et suppression (`dt-supprimer-selection`).
- **Totaux** : pied de tableau (`dt-pied`) et cartes du haut calculées par le tableau (`dt-compter`, `dt-calculer … total`).
- **Export CSV** (`dt-exporter` + `telecharger`).
- **Événements** : `quand changement` / `quand clic` du tableau mettent à jour la ligne « Sélection : … » sous le tableau.

Côté utilisateur, le tableau offre sans code supplémentaire : tri au clic sur un titre, recherche (sans accents ni casse), pagination avec taille de page, sélection par cases, lignes alternées, en-tête fixe, badges colorés, valeurs formatées (€, dates JJ/MM/AAAA).

## Utilisation
**Fichier → Importer** dans le Studio, puis **Aperçu**. Régénération du fichier : `node scripts/build-datatable-example.mjs`.

## Pièges rencontrés (à connaître)
- Une comparaison est **numérique** seulement si le nombre de droite est écrit **sans guillemets** : `si "$q" <= 5` (et non `<= "5"`, qui compare du texte).
- Dans les commandes `dt-*`, les noms de colonnes et mots-clés (`stock`, `croissant`, `somme`…) sont lus tels quels, même si un composant porte le même nom ; une valeur variable s'écrit `$variable` ou `{Composant}`.

## Limites (non masquées)
- Testé par simulation (`studio/tests/example-datatable.test.ts`, 8 tests : démarrage, formulaire, +10, filtres, suppression, export, 200 articles au hasard) et rendu HTML vérifié dans Chromium ; **le Studio complet n'a pas pu être lancé dans l'environnement de création** (dépendances non installées) : les clics, la saisie dans la barre de recherche et la mise en page dans le Studio sont à valider à l'écran.
- Le DataTable fonctionne dans le Studio. L'export **site web** le publie (lecture, tri, recherche) mais, un site statique n'exécutant pas le code, cette application — remplie par code — y serait **vide** (avertissement). L'application **Flutter** générée utilise un widget natif **non compilé ici** : à valider par `flutter analyze` et sur appareil.
