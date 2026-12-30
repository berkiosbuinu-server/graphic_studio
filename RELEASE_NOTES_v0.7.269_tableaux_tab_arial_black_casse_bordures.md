# BERKIOS GRAPHIC v0.7.269 — Édition des tableaux, typographie et bordures

## Ajout de lignes avec Tab
- Nouvelle option `tableAddRowOnTab` dans les propriétés du tableau.
- Lorsque l'édition des cellules et l'option sont activées, Tab depuis la dernière cellule de la dernière ligne ajoute une ligne vide et place le focus sur sa première cellule.
- Fonctionne dans l'aperçu Studio pour les tableaux autonomes et les tableaux liés à un modèle (la validation métier continue de s'appliquer).
- Fonctionne dans le runtime Flutter généré pour les tableaux autonomes et les modèles locaux.
- Un tableau autonome vide peut démarrer avec une première ligne vide si l'ajout par Tab est activé.

## Typographie
- Ajout de `Arial Black` à la liste des polices proposées dans le Studio.
- La mesure automatique des colonnes utilise désormais une taille de référence de 14 px : agrandir le texte ne provoque plus artificiellement l'élargissement des colonnes. Le texte revient à la ligne dans la cellule.
- Nouvelle propriété `tableTextTransform` : aucune, majuscules, minuscules ou première lettre en majuscule.
- La transformation est appliquée à l'affichage et aux valeurs éditées, sans modifier les données au simple affichage.

## Bordures façon Microsoft Word
- Correction du rendu Studio : les bordures de cellules sont dessinées sur les séparations de la grille, pas comme des cadres indépendants autour des cellules.
- Une seule séparation verticale/horizontale est dessinée entre deux cellules voisines.
- La bordure extérieure est un contour réel du tableau ; les séparations horizontales et verticales restent indépendantes.
- Les options de couleur, épaisseur et style restent configurables.

## Validation
- TypeScript : `npm --prefix studio run typecheck`.
- Tests Studio : `node --experimental-strip-types --test studio/tests/model-table-interactions.test.ts`.
- Tests générateur : `node --test bridge/tests/generator.test.mjs`.
- Analyse/compilation Flutter à exécuter sur une machine disposant du SDK Flutter.
