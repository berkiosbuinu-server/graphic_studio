# Excel BERKIOS — plan de performance et critères d'acceptation

## État initial constaté

Le runtime `excel_engine/src/formula-runtime.mjs` construit une instance `Calculation` à chaque `recalculateWorkbook()`, indexe les formules, analyse les dépendances puis parcourt les formules. `standalone-runtime.mjs` appelle actuellement ce recalcul complet après chaque `writeCell`. Les fonctions conditionnelles et de recherche sont présentes dans le registre partagé, mais aucune API de recalcul incrémental persistante ni cache de plage réutilisé entre recalculs n'est exposé par le runtime autonome.

Ce dossier ne doit pas prétendre que le seuil de 2 secondes est déjà atteint. Exécuter le benchmark sur la machine cible avant et après chaque optimisation.

## Benchmark reproductible

Depuis `excel_engine/` :

```bash
npm test
node scripts/benchmark-calculation.mjs
EXCEL_ROWS=100000 EXCEL_FORMULAS=20000 node --max-old-space-size=8192 scripts/benchmark-calculation.mjs
```

Le scénario crée 100 000 lignes de données et deux formules par résultat (SUMIF + VLOOKUP). Le benchmark affiche le temps, le delta mémoire, les diagnostics et un échantillon des résultats. Le test maximal est volontairement paramétrable, car le moteur initial peut dépasser le délai et consommer beaucoup de mémoire.

## Cible de sortie

- 100 000 lignes de données sans plafond applicatif arbitraire de 10 000.
- 20 000 formules SUMIF/VLOOKUP recalculées en moins de 2 000 ms sur une machine de référence à documenter.
- Après la modification d'une cellule, recalcul limité aux formules dépendantes, avec gestion correcte des dépendances inter-feuilles et circulaires.
- Chargement et sauvegarde SQLite par lots, sans matérialiser tout le classeur en objets JS lorsque la feuille est volumineuse.
- Le calcul lourd est exécuté dans un Worker (Node worker_threads ou Web Worker selon l'hôte) ; la communication UI ne bloque pas.
- Équivalence fonctionnelle vérifiée par les tests de conformité et les classeurs pilotes.

## Ordre d'implémentation

1. **Mesurer** : exécuter le benchmark ci-dessus sur 10k, puis 100k/20k. Garder les résultats comme artefacts CI.
2. **Indexation des données** : créer un cache de plage au niveau d'une session de calcul; normaliser les critères Excel une fois; construire des index de colonnes réutilisables pour SUMIF/COUNTIF/VLOOKUP. Invalider uniquement les plages intersectant une écriture.
3. **Dépendances** : maintenir un graphe inversé cellule → formules dépendantes. `writeCell` marque la cellule comme modifiée et invalide uniquement la fermeture transitive des dépendants. Prévoir les formules volatiles (NOW/TODAY/RAND), les noms définis, les plages entières et les références externes.
4. **Exécution asynchrone** : isoler la session de calcul dans un worker, messages `calculate`, `update`, `cancel`, `progress`, `result`, avec identifiants de révision pour ignorer les résultats périmés.
5. **SQLite** : table cellules par (classeur, feuille, ligne, colonne), index adaptés, lecture/écriture en transactions et par lots configurables; conserver les styles/métadonnées séparément. Les formules ne doivent pas être chargées en une unique requête gigantesque.
6. **Fonctions** : prioriser les fonctions réellement présentes dans les classeurs pilotes. Étendre finance, statistiques, jours ouvrés, ROW/COLUMN, TRANSPOSE/MMULT, trigonométrie puis LET/FILTER/SORT/UNIQUE avec règles de déversement et erreurs de collision.
7. **Conformité** : tester modification d'une cellule source, plages multi-feuilles, lignes/colonnes entières, valeurs vides/erreurs, critères avec jokers, dates, cellules déversées, références circulaires et cache invalidé.

## Fonctions prioritaires et prudence

Le registre partagé `src/function-registry.mjs` doit rester la source de vérité pour l'implémentation et les métadonnées. Ne pas déclarer une fonction prise en charge tant que sa sémantique et ses erreurs Excel sont testées. Pour `FILTER`, `SORT` et `UNIQUE`, le modèle de cellule devra gérer une zone de déversement, les dépendances sur cette zone et `#SPILL!` en cas de collision.

## Définition de « moins de 2 s »

La mesure doit préciser CPU, RAM, OS, version Node, taille du classeur, nombre de formules, cache froid/chaud et si le temps inclut le parsing, l'indexation et la propagation des résultats. Le critère de production porte sur le temps de recalcul après une modification avec index déjà initialisés; le benchmark de démarrage à froid est également suivi séparément.
