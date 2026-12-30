# BERKIOS GRAPHIC v0.7.270 — Tableau = vrai DataTable, sans cadre, texte cohérent

## Causes corrigées
1. **Pas responsive** : le tableau était une grille de `<span>` à colonnes en pixels fixes, sans conteneur de défilement propre. Il est désormais un vrai `<table>` (`<colgroup>`, `<thead>`, `<tbody>`) dans un conteneur `.dt-scroll` : en-tête collant, défilement horizontal et vertical internes, colonnes qui se répartissent l'espace disponible.
2. **Bordure inappropriée / encadrement** : le composant cumulait la bordure du widget (`style.borderWidth`), une marge intérieure de 10×12 px et le contour du tableau. Le widget Tableau n'a plus ni bordure, ni marge, ni ombre, ni arrondi ; la bordure extérieure du tableau est **désactivée par défaut** (case « Bordure extérieure » pour la réactiver). Chaque cellule ne dessine que son côté droit et bas : une seule ligne entre deux cellules.
3. **Taille de texte erronée** : la règle historique `.fake-table { font-size: 12px }` écrasait la taille du composant et les en-têtes/cellules/saisies n'utilisaient pas la même taille. Toutes les cellules, en-têtes et champs d'édition héritent maintenant de `--table-font-size` (taille du composant), avec un interligne proportionnel.

## Responsive
- Nouvelle propriété `tableResponsiveMode` : `scroll` (défaut, DataTable à défilement horizontal) ou `stack` (cartes empilées étiquette/valeur quand le composant fait moins de 520 px de large, via container query).
- Redimensionnement manuel des colonnes : seule la colonne tirée change (les autres conservent leur largeur affichée) ; le mode passe en « Manuel ».

## Flutter généré
- Le conteneur du widget n'affiche plus de bordure pour un tableau.
- `tableBorderOuter` : désactivé par défaut.
- DataTable dans un `LayoutBuilder` : colonnes `IntrinsicColumnWidth(flex: 1)` pour remplir la largeur, défilement horizontal en dessous d'une largeur minimale, mode `stack` (cartes) sous 520 px.

## Compatibilité
- Données, liaisons, tri, pagination, sélection de cellules/lignes, copier-coller, Tab = nouvelle ligne et actions Modifier/Supprimer inchangés.
- Anciens projets : pas de conversion ; seuls les tableaux sans `tableBorderOuter` explicite perdent leur contour extérieur.

## Validation
- Studio : `node --experimental-strip-types --test studio/tests/model-table-interactions.test.ts` (12 tests).
- Générateur : `node --test bridge/tests/generator.test.mjs` (43 tests).
- Non exécuté ici : `npm --prefix studio run typecheck`, build Vite et `flutter analyze` (dépendances absentes de l'environnement).
