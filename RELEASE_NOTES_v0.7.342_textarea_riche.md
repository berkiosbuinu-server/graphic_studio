# Zone de texte multiligne (TextArea) — saisie enrichie

## Constat
Dans l'aperçu du Studio, le composant « Zone de texte multiligne (TextArea) » était rendu comme un champ **d'une seule ligne**.
Il est remplacé par un véritable éditeur multiligne, configurable depuis Propriétés.

## Saisie
- **Entrée** insère un saut de ligne ; **Tabulation** insère une tabulation (ou des espaces, ou passe au champ suivant : au choix) ; **Maj+Tab** la retire.
- **Saisie enrichie** (activable) : gras, italique, souligné, barré, **surlignage** (couleur au choix), couleur du texte, taille, listes à puces/numérotées,
  alignement du paragraphe, annuler/rétablir, effacer la mise en forme. Raccourcis Ctrl+B / I / U / Z / Y.
- **Effets sur une sélection** : ombre, lueur, contour, relief, gravure, néon.
- Texte indicatif, lecture seule, correction orthographique, longueur maximale, redimensionnement à la souris.
- Le collage est nettoyé (liste blanche : aucun script, aucun attribut dangereux) ; le texte brut reste disponible pour les formulaires, liaisons et commandes BERKIOS CODE (`.value`, `focus()`, événement `input`).

## Présentation
- **Alignement vertical** haut / milieu / bas et **alignement horizontal** gauche / centre / droite / justifié.
- **Orientation du texte** : horizontale, verticale (colonnes de droite à gauche ou de gauche à droite), pivotée (lue de bas en haut) ; sens de lecture gauche→droite / droite→gauche / automatique.
- **Barre de défilement** : automatique, toujours visible, masquée (défilement conservé), fine ; retour à la ligne automatique ou défilement horizontal.
- **Bordures** : style (continue, tirets, pointillés, double, gravée, relief), épaisseur, couleur, côtés au choix, arrondi.
- **Effets** : ombre / lueur / contour / relief / gravure / néon sur le texte ; ombre portée, ombre intérieure, halo sur le cadre.
- Interligne, espacement des lettres, marge intérieure.

## Application Flutter générée
Prise en charge : saisie multiligne, alignement horizontal et vertical, longueur maximale, lecture seule, barre de défilement (visible / masquée),
bordures par côté (continues), arrondi, ombre de cadre, ombre/lueur/relief/gravure du texte, interligne, espacement, marge, rotation « bas → haut »,
contenu initial (en texte brut).
Limites actuelles de l'application générée : pas de mise en forme enrichie (gras, surlignage… saisis ou initiaux, rendus en texte brut),
pas d'orientation verticale colonnes (rendue horizontale), pas de tirets/pointillés, pas de tabulation insérée par la touche Tab.

## Site web (HTML) — moteur « Site web »
Le moteur de sites publie désormais le composant (avant : « composant non publié »).
- Le contenu initial est écrit dans la page (nettoyé par la liste blanche du Studio : aucun script ni attribut dangereux) : lisible et indexable.
- Mise en page identique au Studio : alignements vertical/horizontal, orientation, bordures par côté, effets de texte et de cadre, interligne, barre de défilement, redimensionnement — même code (`textarea.generated.mjs`, produit par `scripts/generate-site-textarea.mjs` depuis `studio/src/model/textarea.ts`).
- Activation dans le navigateur (`textarea.js`, publié seulement si la page contient une zone de texte) : saisie multiligne, Entrée / Tab / Maj+Tab, barre d'outils (gras, italique, souligné, barré, surlignage, couleur, taille, effet, alignement, listes, annuler/rétablir), raccourcis Ctrl+Z / Y / A / X / C, collage nettoyé, longueur maximale. Événement `berkios:textinput` (valeur texte brut) pour les scripts de la page.
- Sans JavaScript : une zone modifiable se replie sur un `<textarea>` natif (avec le texte initial) ; une zone en lecture seule reste un bloc de texte mis en forme. Un TextArea de type « panel » n'est plus pris pour un conteneur.
- Limites : un site statique n'a pas de serveur, la saisie n'est pas enregistrée (avertissement « champs de saisie non reliés » comme pour les autres champs) ; pas de commandes BERKIOS CODE sur le site ; le mode « tabulation » sans JavaScript est celui du navigateur.

## Fichiers
- `studio/src/model/textarea.ts` (configuration, nettoyage HTML, mise en page, effets) — sans DOM, testé.
- `studio/src/textarea-view.ts`, `studio/src/textarea.css` (éditeur, barre d'outils, façade `<textarea>` masquée).
- `studio/src/model/project.ts` (champ `textArea`, validé à la lecture), `studio/src/main.ts` (rendu, inspecteur, création).
- Site : `bridge/engines/site/index.mjs`, `bridge/engines/site/textarea.generated.mjs` (généré), `scripts/generate-site-textarea.mjs`, `bridge/tests/engine-site-textarea.test.mjs` (10 tests).
- `bridge/generator.mjs` (branche Flutter), tests : `studio/tests/textarea.test.ts` (13), `bridge/tests/flutter-textarea.test.mjs`,
  `studio/tests/browser/textarea-editor.py` (44 vérifications dans Chromium, facultatif).

## Validation
- Aucune régression : les échecs restants de la suite Studio sont les mêmes que dans la v0.7.341.
- Version portée à **0.7.342** (VERSION.txt, bridge/package.json, bridge/server.mjs, studio/package.json, studio/package-lock.json, STUDIO_VERSION).
- Le Dart généré est contrôlé structurellement (délimiteurs, portée des méthodes privées) ; `flutter analyze` n'a pas pu être exécuté ici.
