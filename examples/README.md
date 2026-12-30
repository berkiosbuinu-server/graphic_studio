# Exemples BERKIOS GRAPHIC

## Importer un exemple
1. Lancez BERKIOS GRAPHIC avec `start.bat`.
2. Ouvrez **Fichier → Importer**.
3. Sélectionnez un fichier `.berkios.json` du dossier `examples`.
4. Passez en mode **Aperçu** pour tester les boutons et formulaires.

Consultez [`INDEX.md`](INDEX.md) pour les objectifs, les modes et les limites de chaque exemple. Les fichiers `.berkios.json` sont des configurations importables, pas des applications compilées.


Le fichier `dashboard-commercial.berkios` est un exemple du nouveau format enveloppé. Il contient le projet JSON et un checksum SHA-256 ; les anciens `.berkios.json` restent pris en charge.


## Génération Flutter — gestion de stock

Le fichier `gestion-stock.berkios` est le paquet prêt pour BERKIOS BRIDGE. `gestion-stock-flutter/` contient les fichiers source Flutter générés par ce paquet. Pour régénérer le projet, démarrez `bridge/server.mjs`, puis envoyez le paquet à `POST /api/generate` avec le jeton Bearer local. Voir `bridge/README.md`.

Le projet de stock est un projet BERKIOS ordinaire (schéma 1.3) : un modèle `produit` SQLite avec données initiales (`seed`), un tableau lié (recherche, tri, modification, suppression), trois indicateurs (références, unités, prix moyen) et un formulaire d'ajout. Il est généré par le même runtime que tous les autres exemples. Pour le reconstruire : `node scripts/build-stock-example.mjs`. La compilation doit être effectuée sur un poste équipé de Flutter ; le Dart généré n'a pas été compilé dans l'environnement de préparation.

Limite : le filtre « stocks bas » et l'ajustement de quantité de l'ancienne version spécialisée ne sont pas reproduits (le runtime générique n'a pas encore de filtres de tableau ni de calculs entre champs).


## Exemple d’application — calculatrice scientifique

- Importez `calculatrice-scientifique.berkios.json` pour voir la maquette dans le Studio.
- Le projet Flutter complet et interactif se trouve dans `calculatrice-scientifique-flutter/`. Exécutez `flutter pub get`, puis `flutter run`.
- La calculatrice n’est volontairement **pas** un composant du catalogue.

## Exemples avec bibliothèques (v0.7.79)

- `bibliotheques/01-bloc-notes-systeme.berkios.json` : bloc-notes qui utilise la bibliothèque `systeme` (la définition est embarquée dans le projet). `bibliotheques/02-echeances-datetime.berkios.json` : échéances, jours restants et chronomètre avec `datetime`. Voir `bibliotheques/README.md`.


## Navigation latérale et contenu de droite (v0.7.98)

- `navigation-laterale-contenu-droit.berkios.json` : exemple fonctionnel d’un shell principal persistant avec un menu latéral (Tableau de bord, Produits, Ventes, Paramètres) et une zone de contenu à droite.
- Importez le fichier, passez en **Aperçu**, puis cliquez sur les quatre entrées. La barre latérale reste montée ; seule la section affichée dans le panneau droit change.
- Le moteur introduit l’action `navigate-content`, ainsi que les propriétés d’interface `contentHostWidgetId` (panneau hôte) et `contentDefaultInterfaceId` (section initiale). Dans le Studio, sélectionnez l’interface principale, ouvrez **Propriétés > Interface**, choisissez le panneau hôte et l’interface initiale. Configurez ensuite les boutons du menu avec l’action **Afficher dans la zone de contenu**.
- `open-interface` reste disponible pour les vrais changements d’interface et les fenêtres/modales ; il n’est pas remplacé par cette nouvelle action.


## Navigation latérale repliable (v0.7.99)

- `navigation-laterale-repliable.berkios.json` : reprend le shell de navigation de l’exemple précédent et ajoute un bouton ☰ en haut à gauche.
- Le bouton masque ou affiche la barre latérale ; la zone de contenu s’étend automatiquement quand le menu est replié. Le bouton reste accessible pour rouvrir la barre.
- Configurez `sidebarWidgetId` dans Propriétés → Interface. Pour coder le comportement au niveau du composant, utilisez `quand clic` puis `basculer-barre-laterale` (en remplacement de l’action, pas en plus).


## Exemples Excel et VBA

Voir [`excel/README.md`](excel/README.md) pour les exemples de formulaires Excel, composants UserForms, liaisons de cellules et fichiers VBA associés. Ce dossier doit être conservé et enrichi à chaque évolution du pipeline Excel/VBA.


## Nouveaux domaines métier — v0.7.283

Le dossier `domaines-metier/` contient dix applications importables qui illustrent les nouvelles familles de commandes BERKIOS CODE : sécurité et identité, géographie, santé/laboratoire, finance/comptabilité, statistiques, réseau/API, publication de documents, commerce/logistique, pédagogie et agriculture/environnement.

Chaque projet utilise un script de composant déclenché au clic. Les exemples de santé sont des calculateurs généraux de démonstration : ils ne constituent pas un dispositif médical ni un avis clinique.

Voir `domaines-metier/README.md` pour le catalogue des dix projets.


## Application d'alphabétisation syllabique

`application/education/alphabetisation-syllabique.berkios.json` : apprendre à lire et à écrire (alphabet, syllabes, mots, écriture, dictée, jeux), avec voix (`dire`, catégorie Audio). Voir `application/education/README.md`. Régénération : `node scripts/build-alphabetisation-example.mjs`.

## Jeu puzzle — taquin

`application/jeux/puzzle-taquin.berkios.json` : puzzle coulissant 4×4 (mélange résoluble, coups, temps, meilleur score). Voir `application/jeux/README.md`. Régénération : `node scripts/build-puzzle-taquin-example.mjs`.

`application/donnees/suivi-stock-datatable.berkios.json` : suivi de stock avec un DataTable rempli et piloté par le code (colonnes typées, JSON, ajout, +10, filtres, sélection, totaux, export CSV). Voir `application/donnees/README.md`. Régénération : `node scripts/build-datatable-example.mjs`.

`application/dates/reservations-datepicker.berkios.json` : réservations et rendez-vous avec les 5 styles du sélecteur de date (déroulant, calendrier, bande de semaine, molettes, listes) pilotés par le code `dp-*` (plage, limites, jours désactivés, repères, champs liés, âge, boîte à outils qui change le style). Voir `application/dates/README.md`.

## Atelier de navigation

`application/navigation/atelier-navigation.berkios.json` : les 7 composants « Navigation & menus » (onglets, barre latérale, fil d'Ariane, précédent/suivant, menu contextuel, pagination) dans 5 interfaces. Voir `application/navigation/README.md`.

## Atelier de progression

`application/progression/atelier-progression.berkios.json` : 12 styles de barre de progression (horloge, serpent Play Store, anneau, jauge, vague…) dans 4 interfaces. Voir `application/progression/README.md`. Régénération : `node scripts/build-progression-example.mjs`.

## Lecteur Markdown

`application/markdown/index.html` : application autonome pour lire des fichiers `.md` (plan, recherche, thèmes, édition de la source, impression, export HTML), construite sur la bibliothèque `mdlab`. Voir `application/markdown/README.md`. Mise à jour du moteur : `node mdlab/tools/build-bundle.mjs` puis recopier `mdlab/dist/mdlab.js` dans `application/markdown/`.
