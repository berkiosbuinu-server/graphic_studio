# BERKIOS GRAPHIC v0.7.35 — Types de champs et formats d'affichage

## Studio / Sources de données
- Présentation plus lisible du sélecteur de type de champ, avec les 18 types métier et conservation des 4 alias historiques.
- Ajout du choix de format d'affichage par champ : nombres, séparateurs de milliers, décimales, scientifique, fraction, pourcentage, devise/comptabilité, dates, heures, texte et formats personnalisés.
- Ajout d'un champ de code de format personnalisé (ex. `00000`, `0,00 "kg"`, `0 "FC"`).
- Application du format choisi dans les tableaux liés aux modèles métier.
- Catalogue de devises élargi : le champ `currency` accepte tout code à trois lettres, et non plus seulement CDF/USD/EUR.
- Normalisation/import/export des modèles conserve `currency`, `displayFormat` et `customFormat`.
- Compatibilité conservée pour les types historiques `string`, `number`, `boolean`, `date`.

## Vérifications
- TypeScript : `tsc --noEmit --typeRoots /tmp/empty-types` réussi dans l'environnement de préparation (les types facultatifs tiers n'étaient pas installés).
- Tests automatisés : 153 réussis, 0 échec.

## Limites connues
- Les formats de présentation sont appliqués à l'affichage des tableaux de modèles. Les options purement visuelles comme bordures, remplissage, fusion de cellules et règles conditionnelles restent des fonctions distinctes.
- Les formats personnalisés prennent en charge les motifs numériques simples, les zéros de tête et les suffixes entre guillemets ; il ne s'agit pas d'un moteur complet de formats Excel.
- Le type `FORMULA`, les pièces jointes `FILE`/`IMAGE` et l'incrémentation automatique `AUTONUMBER` ont encore besoin de leur moteur métier complet pour être exécutés automatiquement.
