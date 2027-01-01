# Exemples BERKIOS GRAPHIC

Classement : `<type de programmation>/<schéma>/`, et `Library/<bibliothèque>/` pour les applications de bibliothèque.

| Dossier | Contenu |
|---|---|
| `visuel/` (1, 1.1, 1.2, 1.3) | Interfaces sans code de composant |
| `berkios-code/1.3/` | Code de composants BERKIOS |
| `python/1.3/` | Python et code BERKIOS |
| `excel/` (1, 1.2) | Classeurs, VBA, liaisons Excel |
| `berkios-core/` | Programmes et modules `.bk` |
| `flutter/` | Projets Flutter générés |
| `javascript/` | Runtime Node et Web |
| `Library/` | Un dossier par bibliothèque |

Bibliothèques : `Library/batterie/`, `Library/berkrypt/`, `Library/comptalib/`, `Library/datetime/`, `Library/easyapi/`, `Library/fichiers/`, `Library/ftplab/`, `Library/golib/`, `Library/kconnect/`, `Library/kpartage/`, `Library/mdlab/`, `Library/mygame/`, `Library/numlib/`, `Library/passo/`, `Library/pdflab/`, `Library/pdfreader/`, `Library/randomy/`, `Library/requeto/`, `Library/systeme/`, `Library/uuid/`, `Library/video/`.

## Détail des exemples

Tous les projets sont importables dans le Studio via **Fichier → Importer**. Les données métier des trois premiers exemples sont fictives. Les projets restent locaux tant qu’ils ne sont pas exportés ou qu’une action externe n’est pas configurée.

