## v0.7.354 — Texte multiligne, BERKIOS SETUP et BERKIOS Store

- Texte affiché et titres sur plusieurs lignes (éditeur, aperçu, site exporté, Flutter).
- Nouvel installateur `berkios_setup/` (Rust) et marché en ligne `store/`.

## v0.7.353 — Zone de contenu défilante dans l'éditeur

- Le canevas permet de travailler au-delà de la fenêtre quand le défilement est activé.

## v0.7.352 — Défilement de l'interface (propriété + commandes de code)

- Nouvelle propriété d'interface « Défilement » (`windowSettings.scrollable` + `scrollDirection`) dans le panneau des propriétés : désactivé = interface ajustée à la fenêtre (inchangé) ; activé = taille naturelle avec barres de défilement vertical, horizontal ou les deux.
- Nouvelles commandes BERKIOS CODE : `defilement ["Interface"] [vrai|faux|basculer] [vertical|horizontal|les-deux]` (active/désactive par le code) et `defiler ["Interface"] haut|bas|gauche|droite|debut|fin | position y [x] | relatif dy [dx] | vers "Composant"`. Catalogue : 849 commandes.
- Appliqué dans le Studio (aperçu et fenêtre Application), le lecteur natif (même lecteur) et l'application Flutter exportée. Les réglages faits par le code sont annulés en quittant l'aperçu.
- Tests : `studio/tests/interface-scroll.test.ts`, `bridge/tests/interface-scroll-flutter.test.mjs`, `studio/tests/component-script-commands.test.ts`. Dart non compilé ici : `flutter analyze` et un essai sur appareil recommandés. Voir `RELEASE_NOTES_v0.7.352_defilement_interface.md`.

## v0.7.344 — Champ de texte simple (TextField) moderne

- Fusion de v0.7.342 + patch v0.7.343 en une seule archive.
- Le rendu moderne couvre aussi le champ de saisie ordinaire de la palette (Studio, Flutter, site web).
- TextField : 4 présentations, libellé flottant, décoration, effacer, compteur, casse imposée, suggestions accessibles, validation visuelle, responsive ; Flutter et site web alignés. Voir `RELEASE_NOTES_v0.7.344_champ_de_texte_moderne.md`.

## v0.7.343 — site web : TextArea vérifié dans un vrai navigateur, étiquette cliquable

- Site web : un clic sur l'étiquette d'une zone de texte place maintenant le curseur dans la zone activée (l'étiquette visait le `<textarea>` de repli, supprimé à l'activation) ; `textarea.generated.mjs` régénéré.
- Vérification dans Chromium (17 contrôles, avec et sans JavaScript) : contenu indexable sans JavaScript, saisie Entrée/Tab, gras, alignement bas, bordure en tirets, ombre et lueur, orientation verticale, longueur maximale, lecture seule, mobile 375 px, aucune erreur console, script piégé non exécuté. Test facultatif : `bridge/tests/browser/site-textarea.py`.
- Version portée à 0.7.343 (VERSION.txt, bridge, Studio) : le test « la version du Studio est celle du projet » repasse.

## v0.7.342 — Zone de texte multiligne (TextArea) enrichie + export site web

- Studio : le composant TextArea devient un vrai éditeur multiligne (Entrée, Tab / Maj+Tab, saisie enrichie : gras, italique, surlignage, couleur, taille, effets, listes ; alignements vertical et horizontal ; orientation ; barre de défilement ; bordures, effets ; Ctrl+Z / Y / A / X / C). Voir `RELEASE_NOTES_v0.7.342_textarea_riche.md`.
- Flutter : saisie multiligne, alignements, longueur maximale, lecture seule, bordures, ombres, interligne (mise en forme enrichie rendue en texte brut).
- **Site web (HTML)** : le moteur de sites publie le TextArea (contenu indexable, mise en page identique au Studio, `textarea.js` activé dans le navigateur, repli `<textarea>` natif sans JavaScript, contenu nettoyé). Nouveau générateur `scripts/generate-site-textarea.mjs` ; tests `bridge/tests/engine-site-textarea.test.mjs`.
- Version portée à 0.7.342.

## v0.7.340 — moteur Python persistant dans les applications générées

- Sessions Desktop, Android et Web persistantes ; conservation des objets non sérialisables.
- Reconnaissance initiale du Python inline par l’analyseur Dart et réexport des variables simples vers BERKIOS.
- File d’exécution Dart pour sérialiser les appels à une même session.

## v0.7.339 — sessions Python vivantes, coloration Python et correction TypeScript

- Sessions Python du Bridge : interpréteur persistant par session, partage réel des objets en mémoire (dont fichiers ouverts et connexions), sans pickle.
- Coloration syntaxique automatique du Python intégré dans l’éditeur de scripts BERKIOS.
- Correction TS6133 : suppression de `lastCompatReport`, déclaré mais jamais lu.
- Limite restante : les applications Flutter générées utilisent encore les blocs `python :` explicites et un runtime Python par bloc ; le portage du Python inline et des sessions persistantes dans l’hôte Flutter reste à faire.

## Ajout — Python + BERKIOS ensemble : 2 applications d'exemple et 2 corrections du moteur Python (sans changement de version)
- Nouveau dossier `examples/application/python/` : **Analyse des ventes** (NumPy + pandas) et **Atelier de facturation** (Pillow + ReportLab + openpyxl), générées par `scripts/build-python-ventes-example.mjs` et `scripts/build-python-facturation-example.mjs`. Le code BERKIOS et les blocs `python :` cohabitent dans les fonctions et les composants ; les valeurs reviennent dans des variables BERKIOS par `print(…, target="$variable", end="")`. Voir `examples/application/python/README.md`.
- Correction `bridge/python-engine.mjs` : le **dossier de travail du projet** (`workingDirectory`) est enfin appliqué au processus Python (il était validé puis ignoré).
- Correction `bridge/python-engine.mjs` : le code Python est transmis par l'**entrée standard** et non par `python -c` ; les blocs volumineux (données JSON) ne dépassent plus la limite de ligne de commande (≈ 32 000 caractères sous Windows, E2BIG sous Linux).
- Tests : 16 (`studio/tests/example-python-*.test.ts`, vrai Python) + 2 (`bridge/tests/python-engine.test.mjs`). Non vérifié : Studio lancé à l'écran, Flutter/Tauri, Windows.

## Ajout — Connexion aux API (Bearer token, login → jeton, OAuth2, clé d'API ; REST, GraphQL, JSON-RPC, SOAP)
- Sources de données : vraie connexion HTTP(S) avec authentification Bearer (jeton fixe ou obtenu par login, renouvelé automatiquement), Basic, clé d'API, OAuth 2.0 client credentials, en-têtes ; secrets en mémoire seulement. Action de bouton « Appeler une API REST » avec « Source connectée ». Voir `RELEASE_NOTES_connexion_api_bearer.md`.

## Ajout — Sélecteur de date moderne (DatePicker) v0.7.309 : 5 styles, 23 commandes dp-*, application d'exemple
- Nouveau composant `datepicker` : déroulant, calendrier intégré, bande de semaine, molettes, listes jour/mois/année ; plage, limites, jours et dates désactivés, repères colorés, formats et langues fr/en, clavier, toucher, thème sombre.
- 23 commandes `dp-*` (catégorie « Sélecteur de date ») ; leçon `formation/08` régénérée (838 commandes). Export site web actif (`datepicker.js`). Exemple `examples/application/dates/`. Voir `docs/DATEPICKER_v0.7.309.md` et `RELEASE_NOTES_v0.7.309_datepicker.md` (limites : Flutter non pris en charge ; Studio non lancé dans l'environnement de développement).

## v0.7.310 — BERKIOS GRAPHIC STUDIO 2026 : livraison Desktop annuelle et droits harmonisés

- Accueil renommé **BERKIOS GRAPHIC STUDIO 2026** ; année mise en évidence par un badge dégradé distinct du numéro technique.
- Distribution annuelle ciblée sur Desktop Tauri ; le navigateur reste un environnement de développement/test.
- Le build de production Tauri active `BERKIOS_ACCOUNT_ENFORCEMENT=1` et vérifie les droits auprès de l’API de compte.
- Verrouillage effectif Excel et création de sites Web dans le Bridge ; contrôle des builds mobile/Web/Desktop selon l’abonnement.
- Starter : build mobile uniquement (pas de build Web/Desktop). Excel et sites Web réservés à Pro/Premium.
- BERKIOS Editor transmet le jeton de compte pour conserver l’accès CLI de l’offre Free.
- Version technique alignée : Studio, Bridge, Backend, Tauri et `VERSION.txt` en 0.7.310.
- Préparation de livraison Windows : `desktop-tauri/build-release-2026.bat` ; build NSIS à produire sur Windows avec Node.js 22.18+ et Rust/MSVC.

## v0.7.308 — BERKIOS GRAPHIC 2026 : harmonisation des offres annuelles

- Free gratuit : 50 composants, application autonome et CLI ; aucun build mobile/Web.
- Starter : 25 USD/an, 150 composants, build mobile, application autonome et CLI.
- Pro : 48 USD/an, composants illimités, tous les builds, CLI, mode Excel et création de sites Web.
- Premium : 89 USD/an, toutes les capacités Pro ; co-working annoncé mais non activé.
- Ajout de Starter dans le backend, les licences, les paiements, le catalogue Studio et les droits de build Bridge.
- Identité commerciale annuelle : BERKIOS GRAPHIC 2026 ; version technique Studio/Bridge/backend : 0.7.308.

## Ajout — BERKIOS Editor : éditeur des applications en ligne de commande (sans changement de version)
- Nouveau dossier `editor/` : éditeur (sans dépendance npm) ouvert par le bouton **Ligne de commande** de l'accueil du Studio — fenêtre dédiée dans l'application de bureau, onglet dans le navigateur. Projets **BERKIOS CODE** (`.bk`, type commande) ou **BERKIOS Core** (`.bks`), langage et langue de syntaxe choisis dans **Paramètres du projet**.
- **Exécuter** (processus réel `berkios run` via le Bridge), **Émuler** (environnement virtuel isolé : profils Windows / Linux / macOS), **Déboguer** (points d'arrêt, pas à pas, pas arrière, variables, pile d'appels), **Bibliothèques** (installer / supprimer / ajouter au projet), explorateur, coloration, complétion, diagnostics, terminal avec arguments.
- Compilateur : crochet `onStep` dans `runCore` et `runCli`, numéros de ligne dans l'IR des commandes sur demande (`compile(src, { debug: true })`) ; 5 tests (`tests/debug-hooks.test.mjs`).
- Bridge : `bridge/editor-routes.mjs` (`/api/editor/*` : fichiers confinés au dossier du projet, sessions d'exécution avec arrêt, délai et plafond de sortie) ; 10 tests. Capacité `berkios-editor` annoncée par `/health`.
- Application de bureau : commandes Tauri `open_editor` et `editor_dirty_reply`, fenêtre `editor` (capacités), `prepare.mjs` construit l'éditeur dans `dist-studio/editor/` ; 7 tests de cohérence. **Le Rust n'a pas été compilé** : voir `RELEASE_NOTES_editor.md`.
- Tests : 40 (`editor/`, Node) + 4 scénarios de bout en bout dans Chromium (`editor/tests/e2e/`). Détails et limites : `editor/README.md`.

## Ajout — Navigation & menus : 7 composants prêts partout + application « Atelier de navigation » (sans changement de version)
- Les 7 composants de la catégorie passent en *prêt*. **Pagination** (nouveau : pages avec « … », liée à un tableau, événement `change`), onglets (ARIA + clavier), barre latérale, fil d'Ariane, menu contextuel (clic droit / touche Menu) et ◀ ▶ fonctionnent dans le Studio **et** dans les exports : **Flutter** (`generator.mjs` : historique d'interfaces, `_buildNavigation`) et **site web** (`engines/site` : liens, `<details>`, `nav.js`).
- Suite : fil d'Ariane du site alimenté par les pages visitées, boutons à script et options de menu « masquer/afficher » exportés sur le site (`nav.js`), liens externes du menu sur mobile via `url_launcher`.
- Application d'exemple `examples/application/navigation/` (5 interfaces), générée par `scripts/build-navigation-example.mjs`. Voir `RELEASE_NOTES_navigation_menus_prets.md`.

## Ajout — Styles de barre de progression : horloge, serpent Play Store, anneau, jauge… (sans changement de version)
- Le composant **Barre de progression** gagne un champ **Style** (12 styles : classique, rayée animée, serpent Play Store en barre et en anneau, segments, points, étapes, batterie, anneau, horloge, jauge, vague), une couleur imposée et un nombre de segments/points/étapes. Les composants « Indicateur circulaire » et « Jauge » du catalogue passent en *prêt* (barres pré-stylées). Moteur pur `studio/src/model/progress-styles.ts`, widget Flutter `bridge/runtime/berkios_progress.dart` (non compilé : pas de SDK Flutter ici).
- Application d'exemple `examples/application/progression/` (Atelier de progression : galerie, chargements, installation façon Play Store, minuteur à horloge), générée par `scripts/build-progression-example.mjs`. Voir `RELEASE_NOTES_barres_progression.md`.

## v0.7.307 (en cours) — Composant DataTable
- Nouveau composant **Tableau de données (DataTable)**, rempli et piloté par le code : 32 commandes `dt-*` (catalogue : 639 commandes), moteur pur `studio/src/model/datatable.ts`, exemple `examples/application/donnees/` (Suivi de stock). Voir `RELEASE_NOTES_v0.7.307_datatable.md` et `docs/DATATABLE_v0.7.307.md`.
- DataTable, suite : **édition des cellules** et **redimensionnement des colonnes** à la souris (`dt-largeur`, `dt-derniere-modification`), arguments `dt-*` tolérants, **export site web** (toutes les lignes dans le HTML + `datatable.js`), **widget Flutter natif** et moteur Dart `berkios_datatable.dart` (non compilé : pas de SDK Flutter ici). Moteur du site généré par `scripts/generate-site-datatable.mjs`.

## Ajout — Cartes par code : boucle `cartes` et composants créés par code (sans changement de version)
- Nouvelle boucle `cartes "groupe" pour "$i" de 1 a N …` (corps en retrait) et commandes `panneau`, `label`, `bouton`, `champ`, `case-a-cocher`, `interrupteur`, `liste-deroulante`, `curseur`, `composant`, `composant-supprimer`, `cartes-supprimer` (catalogue : 803 → 815 commandes). Les composants sont temporaires (jamais enregistrés dans le projet), positionnés en grille, remplacés à chaque relance de la boucle.
- Studio : `component-builder.ts`, `component-ui-commands.ts`, blocs dans l'analyseur. Flutter : `berkios_builder.dart` + hôte généré (non compilé dans l'environnement de développement : lancer `flutter analyze`). Exemple `examples/application/utilisateurs-cartes-par-code.berkios.json`, guide `docs/CARTES_PAR_CODE.md`, notes `RELEASE_NOTES_cartes_par_code.md`.

## Ajout — numLib : équivalent de NumPy pour BERKIOS CODE (sans changement de version)
- Nouvelle bibliothèque **numLib** (`libraries-repo/libraries/numlib.bkl`, 164 commandes) et catégorie intégrée « Tableaux numériques » (`np-*`, catalogue : 639 → 803 commandes) : tableaux N-D, diffusion, axes, tranches, statistiques, tri, ensembles, algèbre linéaire, polynômes. Moteur pur `studio/src/model/numlib-engine.ts` + `numlib-linalg.ts`.
- Vérification : 371 résultats identiques à NumPy 2.5.4 (`studio/tests/numlib.test.ts`), 6 tests de bibliothèque (`library-numlib.test.ts`). Limite de commandes par bibliothèque portée de 100 à 200 (`libraries.ts`). Voir `RELEASE_NOTES_numlib.md`.

## Ajout — mdLab : bibliothèque Markdown et lecteur de fichiers .md (sans changement de version)
- Nouveau moteur `mdlab/` (JavaScript sans dépendance) : lecture, écriture, génération et mise en forme de fichiers Markdown (CommonMark + GFM), rendu HTML assaini, outils (plan, sommaire, lint, tableaux/CSV, cases à cocher), `MdSession`. Bundle navigateur `mdlab/dist/mdlab.js`.
- Application `examples/application/markdown/` : lecteur Markdown (plan, recherche, thèmes, modes Lecture/Source/Double, fichiers multiples avec liens et images relatifs, mise en forme, export HTML, impression).
- Tests : 46 (`node --test mdlab/tests/mdlab.test.mjs`) ; mise en forme vérifiée idempotente et sans changement de rendu sur les 579 `.md` du projet. **Non branché** à BERKIOS CODE (pas de `mdlab.bkl` ni de commande native) : voir `RELEASE_NOTES_mdlab.md` et `libraries-repo/docs/mdlab.md`.

