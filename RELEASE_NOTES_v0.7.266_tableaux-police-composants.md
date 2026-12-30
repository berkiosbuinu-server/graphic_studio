# BERKIOS GRAPHIC v0.7.266 — Texte des tableaux Flutter et police par composant

## Tableaux (applications Flutter générées)
- `DataTable` ignorait la taille de texte du composant et utilisait ses valeurs Material par défaut (12 px en-têtes, 13 px cellules) : le texte paraissait petit et fin.
- Les en-têtes, cellules, cellules éditables et le pied de pagination suivent maintenant la police, la taille, la couleur, l'italique et le soulignement du composant. Les en-têtes sont en gras.
- Hauteur de ligne, espacement des colonnes et marges proportionnels à la taille du texte.

## Studio — configuration des composants
- Section « Personnalisation locale » : champ **Police** (liste de suggestions + saisie libre), **Style du texte** (normal / italique), **Soulignement**.
- Le modèle (`style.fontFamily`, `fontStyle`, `textDecoration`) et le rendu du canevas existaient déjà ; seul le champ de saisie manquait.
- À reconstruire : `cd studio && npm run build` (le dossier `dist` n'est pas régénéré ici).

## Compilation Windows
- Le message de délai affichait « 15 minutes » en dur. Il indique maintenant la durée réelle (`BERKIOS_BUILD_TIMEOUT_MS`, 45 min par défaut) et des pistes de diagnostic.

## Tests
`bridge/tests/generator.test.mjs` : 40/40 (+1 test).

## Limites
- Jamais compilé ici (pas de SDK Flutter). À faire : `flutter analyze && flutter build windows`.
- Une police n'est utilisée que si elle est installée sur la machine cible (Segoe UI, Calibri, Arial… sous Windows ; Roboto sous Android).