| Fichier | Objectif | Mode | Test rapide |
|---|---|---|---|
| `visuel/1.2/dashboard-commercial.berkios.json` | KPI, période et ventes fictives | Autonome | Importer, puis passer en Aperçu et cliquer sur le bouton d’actualisation (message de démonstration). |
| `visuel/1.3/gestion-stock.berkios.json` | Projet source de stock pour le Studio | Autonome | Importer dans le Studio ; l'aperçu reste une maquette sans persistance. |
| `visuel/1.3/gestion-stock.berkios` | Paquet vérifié pour le Bridge | Autonome | Envoyer à `POST /api/analyze` puis `POST /api/generate`. |
| `flutter/gestion-stock-flutter/` | Projet Flutter généré | Autonome | Ouvrir le dossier avec Flutter ; exécuter `flutter pub get`, puis `flutter run -d windows`. |
| `visuel/1.2/gestion-clients.berkios.json` | Liste, fiche client et validation | Autonome | Aperçu, tester les champs obligatoires et l’e-mail. Aucune sauvegarde serveur. |
| `excel/1.2/excel-ventes.berkios.json` | Formulaire associé à des cellules Excel | Excel | Dans un classeur, créez la feuille `Ventes`, les colonnes A:D et la cellule C10, puis ouvrez le complément et testez la validation. |
| `visuel/1.2/test-api-rest.berkios.json` | Requête HTTP et affichage de réponse | API REST | Internet requis. Dans Aperçu, cliquer sur « Envoyer la requête ». Le serveur doit autoriser CORS. |
| `visuel/1.1/dashboard.berkios.json` | Exemple historique de tableau de bord | Excel (ancien scénario) | Importer pour vérifier la compatibilité des exemples précédents. |
| `visuel/1.2/multi-interface.berkios.json` | Navigation entre interfaces | Autonome | Importer, puis tester les actions d’ouverture d’interface. |
| `visuel/1/legacy-v1.0.berkios.json` | Migration d’un ancien format | Import / migration | Importer et vérifier la conversion du schéma 1.0. |
| `berkios-code/1.3/calculatrice-scientifique.berkios.json` | Calculatrice scientifique pilotée par du code BERKIOS CODE (une touche = un script) | Autonome | Importer dans le Studio, passer en Aperçu, cliquer sur les touches. Le projet interactif complet est dans `flutter/calculatrice-scientifique-flutter/`. |
| `berkios-code/1.3/chargement-bienvenue.berkios.json` | Deux interfaces : barre de progression puis bienvenue avec message en circulation | Autonome | Importer, passer en Aperçu. |
| `berkios-code/1.3/brique-qui-avance.berkios.json` | Une brique avance au clic sur « Avancer » ou à la barre d'espace (flèches, reculer, recommencer, arrivée) | Autonome | Importer, passer en Aperçu, cliquer sur « Avancer » puis appuyer sur Espace. |
| `berkios-code/1.3/compte-connexion-accueil.berkios.json` | Trois interfaces : Inscription (nom + mot de passe), Connexion, Accueil avec barre latérale à 3 menus | Autonome | Aperçu : créer un compte, se connecter, cliquer sur les menus. Comptes mémorisés dans le navigateur (démo : mots de passe non chiffrés). |
| `berkios-code/1.3/lecteur-audio-mp3.berkios.json` | Lecteur audio : lecture, pause, arrêt, ±10 s, volume, progression, choix d'un MP3, Espace = lecture/pause | Autonome | Aperçu : cliquer sur « Lecture » (un morceau de démonstration de 16 s est inclus) ou choisir un fichier MP3. |
| `berkios-code/1.3/utilisateurs-cartes-par-code.berkios.json` | **Cartes par code** : liste d'utilisateurs dont les cartes (panneau, labels, pastille de statut, boutons Modifier / Statut / Supprimer) sont créées par la boucle `cartes`, sans composant dessiné à la main | Autonome | Aperçu : ajouter des utilisateurs ; chaque ajout crée une carte, Statut bascule Actif / Inactif, Supprimer demande confirmation. |
| `Library/video/lecteur-video.berkios.json` | Lecteur vidéo : lecture, pause, ±10 s, volume, vitesse, boucle, plein écran, curseur de position, choix d'un fichier, raccourcis clavier (bibliothèque `video`) | Autonome | Aperçu : cliquer sur « Lecture » (vidéo de démonstration de 8 s incluse) ou choisir un fichier. Voir `Library/video/README.md`. |
| `Library/requeto/requeto-client-api.berkios.json` | Client d'API HTTP GET : adresse composée, paramètre facultatif, envoi direct ou avec cache 30 s, lecture d'un champ JSON avec valeur par défaut (bibliothèque `requeto`) | Autonome | Aperçu : raccourci puis « Envoyer » (Internet requis ; JSONPlaceholder) |
| `Library/easyapi/client-serveur/taches-client-serveur.berkios.json` | **Application client-serveur** : client de tâches (bibliothèque `easyapi`) + serveur Node.js autonome `serveur.mjs` + `openapi.json` ; essai sans serveur dans le Studio ou contre le vrai serveur (clé d'API, import en masse, pagination par curseur) | Autonome (architecture client-serveur) | Aperçu : essai direct ; ou `EASYAPI_KEYS="app:write:…" node serveur.mjs` puis « Se connecter » (README du dossier) |
| `Library/easyapi/clients-commandes/clients-commandes.berkios.json` | **Application client-serveur sur AutoBackend** : la base dessinée dans BERKIOS SQL (clients, commandes, relation en cascade) est hébergée par AutoBackend (PostgreSQL) et appelée avec `easyapi` (connexion par jeton, ajout, listes, suppression) | Client-serveur (AutoBackend) | Créer le serveur AutoBackend, synchroniser le schéma depuis BERKIOS SQL (moteur « AutoBackend »), créer un utilisateur, puis « Se connecter » (README du dossier) |
| `Library/pdflab/index.html` | Atelier PDF : éditeur de blocs (titres, texte, tableaux, graphiques, code-barres), modèles Facture/Rapport/Lettre, onglet « Code pdfLab », aperçu en direct, **Imprimer** et **Télécharger** (bibliothèque `pdflab`) | Autonome (page web) | Ouvrir `index.html` dans un navigateur |
| `Library/pdflab/pdflab-facture.berkios.json` | Facture PDF avec la bibliothèque `pdflab` : saisie, aperçu, impression, téléchargement, version protégée par mot de passe, QR code | Projet BERKIOS (Studio ou moteur du protocole) | Ouvrir dans le Studio, cliquer sur Aperçu |
| `Library/mdlab/index.html` | **Lecteur Markdown** : ouvrir des fichiers `.md` (un ou plusieurs, dossier, glisser-déposer, coller), plan, recherche, thèmes, modes Lecture/Source/Double, cases à cocher, mise en forme, export HTML, impression (bibliothèque `mdlab`) | Page autonome | Ouvrir `index.html`, puis « Voir un exemple » |
| `berkios-code/1.3/education/alphabetisation-syllabique.berkios.json` | **Alphabétisation (méthode syllabique)** : alphabet, syllabes consonne + voyelle, 18 mots, écriture au doigt, dictée au clavier, deux jeux, étoiles mémorisées (commande `dire`) | Autonome | Aperçu : « Les syllabes », choisir une consonne puis une syllabe (cliquer d'abord pour activer le son). Voir `berkios-code/1.3/education/README.md`. |
| `berkios-code/1.3/jeux/puzzle-taquin.berkios.json` | **Jeu puzzle (taquin 4×4)** : mélange toujours résoluble, clic ou flèches, coups, temps, meilleur score mémorisé | Autonome | Aperçu : cliquer les tuiles voisines de la case vide. Voir `berkios-code/1.3/jeux/README.md`. |
| `berkios-code/1.3/donnees/suivi-stock-datatable.berkios.json` | **Suivi de stock (DataTable)** : tableau de données rempli et piloté par le code — colonnes typées, JSON, formulaire d'ajout, +10, filtres, sélection, totaux, export CSV | Autonome | Aperçu : cliquer une ligne, trier, rechercher, générer 200 articles |
| `berkios-code/1.3/dates/reservations-datepicker.berkios.json` | **Réservations & rendez-vous (sélecteur de date)** : les 5 styles (déroulant, calendrier, bande, molettes, listes) pilotés par le code `dp-*` — plage, nuits et total, champs liés, jours désactivés, repères, âge, changement de style par le code |
| `berkios-code/1.3/progression/atelier-progression.berkios.json` | **Atelier de progression** : 12 styles de barre (horloge, serpent Play Store, anneau, jauge, vague, batterie, segments, points, étapes…) — galerie, chargements indéterminés, installation façon Play Store, minuteur à horloge | Autonome (4 interfaces) | Aperçu : lecture/pause, vitesse, bouton « Installer », minuteur. Voir `berkios-code/1.3/progression/README.md`. |
| `berkios-code/1.3/navigation/atelier-navigation.berkios.json` | **Atelier de navigation** : mini-boutique de 5 interfaces utilisant les 7 composants Navigation & menus (onglets, barre latérale, fil d'Ariane, précédent/suivant, menu contextuel, pagination liée à un tableau) | Autonome | Importer, passer en Aperçu ; voir `berkios-code/1.3/navigation/README.md`. |
| `berkios-code/1.3/education/atelier-dessin-pedagogique.berkios.json` | **Atelier de dessin pédagogique** : légendes à placer avec vérification, carte à repères, traceur de fonctions, tableau blanc | Autonome | Aperçu : glisser les étiquettes puis « Vérifier » ; dessiner sur le tableau blanc. |
| `berkios-code/1.3/application-meteo.berkios.json` | Météo d'une ville (actuelle + 4 jours) via l'API Open-Meteo | Autonome | **Internet requis.** Aperçu : la météo de Lagos s'affiche ; saisir une ville + Entrée, ou cliquer sur un bouton de ville. |
| `flutter/calculatrice-scientifique-flutter/` | Application scientifique Flutter multiplateforme | Autonome | `flutter pub get`, puis `flutter run -d windows`. |

| `Library/pdfreader/05-lecteur-pdf-natif.berkios.json` | Lecteur PDF natif : sélection d’un PDF depuis PC/mobile et affichage réel du document | Flutter multiplateforme | Importer puis générer l’application ; `flutter pub get`, `flutter run`. Sur Windows, activer le Mode développeur pour `pdfrx`. |

## Limites connues

- Les tableaux de démonstration utilisent du texte statique ; ce ne sont pas encore des grilles de données CRUD connectées.
- Le formulaire client valide localement les champs mais ne persiste pas les enregistrements ; le formulaire de stock enregistre dans SQLite (application générée).
- La liaison Excel ne fonctionne que lorsque le Studio est exécuté dans un complément Office compatible et que la feuille/plage existe.
- L’exemple API utilise une API publique de test. L’accès dépend d’Internet, de CORS et de la disponibilité du service. Pour des API privées, utilisez un backend sécurisé et ne stockez jamais de clés secrètes dans le projet.

## Nouveautés v0.5.15

Pour l’exemple API REST, vous pouvez utiliser `{{nom_interne}}` dans l’URL et le corps JSON d’une action de bouton. Pour afficher une réponse JSON en tableau, choisissez un composant de type Tableau comme cible de réponse. Les résultats sont temporaires et ne remplacent pas une base de données persistante.


## Nouveautés Studio v0.5.16

Les projets peuvent désormais enregistrer explicitement leur mode `excel/1.2` ou `standalone`. Les exemples commerciaux, stock, clients et API sont autonomes ; `excel/1.2/excel-ventes.berkios.json` est destiné au mode Excel. La bibliothèque d’icônes et les styles de survol sont configurés dans le Studio.


## Paquet de démonstration `.berkios`

- `visuel/1.2/dashboard-commercial.berkios` : même scénario commercial exporté au nouveau format paquet, avec checksum SHA-256. Utilisez-le pour tester l’import `.berkios`.

## Génération Flutter v0.5.18

Le paquet `visuel/1.3/gestion-stock.berkios` est un projet standard (schéma 1.3) avec un modèle de données SQLite et des données initiales ; BERKIOS BRIDGE le traite comme n'importe quel autre projet. La compilation finale n'est possible que sur un poste configuré avec Flutter et les outils natifs requis.

## Nouveaux exemples v0.7.50 — événements multilingues

Dix applications pratiques sont disponibles dans `examples/evenements/` : compteur, calculatrice, alerte de stock, suivi des dépenses, tâches, rendez-vous, avis client, calcul de remise, demande d’accès et suivi de commandes. Voir `examples/evenements/README.md`. Les actions message acceptent désormais `messages` par langue (`fr`, `en`, `es`, `sw`, `ar`).

## Exemples v0.7.79 — bibliothèques BERKIOS CODE

`examples/bibliotheques/` : applications qui utilisent des bibliothèques de commandes (`.bkl`). `01-bloc-notes-systeme.berkios.json` utilise la bibliothèque `systeme` (sauvegarde, restauration, copie et export de texte) ; `02-echeances-datetime.berkios.json` utilise `datetime` (v0.7.80) avec `systeme`. Voir `examples/bibliotheques/README.md` et `docs/LIBRARIES.md`.


## Navigation d’application

| Fichier | Objectif | Test rapide |
|---|---|---|
| `visuel/1.3/navigation-laterale-contenu-droit.berkios.json` | Exemple d’espace de gestion avec menu latéral et sections Tableau de bord, Produits, Ventes et Paramètres | Importer, passer en Aperçu et cliquer sur les entrées de gauche. La navigation actuelle ouvre des interfaces distinctes ; voir la limite dans `examples/README.md`. |

- `visuel/1.3/navigation-laterale-repliable.berkios.json` — shell persistant avec bouton de repli/dépli de la barre latérale.

- [Accès contrôlé aux fichiers externes et lecture de liens](../docs/ACCES_FICHIERS_EXTERNES.md)

## Composant natif de connexion réseau

Le composant `État du réseau natif` (`system.network.status`) est disponible dans la bibliothèque Studio et s’intègre automatiquement aux projets Flutter qui l’utilisent. Documentation : `docs/COMPOSANT_RESEAU_NATIF.md`.


## Bibliothèque native Batterie — v0.7.103

La bibliothèque `batterie` est disponible dans `libraries-repo/libraries/batterie.bkl` et dans le catalogue `libraries-repo/dist/index.json`. Exemple de script :

```text
quand ouverture
  lire-batterie "$niveau" "$etat"
  message "Batterie : $niveau % — $etat"
```

La commande s’exécute dans une application Flutter générée. Le support dépend de la plateforme et de l’appareil ; le Studio ne simule pas la batterie.


## Applications système

Voir [`berkios-code/1.3/systemes/README.md`](systemes/README.md) pour les 10 exemples système importables : explorateur de fichiers, bloc-notes, réseau, journal, sauvegarde, tâches, paramètres, presse-papiers, configuration et maintenance.

- `Library/mygame/solitaire.berkios.json` — plateau de solitaire Klondike et exemple de la bibliothèque MyGame 1.1 (pioche de démonstration, règles de cartes).


## Nouveaux domaines métier — v0.7.283

Dix projets sont regroupés dans `berkios-code/1.3/domaines-metier/` : sécurité & identité, géographie & cartographie, santé & laboratoire, finance & comptabilité, sciences & statistiques, réseau & API, documents & publication, commerce & logistique, éducation & pédagogie, agriculture & environnement. Le détail et les fichiers sont listés dans `berkios-code/1.3/domaines-metier/README.md`.
| `python/1.3/python/analyse-ventes-numpy-pandas.berkios.json` | **Python + BERKIOS ensemble** : analyse de ventes — NumPy génère les données, pandas calcule, BERKIOS pilote l'interface, la validation et les couleurs | Autonome | Aperçu (Bridge + Python avec NumPy et pandas) : « Régénérer », ajouter une vente, filtrer, saisir `df.montant.quantile(0.9)` dans la console. Voir `python/1.3/python/README.md` |
| `python/1.3/python/atelier-facturation-pdf-excel.berkios.json` | **Python + BERKIOS ensemble** : facturation — totaux en BERKIOS ; logo (Pillow), facture PDF (ReportLab) et classeur Excel (openpyxl) en Python | Autonome | Aperçu (Bridge + Python avec Pillow, ReportLab, openpyxl) : ajouter des lignes, « Créer le logo », « Facture PDF », « Export Excel » |
| `berkios-code/1.3/defilement/application-defilante.berkios.json` | Interfaces défilantes : vertical, horizontal, deux sens, commandes `defiler` | Autonome | Aperçu, puis boutons « Aller en bas », « Aller à droite », « Coin bas-droite ». |
