# v0.7.344 — Champ de texte simple (TextField) moderne

Archive unique : base v0.7.342 + patch v0.7.343 fusionnés, puis refonte du composant « Champ de texte simple (TextField) ».

## Ce qui change dans le Studio
- **S'applique au champ de saisie ordinaire de la palette** (« Saisir une valeur… ») et au composant du catalogue « Champ de texte simple », pour les types texte, e-mail, téléphone et adresse web. Nombre, date, heure, mot de passe, listes et couleur gardent leur rendu. Hauteur par défaut d'un nouveau champ : 48 px.
- **4 présentations** : contour, rempli, soulignement, pilule. **3 tailles**. Couleurs, bordure et arrondi viennent des propriétés habituelles du composant.
- **Libellé** : flottant (animation CSS), au-dessus, texte indicatif seul ou aucun. Astérisque rouge si le champ est obligatoire.
- **Décoration** : texte avant/après (« +243 », « kg »), pictogrammes, texte d'aide, compteur « 12 / 80 » (longueur maximale de la section Validation), halo ou ombre, alignement, espacement des lettres, couleur de focus.
- **Saisie** : bouton « effacer », casse imposée pendant la frappe (MAJUSCULES, minuscules, Chaque Mot, début de phrase), suppression des espaces en fin de champ, Entrée → champ suivant, sélection au focus, clavier mobile (`inputmode`), remplissage automatique, lecture seule, désactivé.
- **Suggestions** : liste déroulante accessible (combobox/listbox, flèches, Entrée, Échap, souris), insensible aux accents et à la casse, correspondance surlignée.
- **Validation** : le message d'erreur du Studio s'affiche à la place du texte d'aide, le cadre passe en rouge.
- **Responsive** : requêtes de conteneur (champ étroit → compteur et icônes masqués), cible tactile ≥ 44 px et police ≥ 16 px sur mobile, thème sombre, contraste forcé, mouvement réduit.
- Le vrai `<input>` reste l'élément lu par le reste du Studio (liaisons, formulaires, commandes, masque) : rien à reconfigurer. Les anciens projets reçoivent la présentation moderne par défaut ; `textField` n'est enregistré dans le projet que si vous modifiez le composant.

## Flutter
`input.textfield` : décoration (variantes, libellé flottant, aide, compteur, préfixe/suffixe, icônes, effacer), casse, majuscules automatiques, clavier, touche Entrée, longueur maximale, suggestions (`RawAutocomplete`), espaces à la sortie, halo/ombre.
Non repris côté Flutter : sélection au focus, espacement des lettres exact des suggestions surlignées. Le renderer de `runtime_flutter` (protocole BRP) n'est pas modifié.

## Site web
Même HTML et même CSS que le Studio (`scripts/generate-site-textfield.mjs` → `bridge/engines/site/textfield.generated.mjs`, `textfield.js`). Sans JavaScript : libellé flottant, effacer, décoration, `<datalist>` native.

## Vérifications
- `studio/tests/textfield.test.ts` (14), `bridge/tests/engine-site-textfield.test.mjs` (7), `bridge/tests/flutter-textfield.test.mjs` (structure Dart).
- Chromium (32 contrôles, avec/sans JavaScript, mobile 375 px) : `python bridge/tests/browser/site-textfield.py`.
- **À faire de votre côté** : `flutter analyze` sur un projet généré (Flutter indisponible ici) et un essai du Studio (`npm run build` dans `studio/`, les dépendances n'étant pas installables ici ; le contrôle de types `tsc` passe).