## v0.7.306 — Atelier ExcelPro : la conversion Excel quitte le Studio public
- **Le Studio public ne convertit plus les classeurs Excel.** Le menu « Importer Excel + fichiers VBA » est caché ; le gestionnaire d'import refuse d'agir sans la garde `atelierGate()` (build atelier + Studio desktop + session administrateur). Le convertisseur (`excel-import-browser.ts`) est chargé par `atelier-loader.ts` derrière `import.meta.env.VITE_ATELIER` : absent du Studio public à la fabrication (à vérifier dans `dist/assets`). L'ouverture des projets déjà convertis (grille, événements, mode Excel) est inchangée.
- **Atelier ExcelPro** (`atelier-core.ts`, `atelier-ui.ts`, `atelier.css`) : menu Fichier › « Atelier ExcelPro… » ; connexion avec un compte **administrateur** de `https://excelpro-api.berkios.online` (adresse interne, jamais saisie) ; liste des commandes ; « Ouvrir » reprend le projet enregistré ou télécharge le classeur et le convertit ; « Enregistrer dans la commande » renvoie le projet au serveur ; « Importer un classeur local… ».
- **Battement de cœur** toutes les 30 s : le Studio contrôle son Bridge local (`/health`) et annonce version, état et fonctions au serveur, qui renvoie les tâches « ouvrir dans le Studio » envoyées par la console.
- **Installateur de l'atelier** : `build-desktop-tauri.bat atelier` (avec `VITE_ATELIER=1`) ; `build-desktop-tauri.bat` seul = Studio public. `node scripts/publish-studio-release.mjs --email …` le publie dans la console admin (empreinte SHA-256 vérifiée).
- Bridge et Studio en 0.7.306. Tests : +13 Studio (`tests/atelier.test.ts`). Côté serveur (patch `excelpro/`) : voir `RELEASE_NOTES_v0.7.306_atelier_excelpro.md`.

