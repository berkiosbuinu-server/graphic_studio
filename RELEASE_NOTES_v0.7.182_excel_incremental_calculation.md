# BERKIOS GRAPHIC — calcul incrémental Excel (phase 3)

## Ajouts
- `excel_engine/src/incremental-dependency-graph.mjs` : index dépendances amont/aval, propagation transitive, suivi des formules sales, persistance via adaptateur `read/write`.
- `excel_engine/src/calculation-worker.mjs` : API Node `recalculateInWorker()` utilisant `worker_threads`; les données et diagnostics sont renvoyés au thread appelant.
- `excel_engine/src/sqlite-batch-store.mjs` : écriture transactionnelle par lots et lecture paginée/itérable, sans charger tout le classeur en mémoire.
- `excel_engine/tests/incremental-performance.test.mjs` : tests des dépendances, de la persistance et des chaînes de références.

## Exemple
```js
import { IncrementalDependencyGraph } from './src/incremental-dependency-graph.mjs';
const graph = await new IncrementalDependencyGraph(adapter).load();
graph.setFormula('Feuil1', 'B2', '=A2*2');
graph.setFormula('Feuil1', 'C2', '=B2+1');
const aCalculer = graph.markChanged('Feuil1', 'A2');
await graph.save();
```

```js
import { recalculateInWorker } from './src/calculation-worker.mjs';
const { sheets, diagnostics } = await recalculateInWorker(sheetsToCalculate, {}, { timeoutMs: 120000 });
```

```js
import { SqliteBatchStore } from './src/sqlite-batch-store.mjs';
const store = new SqliteBatchStore(db, { batchSize: 1000 });
store.writeCells('classeur-1', 'Feuil1', Object.entries(cells));
for (const [address, cell] of store.iterateCells('classeur-1', 'Feuil1')) { /* traiter une cellule */ }
```

## Points d'intégration et limites
Ces modules sont fournis comme briques explicites : il faut les connecter au gestionnaire de classeur/UI existant et fournir un adaptateur de persistance au graphe. `SqliteBatchStore` attend une API `prepare/exec/transaction` compatible better-sqlite3; il ne crée pas lui-même de connexion SQLite. Les références de plage (A1:B20), les références structurées et les fonctions volatiles nécessitent une extension du graphe avant de garantir un recalcul incrémental complet pour ces cas.

## Benchmark
Lancer depuis `excel_engine/` :
`EXCEL_ROWS=100000 EXCEL_FORMULAS=20000 node --max-old-space-size=8192 scripts/benchmark-calculation.mjs`
Le benchmark existant mesure le recalcul complet (20 000 paires = 40 000 formules). Ne pas annoncer de temps cible atteint avant exécution sur la machine de référence.
