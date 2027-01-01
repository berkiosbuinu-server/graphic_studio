# Composants de dessin — catégorie « Dessin & cartographie »

Le Studio propose une catégorie de 18 composants pour créer des applications pédagogiques, des cartes, des schémas et des dessins.
Tous reposent sur **un seul type natif, `drawing`** : une *scène* vectorielle rendue en SVG. Chaque entrée du catalogue est un *préréglage* de ce type.

## Les 18 composants

| Famille | Composants |
|---|---|
| Zones de travail | Zone de dessin · Tableau blanc (main levée) · Papier quadrillé / millimétré / Seyès |
| Schémas et exercices | Schéma annoté · Légendes à placer (glisser-déposer + « Vérifier ») · Carte mentale · Diagramme de flux |
| Mathématiques et sciences | Repère cartésien · Traceur de fonctions y = f(x) · Droite numérique |
| Cartes et temps | Carte à repères (image de fond + épingles) · Frise chronologique |
| Formes simples | Rectangle · Ellipse · Ligne · Flèche · Triangle · Étoile (redimensionnables, sans cadre) |

## Utilisation

1. **Bibliothèque → Dessin & cartographie** : cliquer un composant pour l'ajouter.
2. **Double-clic** sur le composant (ou **Propriétés → Ouvrir l'éditeur de dessin**) : ouvre l'éditeur.
3. En **Aperçu** : tracé à main levée (tableau blanc), étiquettes déplaçables, bouton « Vérifier ».

### Éditeur
- Outils : sélection (V), crayon (P), ligne (L), flèche (A), rectangle (R), ellipse (E), polygone (G), ligne brisée (B), texte (T), repère/épingle (M).
- Polygone et ligne brisée : un clic par sommet, **double-clic ou Entrée** pour terminer, Échap pour annuler.
- Sélection : déplacer, poignées de redimensionnement, flèches du clavier (Maj = 10), Suppr, Ctrl+D (dupliquer), Ctrl+Z / Ctrl+Y.
- Onglet **Élément** : trait, remplissage, épaisseur, style, opacité, texte, info-bulle, position/taille, ordre, interactivité (déplaçable, cible).
- Onglet **Dessin** : dimensions, fond, **image de fond** (PNG, JPEG, GIF, WebP, BMP ; réduite automatiquement), grille (carreaux, points, Seyès, millimétré, aimantation), tracé à main levée, bouton « Vérifier », **calibrage géographique**, texte alternatif, modèles.
- Onglet **Repère** : fenêtre, pas, axes, courbes et points.

### Formules (traceur)
`2x+1`, `x^2/4 - 2`, `sin(x)`, `√x`, `racine(x)`, `abs(x)`, `ln(x)`, `log(8, 2)`, `max(1, x)`, `pi`, `e`, `y = x+1`.
Multiplication implicite (`2x`, `3(x+1)`), virgule décimale française (`0,5x`). L'évaluateur **n'utilise ni `eval` ni `Function`** : il analyse l'expression
(longueur et profondeur limitées) ; une formule invalide affiche une erreur claire et n'est pas tracée.

### Légendes à placer
Marquer une forme *déplaçable*, déplacer-la à la bonne place, puis **« Fixer la cible à la position actuelle »** (tolérance réglable, 30 par défaut).
Les cibles ne sont visibles que dans l'éditeur. En aperçu, « Vérifier » entoure chaque étiquette en vert (✓) ou rouge (✗) et affiche le score.

### Cartes
Le calibrage géographique relie les bords du dessin à des latitudes/longitudes (projection plate) : les épingles affichent et acceptent des coordonnées.
Il n'y a **pas de fond de carte en ligne** : l'application reste hors ligne ; fournir une image de carte.

## Sécurité et limites
- À l'ouverture d'un projet, la scène est **assainie** : couleurs `#rrggbb`/`none`, nombres bornés, textes échappés, identifiants contrôlés, image de fond raster en data URI uniquement (jamais SVG ni adresse distante).
- Limites : 500 formes, 1 500 points par tracé, 8 courbes, 100 points de repère, espace 100–4 000 unités, grille de points ≤ 8 000.
- L'état de l'aperçu (tracés, étiquettes déplacées) n'est **pas enregistré** et est remis à zéro à chaque ouverture de l'aperçu.

## Ce qui n'est pas (encore) pris en charge
- **Export Flutter** : le générateur avertit « Type de composant « drawing » rendu comme texte » (aucune perte silencieuse). Idem pour le moteur « Site web ».
- **BERKIOS CODE** : aucune commande pour piloter un dessin (dessiner, déplacer, lire le score).
- Déplacement des étiquettes **au clavier** non géré ; libellés de la barre d'outils d'aperçu en français seulement.
- La largeur du texte est estimée (0,60 × taille, 0,66 en gras) : très légères différences selon la police.
- Pointe des flèches étirées : calculée avec la taille du composant ; en mise en page adaptative, la pointe peut être très légèrement déformée.

## Fichiers
`studio/src/model/drawing.ts` (scène, assainissement, géométrie, formules, géo) · `drawing-render.ts` (SVG) · `drawing-presets.ts` · `studio/src/drawing-editor.ts` · `drawing-ui.ts` (aperçu) ·
tests : `studio/tests/drawing.test.ts`, `example-dessin.test.ts` · exemple : `examples/berkios-code/1.3/education/atelier-dessin-pedagogique.berkios.json`.
