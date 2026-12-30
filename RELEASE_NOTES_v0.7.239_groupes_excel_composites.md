# v0.7.239 — Groupes Excel composites et fidélité des dessins

## Objectif
Reconstituer les objets groupés des classeurs Excel comme des composants composites BERKIOS, plutôt que de réduire un groupe à son premier média et à un libellé.

## Changements
- L'analyse OOXML conserve les transformations locales des formes et images, les dimensions, rotations, retournements et l'ordre des objets.
- Les groupes et sous-groupes conservent leurs enfants de façon récursive.
- Le convertisseur produit `excelDrawing.composite`, une liste ordonnée de couches comprenant géométrie locale, texte, image référencée par `assetId`, nom, type et macro associée.
- Les groupes continuent de référencer le registre `excelMediaRegistry` ; aucun duplicata de média n'est nécessaire.
- Le rendu Studio dessine les couches image/texte dans le même conteneur composite, en respectant leur position, taille, rotation, retournement et ordre de superposition.
- Les coordonnées et dimensions ne sont pas plafonnées artificiellement.

## Sécurité et limites
- Les macros VBA sont conservées comme métadonnées ; elles ne sont pas exécutées automatiquement.
- Les effets Excel avancés (dégradés complexes, transparence, ombres, effets 3D, recadrages spécifiques, SmartArt et graphiques intégrés) peuvent encore nécessiter un rendu dédié.
- La fidélité exacte doit être vérifiée sur le classeur source dans Excel et dans le Studio ; le rendu HTML ne garantit pas encore une identité pixel par pixel.

## Vérifications
- Tests du registre des images, des dimensions et des couches composites.
- Vérification syntaxique du lecteur OOXML et du convertisseur.