## v0.7.305 — Accueil façon Android Studio, onglet Aide et version unique
- Onglet **Aide** dans le ruban : affiche `https://docs.berkios.online` dans le Studio (volet à la place de l'espace de travail, chargé à la première ouverture) ; boutons Documentation, Recharger, Navigateur (ouvre la page hors du Studio) et Retour à l'édition ; message si le Studio est hors ligne ou si la page tarde. L'onglet n'est pas restauré au démarrage. Tauri : `frame-src` autorise `https://docs.berkios.online`.
- **Version unique** : le Studio (pied de page `STUDIO_VERSION`), `studio/package.json`, le Bridge, le README et le manifeste Office sont alignés sur `VERSION.txt` (0.7.305). `scripts/sync-version.mjs` et `scripts/check-consistency.mjs` visent maintenant `STUDIO_VERSION` (l'ancienne bannière « Project Studio · v » n'existait plus).
- Accueil, pied du Studio et onglet Design : voir `RELEASE_NOTES_v0.7.305_accueil_style_android_studio.md`.

## Connexion au classeur (mode Excel) — patch

- Mode Excel : après « Paramètres du projet », nouvelle étape « Connexion au classeur » (chemin du fichier, Parcourir, mode, vérification) au lieu de la liaison directe à une cellule/plage.
- Bridge : `excel-workbook.mjs` (lecture en arrière-plan du classeur lié, sans Excel ni Internet ; écriture optionnelle avec sauvegarde `.berkios-bak`), routes `/api/excel/workbook/{pick,check,link,status}`, repli automatique du relais sur le fichier quand aucun volet Excel n'est connecté.
- Volet Office : office.js chargé en local d'abord (`scripts/vendor-office-js.mjs`), Internet en secours.
- Projet : champ `excelLink` ({ path, transport, allowWrite }) conservé à l'enregistrement et dans les paquets.

## Correctif — Performance sur les gros projets : traduction, historique, sauvegarde auto, nommage, zoom (sans changement de version)
- Mesuré dans Chromium : interface de 3 000 composants 11 s → 0,23 s par modification (ouverture 24 s → 1,6 s) ; 24 000 composants en 300 interfaces 229 → 26 ms et 601 → 35 Mo de mémoire ; 80 000 composants en 1000 interfaces : 48 ms, 86 Mo.
- Historique annuler/rétablir découpé (`model/project-history.ts`) avec partage des morceaux inchangés ; traduction du Studio qui ignore le canevas ; sauvegarde automatique regroupée sur gros projet ; `uniqueNameAmong` linéaire ; zoom sans mise en page forcée. Tests : +10 Studio. Voir `RELEASE_NOTES_v0.7.301_performance_gros_projets.md`.

## Ajout — Catégorie « Dessin & cartographie » : 18 composants, éditeur de dessin, aperçu interactif (sans changement de version)
- Type natif `drawing` (scène SVG assainie) ; éditeur modal ; main levée, légendes à placer avec « Vérifier », repère cartésien et courbes y = f(x) (évaluateur sans `eval`), cartes avec calibrage géographique.
- Exemple `application/education/atelier-dessin-pedagogique`. Tests : +38 Studio. Limites (Flutter, site, BERKIOS CODE) : `docs/composants-dessin.md`, `RELEASE_NOTES_composants_dessin.md`.

## Ajout — Modules d'application et CetteApplication : hôte, cycle de vie, exemple `application/offline-first` (sans changement de version)
- `compiler/src/app-modules.mjs` : modules de code Core avec dépendances, cibles client/serveur, événements, tâches périodiques ; fichier optionnel `CetteApplication.bk` (configurerTheme, auDemarrage, quandPret, surChangementReseau, surErreur, avantFermeture). `publique` / `privée` sur les fonctions Core.
- Correctifs Core : affectations dans les blocs `si` / `pour` / `essayer` conservées ; `retourner` dans `essayer`.
- Studio : panneau MODULES + éditeur/vérification Core ; « module » (écran) renommé « interface » dans le dossier de projet (format 2.1, 2.0 lisible).
- Exemple : 5 modules (chemins, réseau, abonnement, synchronisation, rapports) + démo exécutable. Tests : +24 compilateur, +12 Studio. Limites et suite : `docs/modules-application.md`, `RELEASE_NOTES_modules_application.md`.

## Ajout — Jeu puzzle (taquin 4×4) : exemple `application/jeux` (sans changement de version)
- `examples/application/jeux/puzzle-taquin.berkios.json` (26 composants) généré par `scripts/build-puzzle-taquin-example.mjs` : mélange résoluble (200 glissements aléatoires depuis l'état résolu), clic ou flèches, coups, minuterie, meilleur score mémorisé.
- Tests : `studio/tests/example-puzzle-taquin.test.ts` (6). Pièges du langage relevés : l'élément quoté de `liste-contient` est un texte littéral (écrire `"{$i}"`) ; `repeter` est interdit après `alors` (passer par une fonction). Voir `RELEASE_NOTES_puzzle_taquin.md`.

## Ajout — Application d'alphabétisation syllabique : exemple `application/education` (sans changement de version)
- `examples/application/education/alphabetisation-syllabique.berkios.json` (8 interfaces, 147 composants) généré par `scripts/build-alphabetisation-example.mjs` : alphabet, syllabes consonne + voyelle (15 consonnes × 5 voyelles), 18 mots, écriture au doigt (SignaturePad), dictée au clavier, jeux « Quelle syllabe ? » et « Dans l'ordre », étoiles mémorisées. Voix : `dire` ralenti (0,8) + `dire-arreter`, grâce à la catégorie « Audio ».
- Tests : `studio/tests/example-alphabetisation.test.ts` (12 : validité, scripts sans diagnostic, navigation, parcours simulés). Les tests ont révélé deux pièges du langage, contournés dans l'exemple : la cible de `couleur` n'est pas interpolée (`t_{$k}`), et dans « `si … alors f` puis `sauf-si … alors g` » la seconde condition est évaluée **après** la fin (attente comprise) de `f` : calculer un drapeau d'abord.
- Limites : voix non portée en Dart (application Flutter muette), SignaturePad uniquement dans le Studio. Voir `RELEASE_NOTES_alphabetisation.md`.

## Ajout — « Audio » : 20 commandes BERKIOS CODE ; `dire` et `bip` regroupées (sans changement de version)
- `studio/src/model/audio-engine.ts` : moteur pur de notes (La4 = 440 Hz, noms français et anglais, altérations), mélodies et formes d'onde ; hôte optionnel `ScriptHost.sound`.
- Catégorie « Audio » : parole (`dire`, `dire-arreter`, `voix-liste`, `voix-choisir`…), `bip`, `note-jouer`, `melodie-jouer`, `note-frequence`, lecteur (`son-jouer`, `son-pause`, `son-position`…), `volume-son`, `sons-arreter`. Alias anglais pour chacune.
- Harmonisation : `dire` n'est plus rattachée à « Classeur Excel » (elle marche dans tout projet, avec repli sur l'ancien chemin Excel) ; `bip` quitte « Système » ; la lecture de fichiers partage le lecteur de la commande `audio`. Catalogue 589 → 607 commandes.
- Tests : `studio/tests/audio-commands.test.ts` (12). Port Dart non fait. Voir `RELEASE_NOTES_v0.7.298_audio.md`.

## Ajout — « Matrices & vecteurs » : 31 commandes BERKIOS CODE (sans changement de version)
- `studio/src/model/matrix-engine.ts` : moteur pur de calcul matriciel et vectoriel (Gauss à pivot partiel : déterminant, inverse, rang, forme échelonnée, résolution de système ; puissance, produit scalaire et vectoriel, normes, angle, projection).
- 31 commandes, catégorie « Matrices & vecteurs » (`matrice-determinant`, `matrice-inverse`, `matrice-resoudre`, `vecteur-angle`…), alias français et anglais ; catalogue 558 → 589 commandes.
- Tests : `studio/tests/matrix-commands.test.ts` (10) ; formation/08 régénérée. Port Dart non fait (aperçu du Studio seulement). Voir `RELEASE_NOTES_v0.7.297_matrices_vecteurs.md`.

## Ajout — ftpLab : client FTP / FTPS pour le Bridge (sans changement de version)

- Bibliothèque native `libraries-repo/ftplab` 1.0.0 (Node pur, sans dépendance) : 19 commandes `ftp-*` (sessions, listing, téléchargement, envoi, lecture/écriture de texte, dossiers, renommage, suppression), permissions `ftp.connect`, `ftp.read`, `ftp.write`. Branchée au Bridge par `bridge/ftplab-commands.mjs` et au registre (`system-command-registry.mjs`, `compiler/src/system-command-registry.json`).
- Sécurité : TLS explicite par défaut sans repli en clair, certificat vérifié, réseau privé refusé, adresse PASV ignorée, injection de commande refusée, fichiers locaux confinés (sans écrasement), limites de sessions et de taille.
- Tests : `libraries-repo/ftplab/test/ftplab.test.mjs` (14, serveur FTP/FTPS simulé), `bridge/tests/ftplab-commands.test.mjs` (4). Compteurs de `system-commands-extra.test.mjs` mis à jour (254 commandes supplémentaires, 313 au total). Non testé contre un serveur FTP réel.

## Ajout — uuid : identifiants uniques pour BERKIOS CODE (sans changement de version)

- Bibliothèque `libraries-repo/libraries/uuid.bkl` 1.0.0 (12 commandes en français, anglais, espagnol et swahili, aucune permission) : `uuid4`, `uuid4-hex`, `uuid-urn`, `uuid-court`, `uuid4-secure`, `uuid4-seeded`, `uuid-nil`, `uuid-max`, `uuid-valide`, `uuid-version`, `uuid-normaliser`, `uuid-egal`. Macros sur les commandes intégrées existantes ; doc `libraries-repo/docs/uuid.md`.
- Tests : `studio/tests/library-uuid.test.ts` (8). Seule la version 4 est générée ; `uuid-reproductible` n'est pas encore porté en Dart.

## Ajout — golib : chemins « pathlib » pour BERKIOS CODE (sans changement de version)
- `studio/src/model/path-engine.ts` : moteur de chemins pur (sans disque) calqué sur `PurePosixPath` / `PureWindowsPath` et `os.path` de Python 3.12 : `name`, `stem`, `suffix(es)`, `parent(s)`, `parts`, `drive`, `root`, `anchor`, `joinpath`, `with_name|stem|suffix`, `relative_to` (`walk_up`), `is_relative_to`, `match`, `full_match` (3.13), `as_posix`, `as_uri`, `is_reserved`, `normpath`, `abspath`, `relpath`, `commonpath`, `splitext`, `split`.
- 37 commandes BERKIOS CODE, catégorie « Chemins » (`chemin-element`, `chemin-assembler`, `chemin-avec-suffixe`, `chemin-relatif-a`, `chemin-scinder-ext`…, alias `pathlib-*`). Style POSIX/Windows reconnu automatiquement (`chemin-style` pour le forcer), répertoire courant virtuel (`chemin-aller`, `chemin-courant`). Le catalogue passe de 521 à **558 commandes** ; formation/08 régénérée.
- Bibliothèque `libraries-repo/libraries/golib.bkl` 1.0.0 (37 commandes au nom Python, aussi en français, espagnol et swahili, aucune permission, générée par `scripts/build-golib.py`) et doc `libraries-repo/docs/golib.md`.
- Vérification : le moteur est comparé à CPython 3.12.3 sur 2 405 opérations (`studio/tests/path-engine.test.ts`, vecteurs de `scripts/gen-path-reference.py`) ; 8 tests de bibliothèque (`library-golib.test.ts`).
- Limites : lexical uniquement (pas de `exists`/`read_text`/`mkdir` : voir la bibliothèque `fichiers`) ; port Dart non fait (aperçu du Studio seulement) ; traductions es/sw non relues.
- Voir `RELEASE_NOTES_golib.md`.

## Ajout — EasyAPI : gros volumes, Flutter, exemple client-serveur (sans changement de version)
- **Gros volumes** (`studio/src/model/rest-api-engine.ts`) : stockage indexé (accès par id en O(log n), unicité en table de hachage, index d'égalité à la demande, tri mis en cache par champ), `?limit=` jusqu'à 1000, pagination par curseur `?after=` + `next_after`, import atomique `POST /ressource/bulk` (1000 par lot), `api-donnees` jusqu'à 100 000, 1 000 000 d'enregistrements par ressource (`507` au-delà, `EASYAPI_MAX_RECORDS`), corps jusqu'à 5 Mo. Mesuré en test : 200 000 enregistrements, lecture par id, unicité et filtres indexés en moins de 100 ms.
- **Serveur exporté** : persistance par instantané + **journal** (écriture groupée 100 ms, rejeu après arrêt brutal, dernière ligne tronquée ignorée, journal corrompu = refus de démarrer, compactage au démarrage/à l'arrêt/au-delà de `EASYAPI_JOURNAL_MB`). Testé avec un vrai `SIGKILL`.
- **Serveur distant** : nouvelle commande `api-serveur` (`set-server` dans easyapi) ; `api-appeler` envoie alors de vraies requêtes HTTP (hôte `fetchApi` du Studio). 19 commandes « API REST », catalogue de 521 commandes.
- **Flutter** : les 19 commandes `api-*` dans l'interpréteur Dart (`bridge/runtime/berkios_rest_api.dart`, moteur Dart pur ; `berkios_rest_server.dart` généré par `scripts/generate-dart-rest-server.mjs` ; hôte `httpRequest` dans le générateur). **Dart non compilé ici** : tests statiques `bridge/tests/rest-api-dart.test.mjs` (dont le démarrage réel du serveur assemblé depuis le gabarit). Tables d'alias Dart régénérées (elles étaient périmées).
- **easyapi 1.1.0** : 27 commandes (`set-server`), permissions `fichiers` + `reseau`.
- **Exemple** `examples/application/api/client-serveur/` : application de tâches client-serveur (client + `serveur.mjs` + `openapi.json`), généré par `scripts/build-api-client-serveur-example.mjs`. Tests : `studio/tests/example-api-client-serveur.test.ts` (session réelle contre le serveur livré). Notes : `RELEASE_NOTES_easyapi_gros_volumes_flutter.md`.

## Ajout — pdfLab : génération de PDF par le code (sans changement de version)
- `pdflab/` : bibliothèque JavaScript (ESM, zéro dépendance, navigateur + Node) calquée sur ReportLab : `Canvas` (pdfgen), `platypus` (SimpleDocTemplate, Paragraph, Table, ListFlowable, KeepTogether, TableOfContents…), `graphics` (barres, lignes, secteurs), Code128, polices TrueType incorporées, images PNG/JPEG, signets, liens, transparence. Tests : `pdflab/tests/pdflab.test.mjs` (14).
- Commande native `pdf <action> …` (Studio) + bibliothèque `libraries-repo/libraries/pdflab.bkl` (39 commandes, permissions `impression`, `fichiers`) ; aperçu modal avec Imprimer / Télécharger. Doc : `libraries-repo/docs/pdflab.md`. Tests : `studio/tests/pdflab.test.ts` (5).
- Application `examples/application/pdf/` (« Atelier PDF » : éditeur de blocs, modèles, onglet code pdfLab, aperçu, impression, téléchargement).
- - **Limites levées** : PNG entrelacés (Adam7) ; **QR code** (`pdf-qr`) ; **chiffrement AES-128** (`pdf-proteger`, mots de passe + droits) ; **formulaires** (`pdf-champ`, `pdf-case`, `pdf-liste`) ; **polices OpenType/CFF** ; bibliothèque `pdflab` passée à **44 commandes**.
- **Runtimes** : le moteur du protocole exécute la commande `pdf` (services client `pdf.apercu/telecharger/imprimer`) ; le client Flutter générique les implémente avec le paquet `printing` (Dart non compilé ici). Exemple `examples/application/pdf/pdflab-facture.berkios.json`. Reste hors périmètre : interpréteur Dart natif des applications Flutter exportées, signatures numériques, AES-256.

## Ajout — Bibliothèque Requeto (sans changement de version)
- `libraries-repo/libraries/requeto.bkl` : 8 commandes GET (`obtenir`, `obtenir-json`, `obtenir-formate`, `champ-ou`, `parametre-url`, `obtenir-cache`, `age-cache`, `vider-cache`), fr/en/es. Doc : `libraries-repo/docs/requeto.md`. Tests : `studio/tests/library-requeto.test.ts` (15).
- Exemple `examples/application/api/` (client API, généré par `scripts/build-requeto-example.mjs`). Tests : `studio/tests/example-requeto-api.test.ts` (6).

## v0.7.295 — Programmation orientée objet
- Core (`.bks`) : constructeur, `super`, classes/méthodes abstraites, visibilité, membres statiques, propriétés get/set, polymorphisme typé (classes et interfaces). 12 tests.
- Code des composants : `classe` / `champ` / `methode` / `constructeur` / `nouveau`, `$objet.champ`, `$objet.methode`, héritage, `parent.`, statique, abstrait, prive/protege ; port Dart. 11 tests + 3 de parité.
- Voir `RELEASE_NOTES_v0.7.295_programmation_objet.md`.

## v0.7.294 — Application client-serveur, moteur d'API REST et EasyAPI
- Accueil : carte **Application client-serveur** (projet autonome marqué `architecture: "client-serveur"`).
- Moteur : 18 commandes « API REST » (19 depuis l'ajout ci-dessus) (CRUD validé, routes, clés à rôles, CORS, débit, OpenAPI 3.1, serveur Node autonome exportable). Catalogue : 520 commandes.
- Bibliothèque **EasyAPI** (`libraries-repo/libraries/easyapi.bkl`, 26 commandes, 4 langues). Voir `RELEASE_NOTES_v0.7.294_client_serveur_easyapi.md`.

## v0.7.293 — Entrées / Sorties : port Flutter (Dart)
- Les 12 commandes `entree*` / `sortie*` sont portées dans l'interpréteur Dart des applications générées (alias, syntaxes, saisie typée redemandée, `%1 %2`). `entree-oui-non` renvoie `true`/`false` comme `confirmer`. Test : `bridge/tests/script-io-dart.test.mjs`. Dart non compilé.

## v0.7.292 — Entrées / Sorties (input / output)
- 12 commandes BERKIOS CODE : `entree`, `entree-entier|nombre|date|oui-non|choix` (saisie typée validée) et `sortie`, `sortie-erreur|succes|ajouter|effacer|formater`. Catalogue : 502 commandes.
- Voir `RELEASE_NOTES_v0.7.293_entrees_sorties_flutter.md`.

## v0.7.291 — Commandes d'interface : fermer, redimensionner, plein-ecran, geometrie
- 4 commandes BERKIOS CODE pour piloter l'interface par le code (`fermer "interface_1"`, `redimensionner L H`, `geometrie L H [x y]`, `plein-ecran`), port Dart bureau. Catalogue : 490 commandes.
- Voir `RELEASE_NOTES_v0.7.291_commandes_fenetre.md`.

## v0.7.290 — Lecteur vidéo (composant, commande `video`, bibliothèque `video`)
- Nouveau composant « Lecteur vidéo » (`video`, `media.video.player`), nouvelle commande BERKIOS CODE `video` (jouer, pause, basculer, arreter, volume, position, avancer, reculer, vitesse, muet, boucle, plein-ecran, source) et variables `{video.*}` ; règles communes dans `studio/src/model/video.ts`.
- Nouvelle bibliothèque `video` 1.0.0 (24 commandes, fr/en/es/sw) et permission de bibliothèque `video` ; exemple `examples/application/media/lecteur-video.berkios.json`.
- Moteurs : Studio/Berkios Engine (aperçu `<video>`, `stream: true` sur `berkios://`), moteur BRP (`cmd video`, événement client `media`, spécification §6 ter), moteur Site (`<video>` + assets), Flutter (extension `media.video` avec `media_kit`, `BerkiosVideoHub`). `dartImports` accepte `as` / `show` / `hide`.
- Tests : `video.test.ts` (10), `example-lecteur-video.test.ts` (3), `engine-video.test.mjs` (7), `video-flutter.test.mjs` (4). Dart non compilé, rendu Studio non vérifié à l'écran, client BRP Flutter sans vidéo : voir `RELEASE_NOTES_v0.7.290_lecteur_video.md`.

## v0.7.289 — 50 commandes numériques et bibliothèque native Berkrypt
- 50 nouvelles commandes « Nombres » (statistiques, trigonométrie, tests numériques, combinatoire, finances, conversions, probabilités). Catalogue : 486 commandes. La combinatoire `P(n,k)` s'écrit `arrangements` (le nom `permutation` reste celui de Randomy).
- Nouveau paquet natif `libraries-repo/berkrypt` (bcrypt compatible Python : `hashpw`, `checkpw`, `gensalt`) et 6 commandes Bridge `berkrypt-*` (permission `security.password`). Dépendance `bcryptjs` : `npm install` dans `libraries-repo/berkrypt`.
- Corrections de vérification : registre du compilateur resynchronisé pour les 6 commandes Berkrypt (4 langues), compteurs de test du Bridge mis à jour (235 commandes supplémentaires, 294 au total), conflit `permutation` avec Randomy résolu, préfixe `2a` de `gensalt` désormais respecté.
- Voir `RELEASE_NOTES_v0.7.289_nombres_berkrypt.md`.

## v0.7.288 — 50 commandes de génération aléatoire et bibliothèque `randomy`
- 50 nouvelles commandes BERKIOS CODE (catégorie « Génération aléatoire ») : graine et état du générateur, entiers, lois de probabilité, listes (choix, échantillon, mélange, tirage sans remise), dés, cartes, loto, texte, identifiants, dates et heures, et 3 commandes cryptographiques. Catalogue : 436 commandes.
- Nouveau moteur `studio/src/model/random-engine.ts` : Mersenne Twister MT19937 aux algorithmes de CPython — même graine, mêmes tirages que `random` de Python (vérifié contre CPython 3.13).
- Nouvelle bibliothèque `randomy` 1.0.0 (`libraries-repo/libraries/randomy.bkl`, `libraries-repo/docs/randomy.md`) : 30 commandes au nom Python (seed, randint, randrange, choice, choices, sample, shuffle, gauss, binomialvariate, getstate…) en fr/en/es/sw.
- Tests : `random-commands.test.ts` (15), `library-randomy.test.ts` (7). Dart non porté. Voir `RELEASE_NOTES_v0.7.288_randomy_50_commandes_aleatoires.md`.

## v0.7.287 — Image d'arrière-plan des interfaces ; accueil Mode Excel
- Propriétés d'interface : image d'arrière-plan avec mode de taille (remplir, ajuster, étirer, taille réelle), alignement 3×3, mosaïque et opacité ; rendue dans le Studio, l'application Flutter et le site web.
- Accueil : « Application avec Excel » ouvre d'abord « Paramètres du projet » (nom, logo, description…), puis la connexion au classeur.
- Voir `RELEASE_NOTES_v0.7.287_interface_image_fond.md`.

## v0.7.286 — Mode Excel : CRUD complet dans le classeur
- Bouton « Ajouter » d'un formulaire : contrôle des doublons (clé primaire, champs « Valeur unique », login/e-mail/matricule d'un modèle de comptes), écriture à la ligne suivante, message « ligne N, prochaine ligne N+1 », formulaire vidé, curseur sur le champ fautif en cas de refus.
- Éditeur de modèle : réglage « Valeur unique (sans doublon) » (Auto / Oui / Non) ; le bouton « + » d'un tableau lié n'écrit plus de ligne vide fantôme.
- 7 commandes BERKIOS CODE `enregistrement-*` (chercher, ajouter, ajouter-unique, modifier, supprimer, compter, prochaine-ligne) pour toute feuille, avec port Dart. Catalogue : 386 commandes.
- Tests : 14 nouveaux (moteur), 5 (Studio) ; Dart non compilé. Voir `RELEASE_NOTES_v0.7.286_excel_crud_complet.md`.

## v0.7.284 — Excel Cloud : hachage des champs sensibles
- Nouveau traitement par champ sensible : `reject` (défaut), `hash` (scrypt N=2^15, r=8, p=3, sel par valeur, format `$scrypt$…`) ou `discard`. Choix dans le Studio (étape Plan) ou via `sensitiveMode` dans le mapping.
- Hachage par lot avant écriture ; aucun clair dans la base, le journal, le row-map ni les rapports (empreinte de ligne par HMAC éphémère). Résumé `protectedFields` dans le rapport.
- Route `POST …/imports/:id/verify-secret` (`by` : colonne de recherche pour les tables sans clé Excel ; valide/non valide, réponse identique pour inconnu/faux, verrou persistant 5 échecs/15 min) et formulaire « Tester un mot de passe » dans le Studio.
- Serveur : classeur en clair supprimé après une importation terminée qui protège des champs ; 409 `WORKBOOK_DELETED` ensuite.
- Tests : moteur 42/42 (dont 11 nouveaux), serveur 23/23, Studio hosting 21/21, parcours Chromium avec import réel PostgreSQL. Voir `RELEASE_NOTES_v0.7.284_excel_cloud_hachage.md`.

## v0.7.283 — 100 commandes métier et dix nouveaux exemples
- Ajout de 100 commandes exécutables au moteur BERKIOS CODE des composants, avec alias français et anglais.
- Ajout de dix catégories métier : sécurité, géographie, santé/laboratoire, finance, statistiques, réseau/API, documents, commerce/logistique, pédagogie et agriculture/environnement.
- Ajout de dix projets importables dans `examples/domaines-metier/`.
- Génération du catalogue de formation complet (379 commandes), documentation, tests de parsing et tests d’exécution métier.
- Préservation des commandes historiques et vérification de l’absence de collisions d’alias.

## v0.7.281 — Émulateur mobile LAN et sessions multi-appareils
- Ajout du module `studio/emulateur/` : sessions locales protégées par jeton aléatoire, URL LAN, QR Code, copie du lien et suivi de plusieurs appareils.
- Le serveur Vite écoute sur `0.0.0.0` pour permettre l’accès depuis Android et iPhone sur le même réseau Wi-Fi.
- Le runtime mobile charge le projet en mode lecteur BERKIOS ; les sauvegardes du Studio incrémentent la version de session et déclenchent le rechargement des appareils connectés.
- Documentation : `studio/EMULATEUR_MOBILE.md`.
- Limites de cette étape : synchronisation par interrogation HTTP (WebSocket à intégrer ensuite), pas encore de console d’erreurs mobile dans le Studio. Le QR Code utilise une bibliothèque chargée depuis CDN ; le lien reste disponible si le CDN est inaccessible.

## v0.7.280 — Responsive : tous les composants
- Chaque composant réagit à la largeur de son propre cadre (container query `wc`) : libellés, cases, boutons radio, curseur (la glissière était invisible), KPI, graphiques, onglets (les verticaux étaient rendus en colonne), navigation, calculatrice, dialogues, bouton à icône.
- Moteur d'ancrage : plus de débordement horizontal sur une fenêtre plus étroite que le canevas ; `max-width:100%` en mode flex.
- Flutter : onglets verticaux repliables (< 360 px), dialogue d'édition à largeur bornée.
- Chromium : débordements 9 → 2 sur 65 cas ; Studio 988/1001 (mêmes 13 échecs qu'avant). Studio non lancé, Dart non compilé ; voir `RELEASE_NOTES_v0.7.280_responsive_tous_composants.md`.

## v0.7.279 — Studio : Excel Cloud exécuté depuis le Studio (sur le serveur VPS)
- Le serveur `berkios_server` expose maintenant Excel Cloud (`/admin/v1/excel-cloud/*`) : téléversement du classeur, analyse, plan PostgreSQL modifiable, simulation sans écriture, importation en arrière-plan avec progression, reprise après interruption, rapports JSON/Markdown. L'adresse de PostgreSQL (`BERKIOS_EXCELCLOUD_DATABASE_URL`) ne quitte jamais le serveur.
- Onglet « Excel Cloud » du Studio refait : parcours Classeur → Plan → Simulation → Importation (clé primaire, types, relations, motifs de rejet, champs sensibles, barre de progression, reprise).
- Tests : 8 serveur (dont import réel dans PostgreSQL 16) + 3 Studio ajoutés ; essai de bout en bout dans Chromium (import réel de 19 lignes, clés étrangères posées). Lecture réelle `.xlsx` (SheetJS) et paquet `pg` non exécutés ici ; voir `RELEASE_NOTES_v0.7.279_excel_cloud_depuis_le_studio.md`.

## v0.7.278 — BERKIOS Python Bridge

- Ajout du package `berkios_python` : import statique non destructif, détection Flet/PySide6, manifeste et CLI.
- 3 tests unitaires validés.
- L'intégration de l'éditeur/exécuteur dans le Studio et la conversion visuelle restent à réaliser.

## v0.7.277 — BERKIOS Excel Cloud Intelligence Engine
- Analyseur Excel v2 : sélection multi-candidats des en-têtes, détection prudente des clés, inventaire des dépendances de formules inter-feuilles et détection des noms définis `#REF!`.
- Mapping PostgreSQL plus sûr : numéros, téléphones, références et identifiants conservés en `TEXT`; les champs de mot de passe sont identifiés comme sensibles.
- Importateur : blocage des valeurs sensibles non transformées et absence de valeurs brutes dans les rapports d'importation.
- Version de distribution réalignée de façon centralisée : `VERSION.txt`, Studio, Bridge, bannière et manifeste Office synchronisés en v0.7.277.
- Tests Cloud : 22 réussis, 0 échec, 9 tests PostgreSQL ignorés faute de serveur de test. Installation npm expirée dans cet environnement ; le test réel de `FACTURE.xlsm` reste à exécuter avec les dépendances installées. Voir `RELEASE_NOTES_v0.7.277_excel_cloud_intelligence.md` et `excel_engine/CLOUD_ENGINE_PHASE4.md`.

## v0.7.276 — Studio : interfaces d'hébergement
- Page « Hébergement » du Studio (ruban Déploiements ou `#/hebergement`) : connexion au serveur, applications hébergées (démarrer, arrêter, redémarrer, journaux, mise à jour du schéma, suppression confirmée), déploiement du projet avec clés d'API, et guide Excel Cloud en cinq étapes.
- Plan de contrôle `berkios_server` : CORS opt-in (`BERKIOS_SERVER_CORS_ORIGINS`), fermé par défaut.
- Tests : 15 Studio + 1 serveur ajoutés ; essai de bout en bout dans Chromium contre le vrai plan de contrôle (Docker simulé). Docker/VPS réels non testés ; voir `RELEASE_NOTES_v0.7.276_interfaces_hebergement.md`.

## v0.7.275 — BERKIOS Excel Cloud Engine : importation initiale Excel → PostgreSQL
- Importation des lignes Excel dans PostgreSQL : validation préalable en mémoire, lots transactionnels, reprise exacte après interruption (testée avec `kill -9` sur un vrai PostgreSQL 16), verrou contre les imports simultanés.
- Identifiants Excel préservés, relations vérifiées (cascade) puis posées comme clés étrangères PostgreSQL, doublons et données invalides rejetés avec rapport JSON/Markdown et journal persistant.
- Table `_berkios_row_map` : correspondance enregistrement PostgreSQL ↔ feuille et ligne Excel, écrite dans la même transaction que l'enregistrement.
- CLI `npm run cloud:import` avec `--dry-run`. Limites : client PostgreSQL de test minimal (pas le paquet `pg`) et lecture .xlsx réelle non exécutée (dépendance `xlsx` absente) ; voir `excel_engine/CLOUD_ENGINE_PHASE3.md`.

## v0.7.274 — BERKIOS Excel Cloud Engine : schéma PostgreSQL et API CRUD
- Génération d’un plan PostgreSQL relisible depuis l’analyse Excel : schémas par entreprise, tables typées, clés primaires, index et mapping manuel.
- Provisionnement transactionnel via pool PostgreSQL injecté ; aucun paquet PostgreSQL obligatoire dans Excel Engine.
- Dépôt CRUD avec pagination, filtres paramétrés et contrôle optimiste de version pour éviter les écrasements concurrents.
- Routes HTTP Express-compatibles avec authentification et autorisation obligatoires ; erreurs internes masquées.
- Tests Cloud Engine : 10/10 réussis avec pool simulé. Suite Excel Engine : 390/400 dans cet environnement (dépendance `cfb` absente, import TypeScript direct non pris en charge et 3 tests du moteur de formules à investiguer). Aucun PostgreSQL réel provisionné ; import initial des lignes Excel reporté à la phase suivante.

## v0.7.273 — Correctif de compilation Flutter Windows (`_num`)
- Cause : le helper `_num` n'existait que comme méthode statique de `_BerkiosGameCanvasPainter`, alors que le rendu des tableaux (v0.7.267 à 271) l'appelle depuis `_BerkiosRuntimeHomeState` : `flutter build windows` échouait (« The method '_num' isn't defined for the type '_BerkiosRuntimeHomeState' » + inférence `max`).
- Correctif : méthode `_num` ajoutée à `_BerkiosRuntimeHomeState`. Test de non-régression ajouté.
- Contient le correctif v0.7.272 (images Excel dessinées dans Flutter).

## v0.7.272 — Flutter : toutes les images Excel importées sont dessinées
- Cause : une image ou un groupe (icône + libellé) auquel une macro est affectée est importé comme composant `button` ; le code Flutter généré ne dessinait les images Excel (`excelDrawing`) que pour les composants de type `label`. Tous les boutons-images de l'ACCUEIL, STOCK, VENTE, FACTURE et PARAMETRE s'affichaient donc comme de simples boutons portant le nom de l'objet (« Image 5 », « ACCUEIL »…).
- Flutter : le cas `button` teste d'abord le dessin Excel ; s'il existe, l'image (ou le groupe image + texte) est dessinée, reste cliquable (action + événement `click`, donc la macro traduite) et expose un libellé d'accessibilité. Un bouton ordinaire reste un bouton Material.
- Vérifié sur MA_BOUTIKA_FACTURE_corrige.berkios : 23 images du classeur FACTURE AUTOMATISEE.xlsm, toutes extraites et référencées, + l'image de fond du UserForm ; 24 médias embarqués dans l'application générée, 25 widgets image/groupe désormais dessinés.
- Test de non-régression ajouté (widgets `button` avec image, image par `assetId`, groupe, bouton ordinaire). 45 tests générateur réussis.
- Non exécuté ici : `flutter analyze` et build Flutter (SDK absent de cet environnement).

## v0.7.271 — Tab ajoute une ligne (correctif) + fusion du patch v0.7.270
- Fusion du patch v0.7.270 (Tableau = vrai DataTable) dans la v0.7.269.
- Correctif de compilation du patch 270 : `Widget` inconnu dans `captureTableColumnWidths` (→ `BerkiosWidget`) ; `tsc` échouait donc dans `npm run build`.
- Tab sur la dernière cellule : l'option n'était proposée qu'en mode Excel et exigeait « édition directe » (`tableCellEditing`) ; « Cellules modifiables directement » (`tableEditable`) ne la déclenchait jamais. Les deux réglages sont maintenant équivalents (`tableIsEditable`), l'option est visible dans tous les modes et l'activer active l'édition.
- Studio : navigation Tab / Maj+Tab cellule par cellule (fin de ligne → ligne suivante), le focus n'est plus piégé en fin de tableau ; nouvelle fonction commune `appendTableRow` (modèle lié ou lignes saisies) : dernière page en cas de pagination, focus et défilement vers la première cellule de la nouvelle ligne ; bouton « + Ajouter une ligne » pour un tableau lié vide.
- Flutter : mêmes règles (`tableEditable` accepté), focus automatique de la nouvelle ligne, saut à la dernière page, ordre chronologique pour les tableaux liés avec Tab, bouton « Ajouter une ligne » si le tableau lié est vide.
- Ajout par Tab sur un modèle à champ obligatoire (ex. clé primaire `numero`) : numéro suivant / date du jour pré-remplis au lieu d'un refus silencieux (Studio + Flutter).
- Tests : 14 tests Studio ciblés, 44 tests générateur réussis (17 échecs préexistants dans la suite Studio complète, identiques à la v0.7.269).

## v0.7.270 — Tableau = vrai DataTable, sans cadre, texte cohérent
- Studio : le tableau devient un `<table>` (thead/tbody/colgroup) dans un conteneur défilant, en-tête collant, responsive (défilement ou cartes empilées sous 520 px).
- Suppression de l'encadrement du composant (bordure du widget, marge, ombre) ; bordure extérieure du tableau désactivée par défaut ; bordures dessinées une seule fois sur la grille.
- Correction de la taille du texte : en-têtes, cellules et saisies suivent la taille du composant (`.fake-table { font-size: 12px }` supprimé).
- Redimensionnement de colonne : seules les largeurs réellement affichées sont figées, la colonne tirée seule change.
- Flutter : DataTable dans un LayoutBuilder (remplissage de la largeur, défilement, mode cartes), plus de bordure autour du widget tableau.

## v0.7.269 — Ajout de lignes par Tab, Arial Black, casse et bordures corrigées
- Tableaux : nouvelle option `tableAddRowOnTab` ; dans la dernière cellule de la dernière ligne, Tab ajoute une ligne lorsque l’édition des cellules est active. Pris en charge dans le Studio et le runtime Flutter généré ; les validations des modèles restent actives.
- Typographie : ajout de la police Arial Black et des transformations de casse (majuscules, minuscules, première lettre en majuscule).
- Largeur des colonnes : la mesure automatique utilise une taille typographique de référence fixe, y compris le padding, afin que l’agrandissement du texte ne fasse plus grandir la colonne ; le contenu revient à la ligne.
- Bordures : correction du Studio pour dessiner le contour extérieur et les séparations horizontales/verticales sur la grille réelle, sans doubles cadres autour de chaque cellule.
- Tests ciblés : 8 tests Studio et 42 tests générateur réussis. La compilation Studio nécessite Vite (non présent dans cet environnement) ; l’analyse Flutter nécessite le SDK Flutter.

## v0.7.267 — Tableaux adaptatifs et mesure typographique
- Studio : mesure des textes par Canvas avec la police réelle, cache des mesures et échantillonnage borné des grands jeux de données.
- Colonnes : dimensionnement automatique, responsive ou manuel ; largeur min/max configurables et anciennes largeurs manuelles conservées.
- Cellules : fin de la troncature systématique, retour à la ligne et hauteur automatique des lignes.
- Flutter : colonnes intrinsèques mesurées par le layout Flutter, largeur maximale configurable, édition multiligne et lignes extensibles.
- MA_BOUTIKA : STOCK passe en grille Excel sans recherche ni pagination par défaut ; actions Modifier/Supprimer masquées.
- Tests ciblés : TypeScript Studio + 63 tests Studio + test de génération Flutter réussis. La compilation Flutter native reste à faire sur une machine équipée du SDK Flutter.

# CHANGELOG

## v0.7.263 — Classeur Flutter : impression/PDF, persistance, voix, saisie liée
- `feuille-imprimer` / `feuille-exporter-pdf` fonctionnent dans l'application Flutter (zone d'impression, fusions, largeurs, styles de base ; paquets `pdf` + `printing`) au lieu de lever une erreur.
- Les modifications du classeur sont conservées d'un lancement à l'autre (état JSON avec empreinte du classeur, sauvegarde différée, écriture à `classeur-enregistrer` et avant `application-quitter`).
- `dire` lit le texte à voix haute (`flutter_tts`) ; un champ de saisie lié à une cellule (`excelCell`) réécrit la cellule.
- Non compilé ici (pas de SDK Dart/Flutter) : voir les limites dans `RELEASE_NOTES_v0.7.263_flutter_impression_persistance_voix_saisie.md`.

## v0.7.262 — Classeur Excel embarqué dans les applications Flutter
- Le Bridge embarque le classeur importé (valeurs, formules, tableaux, état des feuilles) dans l'application Flutter générée et le pilote avec un hôte Dart (`berkios_excel_host.dart`, port de `excel-script-host.mjs`) au-dessus du magasin de cellules et du moteur de formules Dart existants (jusque-là non branchés).
- Les commandes `cellule-*`, `table-*`, `ligne-supprimer`, `feuille-activer`, `application-*`, `interface-fermer` s'exécutent dans l'application exportée : la connexion UserForm1 de FACTURE AUTOMATISEE (recherche dans le tableau UTILISATEUR) devient possible.
- Composants liés : étiquettes `excelCell` et tableaux `excelRange` lisent le classeur embarqué (filtre du tableau appliqué).
- Détails : `RELEASE_NOTES_v0.7.262_classeur_excel_flutter.md`.

## v0.7.261 — Interface de lancement des applications importées d'Excel (fusion v0.7.259 + v0.7.260)
- Fusion : v0.7.259 (impression PDF de feuille) + patch v0.7.260 (filtre des tableaux Excel importés) ; déclaration de type `filterOfRange` / `matchesFilterValue` ajoutée à `excel-script-host.d.mts`.
- Studio, mode Application : le UserForm lancé par `Workbook_Open` (UserForm1 de FACTURE AUTOMATISEE) s'ouvre **seul**, comme interface de lancement, et non plus en fenêtre modale par-dessus ACCUEIL.
- `Unload Me` puis `Sheets("ACCUEIL").Activate` : la connexion est quittée vers l'accueil sans fermer l'application ni empiler l'écran de connexion.
- Flutter (Bridge) : l'interface principale non-page est l'écran de lancement ; fermer / retour mènent à la première page (`homeInterfaceId`) ; la fenêtre de bureau reprend la taille de l'accueil ; `form.close` et `sheet.activate` sont pris en charge sans classeur embarqué.
- Détails : `RELEASE_NOTES_v0.7.261_interface_lancement_excel.md`.

## v0.7.260 — Filtre des tableaux Excel importés
- Le filtre `table-filtrer` / `table-filtre-effacer` (VBA AutoFilter / ShowAllData) est maintenant appliqué à l'affichage du composant tableau (feuille VENTE de FACTURE AUTOMATISEE) : égalité sans casse, nombre contre texte, jokers `*` `?`, critère vide = tout afficher.
- La feuille active du classeur suit l'interface affichée : `Range("G6")` sans feuille lit la feuille courante.
- Détails : `RELEASE_NOTES_v0.7.260_filtre_tableau_excel.md`.

## v0.7.252 — Navigation clavier et presse-papiers du tableau Excel
- Navigation de cellule avec `Tab` / `Shift+Tab` en complément des flèches directionnelles.
- Sélection rectangulaire de plusieurs cellules avec `Shift+clic` ; la plage est visuellement mise en évidence.
- `Ctrl+C` / `Cmd+C` copie la plage sélectionnée au format TSV, compatible avec un collage dans un tableur.
- `Ctrl+V` / `Cmd+V` colle une matrice TSV dans les cellules lorsque l'édition du tableau est activée ; chaque cellule cible déclenche la validation habituelle.
- Les raccourcis restent limités au tableau ciblé et ne remplacent pas le comportement du presse-papiers hors grille.
- Tests : `tsc --noEmit -p studio/tsconfig.json` et `node --check bridge/generator.mjs` réussis.


## v0.7.245 — VBA importé traduit en code de composant
- Nouveau traducteur `excel_engine/src/vba-component-translator.mjs` : chaque procédure VBA devient une fonction BERKIOS CODE (`If/Else` → fonctions auxiliaires, `Exit Sub` → drapeau, objets résolus à la traduction). Ce qui ne se traduit pas reste en commentaire `# VBA non traduit` avec un diagnostic d'erreur ; rien n'est exécuté ni deviné.
- Nouvelle liaison `excel_engine/src/macro-binding.mjs`, appelée par `convertWorkbook` (option `translateVba:false` pour l'éviter) : macro affectée à un bouton/image/groupe → `quand clic` du composant ; `Bouton_Click` d'un UserForm → composant ; `Workbook_Open` → `quand chargement` ; `UserForm_QueryClose` → `quand fermeture` ; `Workbook_BeforeClose` appelé par `application-quitter`. Les fonctions utiles sont placées dans le code de chaque interface (bloc repéré, idempotent). Rapport complet dans `excelTranslation.componentCode`.
- 27 nouvelles commandes « Classeur Excel » (catalogue Studio : 278 commandes ; Dart : 311 identifiants) : feuille-activer, feuille-visibilite, feuille-exporter-pdf, cellule-ecrire/lire/vider/selectionner/decaler, table-compter/maximum/minimum/somme/moyenne, table-ligne-ajouter, table-cellule-ecrire, table-chercher, ligne-supprimer, table-trier/filtrer/filtre-effacer, classeur-enregistrer/chemin, application-quitter/visible/option, dire, interface-fermer. Hôte de référence : `excel_engine/src/excel-script-host.mjs`.
- Nouvel événement d'interface « quand fermeture » (`$modefermeture`), côté Studio et interpréteur Dart.
- Studio : `main.ts` fournit l'hôte classeur aux scripts d'un projet importé et exécute « quand fermeture ». Dart : interpréteur aligné ; l'hôte de l'application Flutter générée signale que le classeur n'y est pas embarqué.
- Les événements « actions déclaratives » de l'import initial sont conservés pour mémoire, marqués `supersededBy`.

## [0.7.244] - 2026-11-03
- Import des composants de chaque feuille « à leur place » : positions calculées avec les vraies largeurs de colonnes et hauteurs de lignes (colonnes/lignes masquées comprises) au lieu d'une grille fictive 64 × 24 px (`excel_engine/src/sheet-layout.mjs`).
- Choix de la navigation à l'import : **automatique** (barre latérale générée) ou **manuelle** (aucune barre, interface telle qu'importée). Page de choix dans le Studio (web et desktop), option `--navigation=auto|manual` en CLI.
- Mode manuel : tableaux à leur plage réelle, cellules (texte, police, couleur, fond, alignement), bandeaux de lignes/colonnes et cellules colorées reproduits depuis le paquet OOXML (`excel_engine/src/sheet-styles.mjs`).
- Boutons dessinés (images, groupes) reliés à leur interface via la macro associée, lue statiquement (corps VBA, appels imbriqués, nom de procédure) ; une macro protégée par mot de passe n'est jamais câblée automatiquement.
- Correctif Studio : `parseProject` supprimait `excelDrawing` et `excelMediaRegistry` — les images, icônes et groupes importés disparaissaient à l'ouverture du projet.
- Correctif moteur : `extractProcedureBodies` n'était pas exporté par `workbook-startup.mjs` (le convertisseur ne se chargeait pas).

## [0.7.243] - 2026-11-02
- Import direct des UserForms depuis `vbaProject.bin` : décodeur MS-OFORMS (`excel_engine/src/msforms-designer.mjs`) raccordé à la CLI/bridge (`converter.mjs`) et à l'import navigateur du Studio (`excel-import-browser.ts`). Plus d'export Excel ni de script externe pour retrouver contrôles, positions, légendes et polices.
- Le Studio lit désormais aussi les modules VBA du `.xlsm` importé et propose l'interface de démarrage (Workbook_Open / Auto_Open) pour le navigateur.
- Un UserForm n'est « complet » que si tous ses contrôles sont décodés et sans avertissement ; sinon la couverture VBA reste « inventoried » et les flux binaires sont conservés.
- Dépendance `cfb` ajoutée au Studio. Outils `export-vba-project.ps1` et `VbCodeExtractor.py` conservés dans `tools/excel-vba/` comme références de vérification.

## [0.7.239] - 2026-11-02
- Groupes Excel reconstruits comme composants composites récursifs avec couches image/texte.
- Conservation des transformations locales, rotations, retournements et ordre de superposition OOXML.
- Rendu Studio des couches composites et maintien des références au registre central des médias.
- Les macros restent des métadonnées inactives jusqu'à validation explicite.

## [0.7.238] - 2026-11-02
- Registre central dédupliqué des images Excel et références de médias réutilisables.
- Reconstruction des groupes de dessins et conservation des dimensions OOXML réelles.

## v0.7.237 — Renforcement de la traduction statique VBA

- Normalisation des continuations de ligne VBA (`_`), des instructions séparées par `:` et des commentaires inline sans découper les chaînes.
- Reconnaissance des boucles `For Each`, des constantes, des redimensionnements et effacements de tableaux.
- Conversion candidate des affectations de propriétés d’objets et amélioration des `If` monolignes.
- Ajout de tests de non-régression pour les instructions composées, les chaînes contenant `:` et les boucles de collection.
- Toute traduction reste statique, accompagnée de diagnostics lorsque la sémantique ou le runtime doit être vérifié ; aucune macro n’est exécutée automatiquement.

## v0.7.236 — Traçabilité VBA et événements XLSM

- Reconnaissance élargie des événements Workbook, Worksheet, UserForm et contrôles (clavier, souris, focus, mise à jour, cycle de vie).
- Toute instruction d'événement non convertie en action BERKIOS sûre est désormais signalée avec sa ligne source, sans perte silencieuse.
- Correction de la détection des designers UserForms dans les stockages CFB ; les flux binaires `f` / `o` sont préservés dans le projet converti.
- Les événements et macros restent désactivés jusqu'à validation explicite ; le décodage visuel complet des designers UserForms reste à terminer.

## v0.7.235 — Import des images et dessins XLSM

- Les images référencées par les dessins OOXML sont incorporées dans les interfaces BERKIOS en données locales autonomes, sans dépendre du classeur source.
- Le Studio web importe les images des objets `pic`, leurs descriptions et leurs ancrages ; le rendu affiche les images dans les composants générés.
- L'import desktop incorpore également les médias du package XLSX/XLSM aux composants d'interface.
- Ajout de diagnostics explicites lorsque le navigateur n'expose pas les parties OOXML brutes.
- Les UserForms intégrés au binaire VBA restent à extraire via les fichiers `.frm/.frx` exportés : les événements VBA ne sont jamais exécutés automatiquement.

## v0.7.234 — Import des interfaces XLSM

- Conversion des libellés des formes et groupes de dessin Excel en composants d’interface BERKIOS dans les chemins desktop et navigateur.
- Lecture des parties OOXML de dessin via les fichiers ZIP bruts de SheetJS dans le Studio web.
- Préservation des ancrages des objets groupés et navigation entre feuilles lorsque le libellé correspond à une feuille.
- Les macros restent désactivées et soumises à validation.

## v0.7.233
- Ajout des composants déclaratifs réutilisables, propriétés, instanciation et préfixage des widgets.

# Changelog

## v0.7.232 — Écrans déclaratifs modulaires

- Ajout de `screens[].file` dans `berkios.project.json` pour compiler des interfaces depuis des fichiers `.bk` dédiés.
- Assemblage automatique des interfaces modulaires avec le projet principal, déduction d'`interfaceId` et surveillance des fichiers pour le rechargement à chaud.
- Validation des chemins, erreurs de compilation et identifiants d'interface dupliqués.

## 0.7.206 — Éditeur visuel des conditions et actions ciblées

- Ajout de conditions visuelles par composant : égalité, différence, contient, comparaisons numériques, vrai/non vide et vide.
- Ajout des actions visuelles pour définir, augmenter ou diminuer la valeur d’un composant cible.
- Conservation du format JSON historique et de son exécution dans le moteur d’événements.

## v0.7.205 — Éditeur visuel des événements
- Ajout d’un éditeur d’actions dans les propriétés des composants.
- Ajout et suppression d’événements depuis une interface guidée.
- Conservation de la configuration JSON avancée et compatibilité descendante.

## 0.7.204 — commandes natives reliées aux événements et aux données

- Ajout de l'action d'événement `berkios-command` dans Studio.
- Raccordement des commandes CRUD et de recherche au stockage réel des modèles (SQLite desktop, Excel importé, stockage navigateur).
- Raccordement de la navigation d'interface et des notifications au runtime Studio.
- Arguments dynamiques `{{NomDuComposant}}` et `{{__date_aujourdhui}}`.
- Tests de l'adaptateur hôte.

## v0.7.203 — Exécution native des commandes applicatives dans BERKIOS Core

- Les 100 commandes applicatives sont désormais appelables depuis les programmes `.bks`, via leur identifiant avec underscores (ex. `texte_majuscules`) ou `commande("texte-majuscules", ...)`.
- Le runtime utilise le registre pour valider les identifiants et permet à Studio/Bridge de fournir un gestionnaire d’exécution pour les actions d’interface.
- Les valeurs dictionnaire de BERKIOS Core sont converties en objets simples avant les commandes de données.
- Exemple ajouté : `compiler/examples/core/commandes_applicatives_natives.bks`.
- Tests ciblés et suite complète exécutés : 128 tests réussis.

## v0.7.202 — 100 commandes applicatives BERKIOS

- Ajout de 100 commandes applicatives au registre système.
- Exécution navigateur pour texte, calculs, dates, validation, données, formulaires, navigation déclarative, rapports et JSON.
- Ajout de tests ciblés ; suite complète : 128 tests réussis.

## v0.7.194 — Commandes de gestion de projet et de build
- 22 commandes système (registre du Bridge, 4 langues, permissions dédiées) : version, build, variables d'environnement, feature flags, assets, dépendances, paquets, signature, publication, génération de changelog, migrations de schéma. Rien n'est exécuté directement : paquets, publication et migrations passent par des adaptateurs de l'hôte ; `publier-application` est en simulation par défaut. Voir `RELEASE_NOTES_v0.7.194-commandes-projet-build.md` et `docs/COMMANDES_PROJET_BUILD.md`.
- Numéros de version harmonisés : `VERSION.txt`, Studio, Bridge, README, bannière du Studio et add-in Office sont tous en 0.7.194 ; nouveau script `scripts/sync-version.mjs` pour les propager depuis `VERSION.txt`.

## v0.7.193 — Composants composites
- Enregistrement d'une sélection de plusieurs composants comme un seul modèle composite, positions relatives conservées ; insertion en une opération et mise à jour propagée par index de membre. Modèles simples et projets existants inchangés. Voir `RELEASE_NOTES_v0.7.193-composite-components.md`.

## v0.7.192 — Sécurité avancée, `naviguer-vers`, thème runtime, copier/coller de style
- Bridge : 21 commandes de sécurité applicative (chiffrement symétrique, signatures, jetons, sessions, CSRF, limitation de tentatives, verrouillage de compte, audit, masquage) ; registre porté à 216 commandes. Voir `RELEASE_NOTES_v0.7.192-securite-avancee-naviguer-vers.md`.
- Les jetons de design sont appliqués à l'aperçu Web et au générateur Flutter (`ThemeData` clair/sombre). Voir `RELEASE_NOTES_v0.7.192-theme-runtime.md`.
- Inspecteur : « Copier le style » / « Coller le style » entre composants. Voir `RELEASE_NOTES_v0.7.192-copier-coller-style.md`.

## v0.7.191 — Panneau de thème, commandes de compte Passo
- Studio : bouton « Design app » et panneau de thème (préréglages, mode clair/sombre/automatique), enregistré dans `BerkiosProject.designTheme`. Voir `RELEASE_NOTES_v0.7.191-theme-application-studio.md`.
- Passo : `passo-mot-de-passe-changer` et `passo-sessions-purger`. Voir `RELEASE_NOTES_v0.7.191-passo-commandes-compte.md`.

## v0.7.190 — Jetons de design, Passo natif finalisé
- Modèle `designTheme` facultatif et référentiel `design-tokens.json` ; les projets sans thème se chargent avec le thème par défaut. Voir `RELEASE_NOTES_v0.7.190-design-tokens.md`.
- Passo déclaré bibliothèque native (`passo.manifest.json`, 13 commandes à ce stade), mise à niveau automatique des empreintes faibles. Voir `RELEASE_NOTES_v0.7.190-passo-finalisation-native.md`.

## v0.7.189 — Utilitaires UI avancés
- Fonctions réutilisables : interrogation de grille et de calendrier, contraste WCAG, graphique SVG à barres. Voir `RELEASE_NOTES_v0.7.189_ui-advanced.md`.

## v0.7.188 — Appareil & capteurs, UI interactive
- 21 commandes appareil/capteurs déléguées à un `deviceAdapter` fourni par l'hôte (erreur 501 sans adaptateur). Voir `RELEASE_NOTES_v0.7.188-appareil-capteurs.md`.
- Kanban par glisser-déposer et clavier, calendrier triable et filtrable. Voir `RELEASE_NOTES_v0.7.188_INTERACTIVE_UI.md`.

## v0.7.187 — Contrats de modules
- Contrat public des interfaces conservé au parsing et à la sérialisation ; arguments `args` des actions d'ouverture conservés. Voir `RELEASE_NOTES_v0.7.187_module-contracts-tests.md`.

## v0.7.186 — Passo natif, UI avancée visuelle
- Passo limité à PBKDF2-HMAC-SHA256 via `node:crypto` (bcrypt et Argon2 retirés) ; comptes et sessions SQLite. Voir `RELEASE_NOTES_v0.7.186-passo-native.md`.
- Rendu visuel des commandes UI avancées (grille, graphique SVG, Kanban, calendrier, carte en liste). Voir `RELEASE_NOTES_v0.7.186-ui-avancee-visuels.md`.

## v0.7.185 — Passo, UI avancée en aperçu Web, CLI concurrence
- Bibliothèque Passo (hachage et vérification de mots de passe) et sa finalisation. Voir `RELEASE_NOTES_v0.7.185-passo-mots-de-passe.md` et `RELEASE_NOTES_v0.7.185-passo-finalisation.md`.
- Commandes UI avancées reliées à l'hôte Web du Studio. Voir `RELEASE_NOTES_v0.7.185-ui-avancee-runtime.md`.
- `berkios concurrence` / `berkios concurrency` dans la CLI du compilateur. Voir `RELEASE_NOTES_v0.7.185_compilateur_runtime_concurrence.md`.

## v0.7.184 — Commandes UI avancées
- 25 commandes ajoutées au langage de scripts des composants (navigation, modales, onglets, tableaux, graphiques, cartes, Kanban, calendrier, toast, accessibilité, thème) via `ScriptHost.uiCommand`. Voir `RELEASE_NOTES_v0.7.184-ui-avancee.md`.

## v0.7.183 — Permissions des médias natifs
- Le squelette Android généré déclare les permissions caméra et microphone nécessaires aux commandes média, ainsi que la caméra comme fonctionnalité facultative.
- Le `Info.plist` iOS reçoit les descriptions d’usage caméra/microphone si elles manquent, sans écraser les textes personnalisés.
- La configuration Android/iOS reste à valider sur SDK et appareils réels ; aucune compilation Flutter n’est revendiquée ici.

## v0.7.182
- Excel Engine : calcul incrémental (graphe de dépendances, calcul en `worker_threads`, stockage SQLite par lots). Voir `RELEASE_NOTES_v0.7.182_excel_incremental_calculation.md`.
- Adaptateurs médias natifs Flutter (`file_picker`, `image_picker`, `image`, `audioplayers`, `record`, dépendances Flutter ajoutées) ; compilation et permissions à valider sur les plateformes cibles. Voir `RELEASE_NOTES_v0.7.182_medias_natifs.md`.

## v0.7.181
- Adaptateur SQLite natif dans le runtime Flutter (`sql-lire`, `sql-inserer`, `sql-mettre-a-jour`, `sql-supprimer`, `sql-executer`, `sql-requete-parametree`, `sql-transaction`). Identifiants validés pour le CRUD, suppressions sans condition refusées, base `berkios_<nom>.db` de l'application générée réutilisée. Compilation Flutter non validée ici. Voir `RELEASE_NOTES_v0.7.181_sqlite_flutter.md`.

## v0.7.180
- Générateur Flutter : copie désormais `data_command_runtime.dart` dans chaque application produite.
- Actions de composant `data-command` reliées au runtime Dart : exécution de commande, arguments positionnels, rendu du résultat dans un composant cible et retour d’erreur visible.
- Stockage JSON des commandes `stocker` / `charger` / `oublier` placé dans le répertoire de données de l’application générée.
- Test de génération dédié ajouté. Compilation Flutter native non revendiquée en l’absence de validation SDK sur cette machine.

## v0.7.179

- Runtime Flutter de commandes de données ajouté : tableaux (création, ligne, colonne, tri, filtre, agrégation, pivot) et stockage JSON persistant (`stocker`, `charger`, `oublier`).
- Contrats d'adaptateurs SQL et médias explicites, afin de refuser proprement une commande quand le pilote natif n'est pas configuré.
- Tests de contrat Node ajoutés. Le SDK Dart/Flutter n'étant pas disponible dans cet environnement, la compilation Flutter Windows/Android n'est pas déclarée validée ; SQLite et les fonctions caméra/audio nécessitent encore leurs adaptateurs de plateforme.

## v0.7.178

- Aperçu Web : ajout de l’action `data-command` pour exécuter les commandes de tableaux (création, ligne, colonne, tri, filtre, agrégation, pivot) et le stockage persistant `stocker` / `charger` / `oublier` via `localStorage`.
- Les erreurs sont renvoyées dans le composant cible si `responseTargetWidgetId` est renseigné, et affichées en notification.
- SQL et accès matériel restent explicitement délégués à BERKIOS Bridge ; ils ne sont pas présentés comme disponibles dans le navigateur seul.

## v0.7.177
- Commandes tableaux/médias/SQL/stockage ajoutées au registre Bridge avec permissions dédiées. Stockage JSON persistant et SQLite natif raccordés à `/api/system/execute`; tests réels SQLite et persistance. Limites des adaptateurs médias documentées.

## v0.7.176
- Commandes de données, médias, SQL et stockage (24 commandes) dans le registre système du Bridge, via adaptateurs explicites fournis par l'hôte. Voir `RELEASE_NOTES_v0.7.176-commandes-donnees-medias-sql.md`.

## v0.7.173
- Événements Excel traduits en code BERKIOS CODE (Studio et runtime Dart). Voir `RELEASE_NOTES_v0.7.173_evenements-vers-code-berkios.md`.
- Ressources d'icônes embarquées : paquet `.berkios` 1.1, rendu Flutter, Web et Electron. Voir `RELEASE_NOTES_v0.7.173_icon_resources.md`, `..._icon_flutter_assets.md`, `..._icon_web_electron.md`.

## v0.7.172
- Le Studio déclenche le pont d'événements Excel ; `events` et `procedures` conservés dans le modèle. Voir `RELEASE_NOTES_v0.7.172_studio-pont-evenements.md`.

## v0.7.171
- Événements Excel reliés aux composants BERKIOS générés. Voir `RELEASE_NOTES_v0.7.171_evenements-composants.md`.

## v0.7.170
- Excel Engine : dates 1900 (séries 0 et 60), `WEEKDAY`, ajout de `CHAR`. Voir `RELEASE_NOTES_v0.7.170_dates-1900-et-char.md`.

## v0.7.169
- Excel Engine : **classeurs liés**. Les références `[1]Feuille!A1` / `'[Livre.xlsx]Feuille'!A1:B2` sont analysées et calculées à partir des valeurs embarquées (cache Excel, `--linked`, projet BERKIOS lié, saisie). Voir `RELEASE_NOTES_v0.7.169_classeurs_lies.md`.

## v0.7.168
- Registre unique des fonctions Excel (96 fonctions) partagé par le traducteur, le moteur de calcul et le Studio ; `FONCTIONS_EXCEL.md` généré et testé. Voir `RELEASE_NOTES_v0.7.168_registre-unique-fonctions.md`.
- Actions métier du runtime (`ui-message`, `run-procedure`) avec validation stricte ; le VBA importé n'est jamais exécuté.
- Ajout des fonctions Excel de dates, de texte et de gestion des erreurs au moteur de calcul.
- Harmonisation vérifiée entre la liste des fonctions traduites et celle du runtime.
- Ajout de tests de compatibilité et documentation explicite des limites de fidélité visuelle et d'exécution VBA.

## v0.7.168 — Excel Engine : formules essentielles (Priorité 1)

- Le runtime autonome **recalcule** désormais `SUMIF`, `SUMIFS`, `COUNTIF`, `COUNTIFS`, `VLOOKUP`, `XLOOKUP`, `INDEX`, `MATCH`, `CONCATENATE`, `LEFT`, `RIGHT`, `MID`, `LEN`, `MOD`, `INT` et `SUBTOTAL` (le traducteur les reconnaissait déjà, mais le moteur de recalcul les refusait).
- Nouveau moteur d'évaluation (analyseur + AST) : priorités d'opérateurs d'Excel, fonctions imbriquées, références inter-feuilles (`'Ma feuille'!A1`), colonnes/lignes entières, erreurs Excel (`#N/A`, `#DIV/0!`, `#VALUE!`, `#REF!`, `#NUM!`), tri des dépendances, détection des références circulaires.
- Changements de comportement : `1/0` donne `#DIV/0!` (et non `Infinity`), `AVERAGE` d'une plage vide donne `#DIV/0!`, `ROUND` arrondit « loin de zéro » comme Excel, `COUNTA` ignore les cellules vides, `SUM` ignore les booléens d'une plage.
- Table de traduction du Studio : ajout de `SUMIFS`, `COUNTIFS`, `SUBTOTAL`. Détails et limites : `RELEASE_NOTES_v0.7.168_formules-essentielles.md`.

## v0.7.140 — Bases de données nommées, tables typées, client/serveur

- Une base SQLite par projet, une table typée par modèle (`data-core/`), dossier des bases modifiable (APPDATA par défaut), migrations additives, reprise des anciennes données. Fondations client/serveur : ORM local/distant, ApiBerkios, berkios_server (`client-serveur/`). Détails : `RELEASE_NOTES_v0.7.140-bases-donnees-client-serveur.md`.

## v0.7.136 — Solitaire natif : gestes du canevas

- Le canevas de jeu des applications Flutter générées transmet les taps et les glissements au runtime BERKIOS.
- Ajout d'un test d'intégration de génération pour `examples/solitaire.berkios.json`.
- Les règles et l'état Solitaire restent dans le runtime BERKIOS/MyGame, sans dépendance à une page HTML externe.

## v0.7.129 — commandes système asynchrones et permissions Bridge

- Ajout d'une politique centrale d'autorisation qui associe chaque commande à la permission du registre et refuse par défaut en l'absence de permission déclarée.
- L'endpoint `/api/system/execute` vérifie maintenant `grantedPermissions` avant toute exécution.
- Ajout du client asynchrone `bridge/system-command-client.mjs` (jeton Bearer, timeout, liste/résolution/exécution et erreurs structurées).
- Versions : BERKIOS CODE 0.8.5 et Bridge 0.7.46.
- Tests validés : compilateur 112/112 ; Bridge 130/130.

## v0.7.126 — Registre commun des commandes système

- Ajout du registre `bridge/system-command-registry.mjs` pour décrire les commandes système activées avec identifiants stables et contrats versionnés.
- Ajout des routes authentifiées `POST /api/system/commands` et `POST /api/system/resolve`.
- Métadonnées de commande disponibles en français, anglais, espagnol et swahili, avec paramètres, type de retour, plateformes et permission déclarée.
- Tests de contrat du registre ajoutés.

## v0.7.123 — Messages typés dans le langage .bk

- `afficher le message` accepte information / succès / avertissement / erreur / confirmation / saisie, `modal` ou `bandeau`, `titre`, `boutons`, `danger`, `dans composant`, et des lignes `oui :` / `non :` (fr, en, es, sw).
- Projet : nouveaux champs `buttonAction` (`messageKind`, `messageDisplay`, `messageTitle`, `okLabel`, `cancelLabel`, `danger`, `onYes`, `onNo`) ; exécution dans l'aperçu web du compilateur, le Studio et le Flutter généré. Détails : `RELEASE_NOTES_v0.7.123-messages-bk.md`.

## v0.7.122 — MyGame : canevas de jeu, touche relâchée, expressions riches et exemple Dino

- Nouveau composant **Canevas de jeu** et 7 commandes `canevas-*` (aperçu Studio + Flutter) ; événement `quand touche-relachee` ; `evaluer` accepte `$variables`, comparaisons, `&&`, `||`, `!`, `min/max/floor/ceil/round/sign/int`.
- Nouvelle bibliothèque `mygame` (24 commandes) et exemple `examples/bibliotheques/06-dino-chrome.berkios.json` (clone du dinosaure de Chrome). Détails : `RELEASE_NOTES_v0.7.122-mygame-dino.md`, `libraries-repo/docs/mygame.md`.

## v0.7.116 — Messages typés et fenêtres de dialogue

- `message.info`, `message.succes`, `message.avertir`, `message.erreur` : bandeaux typés ; `message.modal` : fenêtre de dialogue ; `message.confirmer` (Oui / Non) et `message.demander` (saisie) avec réponse dans `$reponse`.
- Options `modal`, `bandeau`, `titre`, `bouton(s)`, `danger`, cible de réponse, branches `alors … sinon …`.
- `oui` / `non` comparables à `true` / `false` dans les conditions. La syntaxe `message "texte"` est inchangée.
- Studio, runtime Dart (`berkios_script.dart`) et application générée. Détails : `RELEASE_NOTES_v0.7.116-messages-types.md`, `formation/09-messages-et-dialogues.md`.

## v0.7.104 — Correction du code Dart généré

- Corrige l’échappement du symbole `$` dans les messages d’erreur de BERKIOS CODE.
- Corrige la référence de ligne dans la commande de suppression de dossier virtuel.
- Ajoute les imports Flutter `file_picker` et `path_provider` nécessaires aux fonctions natives de fichiers.
- Ajoute des tests de non-régression pour ces erreurs de compilation Windows.

## v0.7.103 — Bibliothèque native Batterie

- Ajout de la bibliothèque `batterie` pour lire le niveau et l’état de batterie dans les applications Flutter générées.
- Runtime Flutter intégré avec `battery_plus`, commandes et documentation.

## v0.7.102 — Composant natif État du réseau

- Ajout du composant Flutter `networkstatus` basé sur `connectivity_plus`, avec mise à jour en direct et actualisation manuelle.
- L’extension native est intégrée au build uniquement lorsque le composant est utilisé.
- Ajout de la documentation du composant.

## v0.7.101 — Accès contrôlé aux fichiers externes et lecture de liens

- Autorisation temporaire d’un dossier externe via le sélecteur natif desktop et Flutter (`file_picker`).
- Les commandes disque acceptent les chemins absolus seulement dans les racines explicitement autorisées.
- Nouvelle commande de lecture de liens HTTP/HTTPS publics, limitée à 10 Mio; CORS s’applique dans le navigateur.
- Les racines autorisées ne peuvent pas être supprimées; vérification des chemins canoniques et des liens symboliques.
- Bibliothèque `fichiers` v1.3.0.

## v0.7.100 — Échappements Dart et aperçu séparé par projet
- Runtime Dart (`_tokenizeLine`) : `\n`, `\r` et `\t` entre guillemets deviennent des caractères de contrôle, comme dans le Studio depuis la v0.7.96 (avant : la lettre `n`, `r` ou `t`). Contrat partagé : `conformance/escapes.json`.
- Aperçu du Studio : `stocker` / `lire` / `oublier` ont une portée par projet (`studio/src/model/script-store.ts`, préfixe `berkios.script.store.v2:`). Les anciennes valeurs partagées (`…v1:`) ne sont plus relues.
- Bibliothèque `fichiers` 1.2.0 : `fichier-ajouter-ligne`, suppression récursive virtuelle et opérations sur disque ; catalogue de release synchronisé.
- Cohérence : version, bannière, manifest Office, verrou npm, titre du README du Bridge, règle du README du backend.
- Les macros de bibliothèque peuvent être utilisées après `si` et dans `repeter`, `pendant-que` et `pour-chaque`, dans le Studio et le runtime Dart.
- Ajoute un répertoire de travail natif par application, avec chemins confinés, refus des chemins absolus et `..`, protection contre les liens symboliques et limite de 10 Mio.

## v0.7.99 — Barre latérale repliable
- Ajoute l’action `toggle-sidebar` et les commandes BERKIOS CODE `basculer-barre-laterale` / `toggle-sidebar`.
- Ajoute `sidebarWidgetId` dans les propriétés d’interface. Le bouton de bascule reste accessible lorsque le panneau est masqué, et la zone hôte s’étend automatiquement.
- Implémente le comportement dans l’aperçu du Studio et le runtime Flutter généré via Bridge.
- Ajoute `examples/navigation-laterale-repliable.berkios.json`.

## v0.7.98 — Navigation latérale à contenu interchangeable

- Ajoute l’action `navigate-content`, distincte de `open-interface`, pour remplacer le contenu affiché dans une zone hôte sans démonter le shell.
- Ajoute `contentHostWidgetId` et `contentDefaultInterfaceId` aux interfaces et les expose dans Propriétés > Interface.
- Met à jour l’exemple `navigation-laterale-contenu-droit.berkios.json` : menu unique et quatre sections rendues dans le panneau de droite.
- Le générateur Flutter/Bridge rend également le contenu cible dans la zone hôte ; le runtime Dart reçoit les cas `while` et `foreach` manquants.
- Les anciennes actions `open-interface` restent compatibles.

## v0.7.97 — Exemple de navigation latérale

- Ajout de `examples/navigation-laterale-contenu-droit.berkios.json` : application de démonstration avec menu latéral et quatre sections.
- Ajout de l’exemple à `examples/README.md` et `examples/INDEX.md`.
- Limite documentée : `open-interface` remplace l’interface active ; le remplacement du seul panneau droit dans un shell unique n’est pas encore pris en charge par le runtime.

# BERKIOS GRAPHIC v0.7.95

- Ajout de la spécification des boucles multilignes et d’exemples de référence.
- Voir `RELEASE_NOTES_v0.7.95-boucles-multilignes.md` pour les limites connues.

# v0.7.91 — Notifications d’expiration configurables
- Registre des notifications et envoi explicite par webhook HTTP configurable côté serveur.
- Journal d’envoi/échec dans le tableau de bord; aucun envoi sans configuration.

## v0.7.90 — Historique client, alertes d’échéance et export comptable
- Historique client protégé : abonnements successifs, reçus, paiements et remboursements.
- Tableau des abonnements Pro/Premium expirant dans 1 à 90 jours ; alertes consultables, sans envoi automatique d’e-mail/SMS.
- Export CSV comptable mensuel avec protection contre l’injection de formules dans les tableurs.
- Tests backend couvrant historique, échéances, export CSV et autorisations super_admin.
- Voir `RELEASE_NOTES_v0.7.90-historique-echeances-export.md`.

## v0.7.80 — Bibliothèque `datetime`
- Bibliothèque `datetime` 1.0.0 (`libraries-repo/libraries/datetime.bkl`) : `date-et-heure`, `heure-courte`, `jour-actuel`, `date-courte`, `date-iso`, `dans-jours`, `dans-mois`, `jours-restants`, `jours-ecoules`, `est-passee`, `formater-duree`, `chrono-demarrer`, `chrono-lire` ; noms en français, anglais, espagnol et swahili ; permission `stockage`. Référence : `libraries-repo/docs/datetime.md`.
- Exemple `examples/bibliotheques/02-echeances-datetime.berkios.json` (bibliothèques `datetime` et `systeme` embarquées) + `scripts/build-bibliotheque-datetime-example.mjs`.
- Tests : `studio/tests/library-datetime.test.ts` (exécution réelle des macros), exécution de l'exemple 02, catalogue à deux bibliothèques côté Bridge.

## v0.7.79 — Bibliothèques BERKIOS CODE
- Bibliothèques (`.bkl`, `berkios-library/1`) : commandes sous forme de macros, installées depuis le catalogue GitHub (SHA-256, https), activées dans le projet et intégrées à l'application Flutter. Voir `RELEASE_NOTES_v0.7.79-bibliotheques.md`, `docs/LIBRARIES.md`.
- Dépôt `libraries-repo/` (à publier dans `berkios-code`) : bibliothèque `systeme`, build de release, workflows de validation et de publication. Procédure : `docs/PUBLIER_SUR_GITHUB.md`.
- Exemple `examples/bibliotheques/01-bloc-notes-systeme.berkios.json` (bibliothèque `systeme` embarquée) + `scripts/build-bibliotheque-systeme-example.mjs` + test `studio/tests/example-bibliotheques.test.ts`.
- Distribution unifiée : fusion des livraisons 0.7.77, 0.7.78 et 0.7.79 ; versions, bannière, manifest Office et CHANGELOG réalignés.

## v0.7.78 — Icône par défaut
- L'application générée reçoit le logo BERKIOS GRAPHIC quand le projet n'a pas d'icône ; conversion SVG → PNG et extraction du PNG d'un ICO. Correctif de typage de `sous-texte` (Dart). Voir `RELEASE_NOTES_v0.7.78-icone-par-defaut.md`.

## v0.7.77 — BERKIOS CODE dans l'application Flutter
- Interpréteur Dart embarqué (130 commandes, touches, minuteries, chargement) : les boutons et actions fonctionnent dans l'application générée.
- Plus de nom d'interface dans l'application ; l'application grandit avec la fenêtre. Voir `RELEASE_NOTES_v0.7.77-brique-flutter-scripts.md`.

## v0.7.76 — 100 nouvelles commandes BERKIOS CODE
- Texte, nombres, logique, dates, listes, validation, encodage, conversion, interface et système : 100 commandes pour les scripts de composants (FR/EN), `repeter`, `sauf-si`, `verifier`, `obligatoire`, `attendre`, `confirmer`, `demander`, `convertir`, `telecharger`…
- Exemple `11-carnet-depenses-100-commandes`, leçon `formation/08`. Voir `RELEASE_NOTES_v0.7.76-cent-commandes.md`.

## v0.7.72 — Fidélité des réglages de fenêtre au build
- Le générateur conserve les réglages de fenêtre par interface : dimensions initiales du canevas, min/max, redimensionnement, taille fixe, position, plein écran, bordures et état initial.
- Flutter desktop : initialisation de la fenêtre générée avec `window_manager`; ajout de la dépendance au projet généré.
- Berkios Engine / Electron : les paramètres de fenêtre sont sérialisés dans `app.config.json` et appliqués par l'hôte Electron au démarrage.
- Hôte Rust natif : le paquet embarque les paramètres de fenêtre et l'hôte les applique à la création de la fenêtre.
- Les tests Bridge couvrent le nouveau contrat de configuration. Les options natives restent dépendantes des capacités du système d'exploitation.

# Journal des modifications

## v0.7.71 — Moteur responsive
- Ancrages par composant (`anchors` : gauche, droite, haut, bas ; défaut haut + gauche) : étirement, suivi du bord ou centrage quand la fenêtre change de taille.
- Dispositions d'interface réglables dans le Studio (absolu, flex, grille : direction, alignement, répartition, colonnes, espacement) et points de rupture mobile/tablette réellement appliqués.
- Aperçu : sélecteur d'appareil (mobile, tablette, bureau) ; module pur `studio/src/model/responsive.ts`.
- Générateur Flutter : `LayoutBuilder`, ancrages, flex avec `grow`, ligne → colonne sous la rupture mobile, grille à colonnes adaptatives, défilement si `windowSettings.minWidth/minHeight` dépassent la fenêtre.
- Correction : la disposition d'une interface n'était pas conservée quand on changeait d'interface active (`syncActiveInterface`).
- Correction : une liaison vide `binding: {}` ne bloque plus la génération (exemple Application météo).
- Versions réalignées sur 0.7.71 (package.json du Studio, bannière, manifest Office, README).

## 0.7.70 — Relations entre modèles
- Relations entre modèles de données (un-à-plusieurs, un-à-un, intégrité référentielle, cascades, type de jointure).
- Fenêtre « Relations » façon Microsoft Access (onglet Sources de données) : tables déplaçables, glisser-déposer de champ à champ, lignes 1 / ∞, boîte « Modifier les relations ».
- Intégrité référentielle appliquée aux enregistrements : clé étrangère inconnue refusée, suppression/modification du parent bloquée ou propagée en cascade (récursive), relation un-à-un.
- Rétablissement des fonctions d'enregistrements absentes de l'archive : `listModelRecords`, `createModelRecord`, `updateModelRecord`, `deleteModelRecord`, `refreshModelTableWidgets`, `collectBoundModelValues`, `loadModelRecordIntoForm`, `importFormData` (SQLite desktop, localStorage navigateur, mémoire de session ; validation des types ; numéros automatiques).
- Éditeur de modèle refait en vue « Création de table » façon Access / WinDev (`studio/src/model-designer.ts`) : grille Nom du champ · Type de données · Description, ligne « * » pour ajouter un champ en tapant, sélecteur de ligne (▶ / 🔑 / ⛓), barre d'outils (Clé primaire, Insérer, Supprimer, Monter, Descendre), propriétés du champ à onglets (Général, Liste de choix), aide contextuelle, navigation clavier, confirmation à la fermeture.
- Nouveaux attributs de champ : `description` et `primaryKey` (valeur obligatoire et unique, côté « 1 » dans les relations) ; les valeurs par défaut sont désormais appliquées à la création des enregistrements.
- Détection automatique des relations (`client_id` → `Clients.id`) ; relations mises à jour lors des renommages/suppressions de champs et de modèles.

## 0.7.69 — Météo
- Commandes `requete`, `extraire`, `associer` ; `{x:url}` ; Entrée dans un champ.
- Exemple `examples/application-meteo.berkios.json` (Open-Meteo).

## 0.7.68 — Audio
- Commande `audio` (jouer, pause, arreter, volume, position, avancer, reculer, source, boucle) et variables `{audio.temps}`…
- Exemple `examples/lecteur-audio-mp3.berkios.json`.

## 0.7.67 — Comptes et navigation
- Commandes `aller`, `stocker`, `lire`, `quitter` ; variables `$nom` et `{composant}` ; comparaison texte avec `si`.
- Champ de mot de passe masqué.
- Exemple `examples/compte-connexion-accueil.berkios.json`.

## 0.7.66 — Déplacement et clavier dans BERKIOS CODE
- Commandes `avancer`, `reculer`, `monter`, `descendre`, `deplacer`, `placer` ; propriétés `"composant.x"` / `.y`.
- Événement `quand touche espace` (et flèches, lettres…).
- Exemple `examples/brique-qui-avance.berkios.json`.

## 0.7.65 — BERKIOS CODE exécuté dans le Studio
- Interpréteur de scripts de composants (`component-script.ts`) ; commandes `ajouter`, `effacer`, `retirer`, `evaluer`.
- Code BERKIOS CODE dans chaque touche de la calculatrice scientifique d'exemple.
- Rétablissement de `runWidgetEvents` / `runComponentScript` (ReferenceError à chaque clic).

## 0.7.63 — Calculatrice scientifique
- Ajout au catalogue d'une calculatrice scientifique interactive dans le Studio.
- Panneau d'expression et résultat en direct, chiffres 0–9, suppression, remise à zéro, opérations prioritaires et fonctions scientifiques.
- Évaluation des expressions sans `eval()` et mise en page responsive.

## v0.7.61 — Code des composants et compilation Bridge
- Ajout de la route authentifiée `POST /api/compile` : compilation réelle des sources `.bk` et validation syntaxique/sémantique de BERKIOS Core `.bks`.
- Le bouton « Vérifier » du code de projet du Studio transmet désormais le source au Bridge et affiche les diagnostics réels.
- Le Bridge limite la taille du source à 500 Ko, exige son jeton d’authentification et ne lance jamais de JavaScript arbitraire.
- Ajout de tests d’intégration pour la compilation réussie, les erreurs `.bk`, la validation Core et l’accès protégé.
- Les scripts associés aux composants restent interprétés par la liste blanche de commandes de l’aperçu ; leur exécution dans Flutter généré reste une étape distincte.

## v0.7.49 — Tableaux de données interactifs
- Recherche instantanée dans les colonnes visibles des tableaux.
- Tri ascendant/descendant par colonne, avec comparaison numérique ou textuelle.
- Pagination de 8 lignes, commandes précédent/suivant et conservation de l’état pendant les rafraîchissements.
- Les actions Modifier/Supprimer des enregistrements liés aux modèles métier restent disponibles.

## v0.7.48 — Événements conditionnels et formulaires
- Conditions par action et opérateurs de comparaison.
- Actions événementielles `set-value`, `submit-form`, `save-form-local` et `restore-form-local`.

## 0.7.47 — Événements configurables
- Configuration des événements par composant via l’inspecteur.
- Déclenchement des actions au clic, changement, focus, blur et chargement.
- Validation JSON et actions d’événement limitées à une liste autorisée.

## v0.7.46 — Navigation avancée
- Historique précédent/suivant et rendu interactif des composants fil d’Ariane, onglets et navigation latérale.

## v0.7.46 — Navigation avancée
- Historique précédent/suivant et rendu interactif des composants fil d’Ariane, onglets et navigation latérale.

## v0.7.45 — Navigation et fenêtres interactives

- Barre de navigation et menu latéral affichent les interfaces configurées ; leurs options sont modifiables dans l’inspecteur.
- Menus de navigation horizontaux ou verticaux selon le composant.
- Réduction/restauration de panneau et bascule plein écran/taille normale dans l’aperçu.
- 177 tests automatisés réussis ; vérification TypeScript réussie.

## v0.7.44 — Menus d’actions et navigation

- Le menu déroulant est désormais un vrai bouton et affiche ses options en aperçu.
- Le menu contextuel fonctionne au clic droit.
- Les options peuvent ouvrir des URL, afficher/masquer des composants ou ouvrir une interface.
- Tests de régression ajoutés pour les deux menus.

## v0.7.43 — Actions & navigation

- Thème clair/sombre, verrouillage des saisies, copie rapide et partage de rapport fonctionnels en aperçu.
- 169 tests automatisés réussis et vérification TypeScript.

# v0.7.34 — Devises mondiales
- Type CURRENCY étendu au catalogue des devises ISO 4217, avec devises préconfigurées et affichage localisé.

## v0.7.31 — Persistance de bout en bout

- Test SQLite sur fichier temporaire réel : fermeture/réouverture, lecture, modification et suppression.
- Vérification de la conservation des pièces jointes et signatures sérialisées après réouverture de la base.
- Test de régression du chemin formulaire → modèle métier.
- Les tests ne remplacent pas un essai Electron packagé ou des tests réels navigateur/Android.

## v0.7.30 — Pièces jointes et signatures

- Le FilePicker applique explicitement la règle « obligatoire » à la soumission du formulaire, y compris lorsqu’une pièce jointe a déjà été restaurée depuis un enregistrement.
- La réinitialisation du formulaire efface aussi la sélection de fichiers, les noms affichés, les liens de téléchargement et les valeurs de pièces jointes en mémoire.
- Limites de pièces jointes précisées dans l’interface : 1 Mo par fichier et 2 Mo au total.
- Tests de régression ajoutés pour la validation et la réinitialisation des pièces jointes ainsi que pour la capture/restauration des signatures.
- Les composants restent en aperçu tant que leur exécution de bout en bout n’a pas été validée sur les cibles réelles.

## v0.7.28 — Composants multi-sélection

- Implémentation Flutter de CheckboxGroup, Searchable Select et Tags/Chips.
- Valeurs multiples conservées sous forme de listes dans les données liées.
- Les trois composants passent de « aperçu » à « prêt » après ajout de tests de génération.
- Initialisation de leurs options par défaut lors de l’ajout depuis la bibliothèque.

# v0.7.27
- Ajout d’un audit explicite des 25 composants « Entrées & formulaires », avec statut catalogue individuel et critères de validation fonctionnelle.
- Clarification : le statut `ready` ne remplace pas les essais d’exécution sur navigateur, Windows et Android.
- Tests de couverture du catalogue et de ses marqueurs de rendu spécialisés.

# v0.7.26
- Renforcement de la matrice de tests des validations des formulaires générés.

# v0.7.25 — vérification du cycle de données et de la persistance

- Ajout de tests de régression couvrant la création, la lecture, la modification et la suppression des enregistrements métier via les API SQLite desktop.
- Vérification du fichier SQLite persistant dans le profil utilisateur, de la création du schéma, des requêtes préparées, de la limite de taille et du traitement des identifiants inexistants.
- Vérification du rafraîchissement des tableaux liés après les opérations CRUD et du chemin de stockage Web via `localStorage`.
- Ces tests contrôlent le câblage et les contrats du code ; ils ne remplacent pas un essai interactif de redémarrage sur Windows ni un essai dans un navigateur/Android.

# v0.7.24 — clarification du stockage multiplateforme

- Le choix de persistance indique désormais explicitement que SQLite est utilisé dans l’application desktop, tandis que la version Web/WebView utilise le stockage local du navigateur.
- Documentation et commentaires clarifiés pour éviter de présenter le stockage navigateur comme une base SQLite.
- Aucun changement destructif du format des projets ni des données existantes.

# v0.7.23 — dialogues compatibles WebView et multiplateforme

- Remplacement de `window.confirm()` et `window.prompt()` par des dialogues intégrés compatibles avec les WebViews.
- Authentification REST, corps JSON, jeton Bridge et confirmations de suppression utilisent désormais la même couche de dialogue.
- Vérifications : Studio 134/134 tests ; TypeScript réussi. Vite absent de l’environnement de validation.

# v0.7.22 — validation des applications générées

- Les actions Flutter `data-create` et `data-update` valident maintenant les règles du formulaire avant de tenter une écriture.
- Ajout de tests de génération pour la validation, les opérations CRUD et la configuration SQLite persistante.
- Audit du catalogue « Entrées & formulaires » : 25 composants, 16 au statut `ready` et 9 au statut `preview`.
- Vérifications : Studio 134/134 tests ; Bridge 62/62 tests.
- La compilation Flutter native et le redémarrage réel d'une application restent à valider avec le SDK et les dépendances de la plateforme.

## v0.8.0 — CRUD SQLite des données métier

- Ajout de la table locale `berkios_records`, indexée par modèle et date de mise à jour.
- Nouvelles API desktop `dataCreate`, `dataList`, `dataUpdate` et `dataDelete` exposées via preload sans accès SQL depuis le renderer.
- Identifiants UUID, requêtes préparées, validation des identifiants/objets JSON et limite de 2 Mio par enregistrement.
- Tests : Studio 112/112 ; Desktop 15/15 ; vérification syntaxique Node réussie.
- Limites : la liaison complète de ces API à l’éditeur visuel des modèles métier, le build TypeScript/Vite et l’essai interactif Windows restent à réaliser.

## v0.7.1 — Lecture / écriture de fichiers et formulaires

- Ajout des actions de bouton **Lire un fichier local** et **Écrire / exporter un fichier** dans le mode Aperçu.
- Lecture des fichiers texte via le sélecteur natif du navigateur, avec limite de 10 Mo et insertion dans un champ, un libellé ou une zone de texte multiligne cible.
- La zone de texte multiligne du catalogue devient éditable dans l’aperçu et est incluse dans la validation / l’export du formulaire.
- Export des valeurs des champs visibles en JSON UTF-8, avec horodatage et nom du projet ; nom de fichier configurable.
- Les propriétés des nouvelles actions sont conservées lors de la sauvegarde et de la réouverture du projet.
- Vérifications : tests Studio et contrôle TypeScript. La génération Vite doit être relancée dans un environnement où les dépendances natives optionnelles de Rollup sont installées.

## v0.7.0 — Berkios Engine et choix du dossier de sortie

- Nouveau moteur **Berkios Engine** (v0.1, Windows) : assemble un dossier d’application (`<Nom>.exe` + ressources) à partir d’un hôte Electron préparé et du lecteur BERKIOS, sans compiler de code ; installateur Inno Setup si disponible.
- Mode **lecteur** du Studio : l’application du projet s’ouvre seule, plein cadre, sans éditeur, sans sauvegarde automatique ni écran d’accueil.
- Les boutons EXE / APK / AAB ouvrent une **fenêtre de génération** : choix du moteur (Berkios Engine ou Flutter) et du dossier de sortie.
- Bridge 0.5.0 : sélecteur de dossier **natif** (`/api/pick-folder`), validation du dossier (`/api/validate-output`), ouverture dans l’explorateur (`/api/open-folder`), paramètres `engine` et `outputDir` sur `/api/generate`, moteurs annoncés par `/health`.
- Chaque génération crée un **nouveau sous-dossier** : aucun fichier existant n’est écrasé.
- Tests : Bridge 51/51, Studio 106/106, vérification TypeScript réussie ; lecteur et fenêtre contrôlés dans Chromium.
- Limites : Android (APK/AAB) avec Berkios Engine n’est pas encore disponible (Flutter reste disponible) ; l’EXE et l’installateur Windows n’ont pas pu être exécutés dans l’environnement de préparation (Linux) ; le résultat est un dossier d’application (et un installateur), pas un fichier .exe unique.

## v0.6.70 — Langue de syntaxe Core par projet

- Ajout de `codeLanguage` aux propriétés du projet : `fr`, `en`, `es` ou `sw`, séparé de la langue de l’interface.
- Persistance et validation de la langue dans le modèle de projet ; français par défaut pour les anciens fichiers.
- `berkios core fichier.bks --project projet.berkios.json` applique automatiquement la langue du projet au contrôle syntaxique.
- Tests : Studio 106/106, compilateur 63/63 ; vérification TypeScript réussie.
- Limite : le Studio n’intègre pas encore un éditeur BERKIOS Core `.bks` dédié ; le sélecteur actuel de l’éditeur déclaratif `.bk` reste fr/en.

## v0.6.67 — BERKIOS Core

- Ajout d’un noyau de langage typé expérimental, distinct du DSL déclaratif `.bk`, dans `compiler/src/core-language.mjs`.
- Fonctions, paramètres et retours typés, types de données, listes, dictionnaires, boucles `for`, conditions, exceptions récupérables `try/catch` et diagnostics statiques.
- Nouvelle commande `berkios core fichier.bks` pour vérifier puis exécuter un programme BERKIOS Core.
- Exemple industriel de télémétrie et tests dédiés.
- Limites documentées : pas encore de compilation native, modèle de concurrence, ownership/borrow checker, ni certification de sûreté critique.

## v0.6.66
- Sélecteur de thèmes inspirés de VS Code : Light+, Dark+, GitHub, Solarized, Monokai, Dracula, Nord et One Dark Pro.
- Préférence de thème conservée localement; thèmes du Studio séparés des thèmes des interfaces.

## v0.5.65 — Un seul générateur, correctifs CLI, versions alignées

- Générateur Flutter : suppression du chemin spécialisé `application.kind = inventory` (et du code mort `genericDart`). Tous les projets passent par le même runtime ; `application.kind` est ignoré.
- Nouveau : données initiales `dataModels[].seed` (validation côté Bridge, conservation par le Studio, insertion à la création de la base SQLite).
- L'exemple « Gestion de stock » est reconstruit comme projet standard schéma 1.3 (`scripts/build-stock-example.mjs`).
- Correctif : `join('\n')` écrit avec un vrai saut de ligne dans le Dart généré (chaîne non terminée, non compilable).
- Correctif CLI BERKIOS CODE : `berkios valider` affichait des noms vides dans les erreurs (« interface introuvable : «  » ») ; les diagnostics publiés conservent désormais leurs `params`.
- Versions alignées partout (VERSION.txt, Studio, manifeste Office, README, CHANGELOG, README généré lu depuis VERSION.txt) ; Bridge 0.4.0, compilateur 0.1.1 ; `check-consistency` contrôle aussi la bannière du Studio, le compilateur et l'absence de version figée dans le générateur.
- Nouveau contrôle structurel du Dart généré (`bridge/tests/dart-structure.mjs`) appliqué à tous les exemples. Ce n'est pas un compilateur : `flutter analyze` reste nécessaire.

## v0.5.64 — Thème clair/sombre et 30 composants

- Bouton de bascule thème clair/sombre dans le Studio (choix conservé localement).
- 30 composants distincts ajoutés au catalogue, avec identifiants et icônes propres.

## v0.5.63 — Une icône propre pour chaque composant

- 250 icônes distinctes dans la bibliothèque, avec test d’unicité.

## v0.5.62 — Bibliothèque : identifiants stables, composants natifs, info-bulles

- Description et info-bulle pour chacun des 250 composants de la bibliothèque.
- 20 composants reliés à un vrai type natif (graphiques, curseur, KPI) et pré-réglages de champs (e-mail, téléphone, date…).
- 146 identifiants corrigés avec migration automatique des projets existants.

## v0.5.61 — Composants de base en colonnes + info-bulles

- Onglet Insertion : les 13 composants de base sont regroupés par type ; info-bulle au survol et au focus clavier.

## v0.5.60 — Glisser-déposer des composants

- Ajout par glisser-déposer depuis la bibliothèque vers le canevas, avec placement selon le point de dépôt et prise en compte du zoom.
- Ajout par clic et glisser-déposer réunis dans une fonction commune.
- Indication visuelle de la zone de dépôt.

## v0.5.59 — Recherche fonctionnelle

- Recherche insensible aux accents et étendue aux identifiants techniques, types de base et alias fonctionnels.
- Descriptions courtes des familles de composants affichées sur les cartes.
- Indication de recherche améliorée et libellé accessible.

## v0.5.58 — Bibliothèque de composants améliorée

- Ajout de repères visuels par catégorie dans l’onglet Insertion.
- Ajout des commandes « Tout développer » et « Tout réduire ».
- Compteur par catégorie indiquant les composants prêts sur le nombre affiché.
- Conservation de la recherche, du filtre de catégorie, du filtre de disponibilité et des cartes en deux colonnes.

## v0.5.57 — Bibliothèque de composants groupée

- La bibliothèque de composants présente les catégories sous forme de sections repliables avec bouton +/−, dans l’esprit du ruban de Microsoft Word.
- Les composants d’un groupe sont disposés en deux colonnes, avec adaptation sur les petits panneaux.
- La recherche développe automatiquement les groupes correspondants ; le filtre par catégorie et le filtre « Disponibles uniquement » restent pris en charge.
- L’ajout d’un composant conserve le comportement existant.

## v0.5.56
- Ajout d’une commande d’actualisation manuelle sur les graphiques et KPI liés aux données SQLite.
- Affichage d’un état d’erreur lisible et d’une action « Réessayer » en cas d’échec de lecture.
- Un KPI lié à une source valide mais vide affiche 0 plutôt qu’une valeur de démonstration trompeuse.
- Tests de contrat renforcés sur les commandes d’actualisation et la gestion d’erreur.

## v0.5.55

- Liaison des graphiques aux modèles SQLite locaux (champ de libellé et champ numérique).
- Liaison des KPI aux modèles locaux avec agrégations somme, moyenne, nombre, minimum et maximum.
- Validation des références de modèle et des champs numériques dans le Bridge.
- Ajout de tests de contrat sur les sources de données des graphiques et KPI.

## v0.5.54

- Correction de l’échelle des graphiques pour représenter correctement les valeurs négatives.
- Axe zéro et garde-fous de dessin.

## v0.5.51

- Configuration des colonnes des tableaux de données.
- Recherche et tri configurables dans le runtime Flutter généré.

## v0.5.48

- **Éditeur BERKIOS CODE dédié** : ouverture dans un espace de travail plein écran distinct de la conception visuelle.
- **Numérotation des lignes** synchronisée avec le défilement de l'éditeur.
- **Navigation intégrée** : « Écrire du code BERKIOS… » dans le menu contextuel d'un composant ouvre directement l'éditeur avec le composant ciblé ; retour au Studio en un clic.
- **Édition facilitée** : indentation avec la touche Tab, sélection de langue français/anglais, actions Enregistrer et Vérifier.

## v0.5.45

- **Correction du format de version du projet** : la validation accepte désormais les versions SemVer comme `1.0.1`, ainsi que les suffixes de préversion et de métadonnées (`1.0.1-rc.1+build.5`).
- **Déploiements réorganisés** : plateformes cibles en grille 3 × 2, actions de génération en grille 2 × 2 et paramètres regroupés horizontalement, avec adaptation aux écrans plus étroits.
- **Configuration plus claire** : champ Version Android avec exemple `1.0.1` et aide sur le format attendu.

## v0.5.44

- **Déploiements avancés** : ajout des champs Version Android et Numéro de build, avec validation et mémorisation des préférences du Studio.
- **APK multi-architecture** : option activable pour générer des APK séparés par ABI (armeabi-v7a, arm64-v8a, x86_64).
- **Obfuscation Dart** : option Android pour les builds Profile/Release, avec conservation des symboles dans `build/debug-info` pour permettre le débogage des rapports de crash.
- **Bridge** : validation stricte des paramètres de version, du numéro de build et des combinaisons de compilation autorisées ; les options sont transmises aux commandes Flutter.
- **Limites explicites** : la signature Android par keystore n'est pas simulée ; elle nécessite une configuration sécurisée distincte avant d'être proposée comme option exécutable dans le Studio.

## v0.5.43

- Refonte de l’onglet Déploiements : cibles, formats de paquets et paramètres de compilation réunis au même endroit.
- Suppression des messages techniques obsolètes du panneau Projet.
- Ajout des modes Flutter Debug, Profile et Release ainsi que de l’option de nettoyage avant compilation.
- Bridge : validation des paramètres de build et transmission des options à Flutter ; installateur Windows réservé au mode Release.

## v0.5.42

- Runtime Flutter : ajout de contrôles natifs `dropdown`/`select`, `switch` et `slider`.
- Les contrôles propagent les modifications aux liaisons de données et déclenchent les événements `change`.
- Les valeurs des contrôles sont accessibles dans les modèles d’action via les substitutions `{{nomDuComposant}}`.
- Les options, limites min/max et le pas du curseur sont transmis au code généré.
- Ajout de tests de génération pour ces contrôles. La compilation native Flutter reste à valider avec le SDK installé.

## v0.5.41

- **Actualisation au démarrage** : les tableaux liés à un modèle SQLite sont chargés automatiquement après l’hydratation initiale des liaisons.
- **Synchronisation globale** : après une création, modification ou suppression, tous les tableaux liés au même modèle sont actualisés, même s’ils se trouvent sur d’autres interfaces.
- **Édition intégrée** : les modifications et suppressions réalisées depuis les actions d’une ligne actualisent toutes les vues du modèle.
- **Tests** : ajout d’un test de génération couvrant le chargement initial et le rafraîchissement inter-interfaces après CRUD.
- **Limites** : tests Node et génération vérifiés ; compilation Flutter native Windows/Android non exécutée dans cet environnement.

## v0.5.40

- **Validation des modèles** : le Bridge vérifie la structure de `dataModels`, l’unicité des identifiants et des champs, les types autorisés (`string`, `number`, `boolean`, `date`) et les valeurs de persistance.
- **Validation des liaisons** : les références `modelId`/`field` et les directions `two-way`, `read`, `write` sont vérifiées avant génération.
- **Liaisons synchronisées** : la modification d’un champ lié propage la valeur aux autres composants liés au même champ, y compris les champs de saisie, cases à cocher et libellés.
- **Valeurs typées** : conversion et contrôle des nombres, booléens et dates ; les champs obligatoires et les types sont vérifiés à la création et à la mise à jour des enregistrements SQLite.
- **Tests** : 17 tests Bridge réussis, dont de nouveaux cas de validation des modèles et références de liaison.
- **Limites** : la génération et les tests Node sont vérifiés ; la compilation Flutter native n’a pas été exécutée dans cet environnement.

## v0.5.39

- **Validation des formulaires dans Flutter** : le runtime valide les champs obligatoires, longueurs minimale/maximale, format e-mail, valeurs numériques et bornes `min`/`max`.
- **Motifs personnalisés** : application des règles `pattern` avec message d’erreur configurable ; les expressions régulières invalides dans le projet produisent un message explicite.
- **Soumission contrôlée** : l’action `submit-form` bloque l’envoi tant que des champs sont invalides, affiche les erreurs et déclenche les événements `submit` uniquement si le formulaire est valide.
- **Tests** : ajout d’un test de génération couvrant les règles de validation et la soumission ; tests Bridge exécutés avec Node.
- **Limites** : compilation Flutter native et exécution multi-plateforme non vérifiées dans cet environnement.

## v0.5.38

- **Tableaux dynamiques Flutter** : les composants `table` affichent désormais les listes JSON chargées par l’action `data-read` sous forme de `DataTable` avec colonnes dérivées des enregistrements.
- **Modification et suppression intégrées** : les lignes de tableaux liés à un modèle SQLite disposent d’actions Modifier et Supprimer, avec formulaire de modification et confirmation avant suppression.
- **Rafraîchissement** : les actions CRUD qui ciblent un tableau actualisent son contenu après l’opération.
- **Limites** : compilation native Flutter non exécutée dans cet environnement ; les champs complexes nécessitant des éditeurs spécialisés restent affichés sous forme de texte dans le formulaire générique.

## v0.5.37

- **Gestion de stock persistante** : les produits et ajustements sont chargés/enregistrés dans SQLite ; les données de démonstration sont insérées uniquement lorsque la base est vide.
- **Liaisons de données** : ajout du contrat typé `binding` (`modelId`, `field`, `direction`) dans le modèle du Studio ; les champs de saisie et cases à cocher peuvent hydrater/écrire un champ de modèle via le runtime SQLite.
- **Événements** : déclenchement des événements `change`, `submit` et `load` dans le runtime généré.
- **Limites** : compilation Flutter native et tests multi-plateformes à exécuter dans un environnement disposant du SDK Flutter et des dépendances.

## v0.5.36

- **SQLite générique** : le runtime Flutter généré initialise une base locale sur Android/iOS et SQLite FFI sur Windows/macOS/Linux.
- **CRUD par actions** : `data-create`, `data-read`, `data-update` et `data-delete` sont disponibles dans les actions de bouton et les événements ; les valeurs peuvent référencer des champs via `{{nomDuComposant}}`.
- **Données** : stockage local JSON par modèle dans une table SQLite commune, identifiant généré pour les créations et erreurs visibles en cas de lecture/modification impossible.
- **Dépendances** : ajout de `sqflite`, `sqflite_common_ffi` et `path` au projet Flutter généré.
- **Limites** : les produits du générateur spécialisé de stock sont encore en mémoire ; les liaisons bidirectionnelles et la compilation Flutter native restent à valider.

## v0.5.35

- Runtime Flutter : exécution des dispositions absolue, flex et grille, avec espacement configurable.
- Transmission des modèles de données, liaisons et événements 1.3 vers le code généré.
- Exécution de base des événements `click` pour messages, visibilité, navigation et réinitialisation de formulaire.
- Tests de génération flex/grille et événements. La persistance SQLite et les liaisons bidirectionnelles restent à faire.

## v0.5.34
- **Schéma 1.3** : modèle de données déclaratif (`dataModels`), événements/actions multiples par composant et disposition absolue/flex/grille avec seuils responsives.
- **Compatibilité** : le Studio migre les projets 1.0–1.2 vers 1.3 ; le Bridge et le schéma Dart acceptent 1.3.
- **Avertissement runtime** : le Bridge signale les fonctionnalités déclaratives qui ne sont pas encore entièrement exécutées par Flutter.
- **Limite connue** : rendu flex/grille, persistance SQLite et exécution des événements multiples restent à implémenter dans le runtime.

## v0.5.33
- **Schéma** : ajout de la définition JSON Schema 2020-12 du format de projet 1.2 dans `docs/berkios-project.schema.json` et de sa documentation de compatibilité.
- **Fondation P1** : formalisation du contrat existant avant la migration 1.3 ; les modèles de données, événements/actions multiples et la disposition flex/grille ne sont pas encore implémentés.

## v0.5.32
- **Correctif** : la version de l'application (`appVersion`) n'est plus toujours remplacée par « 1.0.0 » à l'ouverture d'un projet (expression régulière corrigée, test ajouté).
- **Correctif** : 9 noms du catalogue de 250 composants nettoyés (titres de section parasites issus du PDF).
- **Correctif** : limites Free/Pro du backend alignées sur celles du Studio (12 et 100 composants) ; un test garde l'alignement.
- **Correctif** : versions incohérentes (README principal, README du Bridge, backend, manifeste Office, index des exemples) ; ajout de `RELEASE_NOTES_v0.5.29.md`.
- **Documentation** : « Limites connues » et feuille de route du README mises en accord avec l'état réel.
- **Outillage** : `scripts/check-consistency.mjs`, intégration continue (`.github/workflows/ci.yml`), `.gitignore` complété.
- Non inclus : `LICENSE` (choix du propriétaire), `package-lock.json` (nécessite le réseau). Voir `RELEASE_NOTES_v0.5.32.md`.

## v0.5.31
- **BERKIOS CODE : applications en ligne de commande.** Le mot-clé `commande` (avec `argument`, `option`, `action`) est désormais pris en charge, en français et en anglais.
- Instructions : `afficher`, `afficher une erreur`, `arrêter avec le code`, `définir`, `si`/`sinon`, `répéter` ; expressions avec `et`, `+ - * /`, parenthèses et comparaisons.
- Nouvelles commandes `berkios lancer` (exécution directe), `berkios exporter` (script Node.js autonome) et `berkios nouveau --type commande`.
- Aide générée automatiquement (`--aide`), validation des arguments, codes de sortie 0/1/2, variables vérifiées à la compilation avec suggestions.
- `berkios traduire` vérifie désormais que le texte traduit redonne exactement le même programme et refuse la traduction dans le cas contraire.
- Correctifs du moteur de mots-clés : mots-clés de plus de quatre mots et mots vides finaux (« est différent de »).
- Non inclus : exécutable natif ou code Dart pour ces applications, lecture/écriture de fichiers, `règle`. Voir `compiler/README.md`.

## v0.5.30
- **Nouveau : BERKIOS CODE, compilateur v0.1** (dossier `compiler/`). Langage déclaratif en langage naturel, multilingue (français et anglais), compilé vers le projet JSON 1.2 du Studio. Un fichier `.bk` = une seule langue ; un mélange de langues est refusé avec un message explicite.
- Commande `berkios` : `--lg --fr`, `-m --lg --en`, `nouveau`, `valider`, `compiler`, `traduire` (commandes disponibles en français et en anglais).
- `berkios traduire` convertit un fichier d’une langue à l’autre sans perte de sens (les commentaires ne sont pas conservés).
- Mise en page automatique, validation avec suggestions (« Vouliez-vous dire… ? »), application de type `excel` avec cellules liées.
- Le projet compilé est accepté par le Studio et par le Bridge, qui en génère le projet Flutter multi-interface (testé).
- Ajout de `test-compiler.bat`.
- Non inclus en v0.1 : `règle`, `commande` (applications en ligne de commande), mode pilote Excel/VBA. Ces mots-clés sont reconnus et refusés explicitement. Voir `compiler/README.md`.

## v0.5.29
- Compilation Android intégrée au Studio : APK release et AAB release via le Bridge.
- Cible Android native créée automatiquement selon les plateformes du projet.
- Nom de l’application Android, identifiant de package configurable et icône Android personnalisée à partir d’un PNG.
- Notifications vertes de succès affichant le chemin de l’APK/AAB et son dossier.
- Ajout du script autonome `build-android.bat` (argument `aab` pour générer le bundle).

## v0.5.28
- Corrige la syntaxe AppId pour Inno Setup 6/7 (`AppId={{GUID}}`).
- Le Studio affiche un message de succès vert après création effective du Setup.exe, avec le dossier de sortie.
- Affiche une erreur et le journal Inno Setup si la génération échoue.

## v0.5.27

- Ajout d’un runtime Flutter de données pour charger toutes les interfaces BERKIOS, leurs dimensions, styles et widgets.
- Implémentation initiale des actions message, navigation entre pages, ouverture de modales/panneaux, visibilité des widgets, réinitialisation/soumission de formulaires et requêtes API REST.
- Prise en charge des icônes Material/Cupertino déclarées dans le projet et intégration des icônes PNG/ICO comme ressource Windows lorsque le format est pris en charge.
- Correction des scripts de build Windows : détection Inno Setup 7, contrôles d’étapes, vérification de l’exécutable et réutilisation du build existant pour créer l’installateur.
- L’icône de l’application est aussi utilisée par le script Inno Setup ; les alertes navigateur de fin de build sont remplacées par des notifications du Studio.
- Tests Bridge : 8 tests automatisés réussis. Compilation réelle Flutter/ISCC et validation visuelle Windows à effectuer sur poste Windows.

## v0.5.26

- Déclaration des polices Material/Cupertino dans les projets Flutter générés et génération des icônes sélectionnées en code Dart.
- Ajout de la génération d’installateurs Windows Inno Setup en arrière-plan après le build Flutter.
- Ajout de `build-installer.bat`, de la détection `ISCC.exe` et de tests de génération de script.

## v0.5.23
- Corrige le lancement de `flutter.bat` sous Windows en passant par `cmd.exe`.
- Affiche désormais dans le Studio le journal Flutter complet en cas de HTTP 502, avec le dossier du projet généré.
- Le Bridge renvoie un message explicite et le code de sortie lorsque le build échoue.


## v0.7.201 — Import Excel / UserForms
- Correction du parseur des UserForms VBA exportés au format `Begin VB.UserForm` et `Begin VB.*`, y compris les propriétés multiples séparées par `:`.
- Génération d’un menu latéral BERKIOS sur les interfaces issues des feuilles Excel.
- Les événements JSON `click` empêchent le faux message « Aucune action… » ; `data-create` et actions de données sont reconnues par la validation des événements.
- La navigation vers une interface déjà présente dans l’historique revient à celle-ci au lieu de déclencher une erreur.

## v0.7.250 — Tableau Excel en grille sans recherche ni actions

Ajout du composant DataTable façon cellules Excel, affichage sans pagination par défaut et option de pagination dans les propriétés. Les commandes de gestion et la recherche sont masquées dans ce mode.

## v0.7.249 — Import des vrais ListObjects Excel
- L'import navigateur lit les relations OOXML `tablePart` et préserve les noms, plages et colonnes des tableaux structurés Excel.
- L'inventaire `excelPackage` est conservé par la normalisation et les projets modulaires ; le runtime retrouve les ListObjects après sauvegarde/réouverture.
- Correctif de l'erreur `Tableau introuvable : UTILISATEUR` sur le formulaire de connexion de FACTURE AUTOMATISEE.xlsm.
- Test de régression du code `ListObjects("UTILISATEUR")` et de la recherche dans `ListColumns("NOM")` : réussi.

## v0.7.255 — Actions Modifier / Supprimer configurables dans les tableaux
- Ajout des propriétés `tableShowEditButton` et `tableShowDeleteButton`, désactivées par défaut.
- Studio : cases à cocher distinctes dans les propriétés des tableaux liés à un modèle ; chaque bouton peut être affiché indépendamment.
- Aperçu Studio : la colonne « Actions » n'apparaît que si au moins une action est activée ; aucun bouton masqué n'est rendu.
- Générateur Flutter : mêmes options et mêmes valeurs par défaut ; la colonne d'actions et chaque bouton sont conditionnels.
- Les propriétés sont conservées lors de la normalisation et de la génération du projet.
- Vérification : `node --check bridge/generator.mjs` réussi. Compilation TypeScript non exécutée (dépendances Studio absentes dans cet environnement).

## Nouveau projet → Paramètres du projet · Créer un site web
- Fichier › Nouveau projet, Ctrl+N (et le menu desktop) ouvrent désormais « Paramètres du projet » (nom, logo, description, auteur, langue, plateformes…) avant de créer le projet. Annuler ne modifie rien ; le projet en cours est enregistré dans la bibliothèque à la création.
- « Nouveau projet vierge » de l'accueil ouvre aussi cette fenêtre.
- Accueil : nouveau mode « Créer un site web » (barre latérale + action rapide). Projet autonome ciblant le Web avec une page « Accueil » ; génération via Déploiements › Web › moteur « Site web (HTML) ».
- Tests : studio/tests/nouveau-projet-parametres.test.ts.

## Intégration du registre central d'icônes

- Synchronisation du catalogue Flet vérifié depuis `berkios_icons`.
- Rendu Material via les noms de glyphes vérifiés et Cupertino via les codepoints Unicode vérifiés.
- Téléchargement des polices et licences depuis le dépôt central.
- Conservation des icônes historiques et des entrées non mappées sans codepoint inventé.
