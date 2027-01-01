# Exemples avec bibliothèques BERKIOS CODE — v0.7.81

Applications qui utilisent des **bibliothèques** (`.bkl`) : des commandes supplémentaires, écrites en BERKIOS CODE, que l'on ajoute au projet
depuis le Studio (*Code → Bibliothèques*). Spécification : `docs/LIBRARIES.md`.

## 01 — Bloc-notes (bibliothèque `systeme`)

`01-bloc-notes-systeme.berkios.json` : une note de texte qui

| Bouton | Commande de la bibliothèque | Ce qu'elle fait (commandes intégrées développées) |
|---|---|---|
| Sauvegarder | `sauvegarder-valeur "bloc-note" "note"` | `stocker` : mémorise la note pour la prochaine ouverture |
| Restaurer | `restaurer-valeur "bloc-note" "note" "Aucune note mémorisée"` | `lire` : relit la note (valeur par défaut si rien n'est mémorisé) |
| Copier | `copier-valeur "note"` | `copier-presse-papiers` + message de confirmation |
| Exporter (.txt) | `systeme.exporter-texte "bloc-note.txt" "note"` | `telecharger` : enregistre un fichier texte |

Au démarrage, le composant `titre` exécute `quand chargement` → `restaurer-valeur …` : la dernière note réapparaît toute seule.
Le bouton Exporter montre la **forme qualifiée** `bibliothèque.commande`, utile en cas de nom ambigu.

### Ouvrir l'exemple
1. Démarrer le Bridge et le Studio, puis ouvrir `01-bloc-notes-systeme.berkios.json`.
2. La définition de `systeme` est **déjà dans le fichier** (champ `libraries`) : l'exemple fonctionne sans connexion et sans installer quoi que ce soit.
   Pour retrouver la bibliothèque dans le Studio : *Code → Bibliothèques → Projet*.
3. Mode Aperçu : saisir une note, essayer chaque bouton.
4. Génération Flutter : la bibliothèque est intégrée à `lib/main.dart` ; l'application obtenue est autonome. La note mémorisée est enregistrée dans un fichier du dossier de données de l'application.

### Régénérer le fichier
`node scripts/build-bibliotheque-systeme-example.mjs` (lit `libraries-repo/libraries/systeme.bkl` : l'exemple suit toujours la bibliothèque publiée).

## 02 — Échéances et chronomètre (bibliothèques `datetime` + `systeme`)

`02-echeances-datetime.berkios.json` : au démarrage, l'heure, le jour et une échéance à 30 jours sont remplis (`date-et-heure`, `jour-actuel`, `dans-jours`).

| Bouton | Commandes de bibliothèque |
|---|---|
| Actualiser l'heure | `date-et-heure`, `jour-actuel` |
| Dans 30 jours | `dans-jours "echeance" 30` |
| Calculer | `jours-restants`, `est-passee` |
| Copier le résumé | `date-courte` (sur une copie), puis `copier-valeur` (de `systeme`) |
| Démarrer / Lire le chrono | `chrono-demarrer`, `chrono-lire`, `formater-duree` |

Les deux bibliothèques sont embarquées dans le projet. Régénérer : `node scripts/build-bibliotheque-datetime-example.mjs`. Référence : `libraries-repo/docs/datetime.md`.

## Limites
- `copier-presse-papiers` et `telecharger` dépendent de la plateforme (permissions déclarées par la bibliothèque : presse-papiers, fichiers, stockage).
- Le Dart généré n'a pas été compilé dans l'environnement de préparation.


## 05 — Lecteur PDF natif (sélection du fichier et lecture réelle)

`05-lecteur-pdf-natif.berkios.json` utilise le composant natif `pdfreader` ajouté au générateur Flutter.

- Le bouton **Choisir un PDF** ouvre le sélecteur de fichiers de l'appareil (PC Windows, Android, iOS, macOS, Linux et Web, selon les capacités de la plateforme).
- Le fichier sélectionné est ouvert par `pdfrx` et son contenu PDF réel est rendu dans l'application, pas simulé par des champs de pages.
- Le lecteur prend en charge le défilement, le zoom tactile/souris et la sélection de texte fournis par le moteur PDF.
- Les commandes de la bibliothèque `pdfreader` restent utiles pour la progression, les signets et la reprise, mais elles ne sont pas le moteur de rendu PDF. Le composant natif assure l'ouverture et l'affichage du document.

Après ouverture dans le Studio, générez l'application Flutter, puis exécutez `flutter pub get` et `flutter run`. Pour Windows, `pdfrx` nécessite d'activer le **Mode développeur Windows** conformément à sa documentation.

## 06 — Dino : le jeu du dinosaure de Chrome (bibliothèque `mygame` + composant « Canevas de jeu »)

`06-dino-chrome.berkios.json` est un clone du jeu hors ligne de Chrome, **entièrement écrit en BERKIOS CODE** dans le code d'un seul composant, le canevas `jeu`.

- **Jeu** : sauts, dinosaure qui court (2 images), se baisse (↓), chute rapide en l'air, cactus (petits, grands, groupes de 1 à 3), ptérodactyles à trois hauteurs après 200 points, vitesse croissante, défilement du sol, nuages, score sur 5 chiffres qui clignote tous les 100 points, record `HI` mémorisé, mode nuit tous les 700 points, écran « GAME OVER » avec bouton rejouer (blocage d'une demi-seconde après la défaite), sons.
- **Commandes** : espace ou ↑ (ou clic) pour sauter, ↓ pour se baisser (`quand touche-relachee bas` le relève), espace/↑ pour rejouer.
- **Structure du script** : `fonction preparer` (sprites), `fonction reinitialiser`, `fonction apparaitre` (nouvel obstacle), `fonction collisions`, `fonction dessiner`, puis `quand chargement`, `toutes les 20 ms` (50 images par seconde) et les touches.
- **Commandes `mygame` utilisées** : `jeu-canevas`, `jeu-image`, `jeu-afficher`, `jeu-sprite`, `jeu-texte`, `jeu-rect`, `jeu-sauter`, `jeu-gravite`, `jeu-sol`, `jeu-defiler`, `jeu-collision`, `jeu-animer`, `jeu-hasard`, `jeu-choisir`, `jeu-score-texte`, `jeu-record-charger`, `jeu-record-sauver`, `jeu-son-saut`, `jeu-son-point`, `jeu-son-perdu`.

### Régénérer le fichier
`node scripts/build-bibliotheque-mygame-example.mjs` (lit `libraries-repo/libraries/mygame.bkl` et `scripts/dino-sprites.json`).
Test de simulation : `cd studio && node --experimental-strip-types --test tests/library-mygame.test.ts` (3000 images jouées par un robot, sans erreur).

