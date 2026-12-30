# BERKIOS CODE — bibliothèques

Bibliothèques de commandes pour BERKIOS CODE (code des composants), téléchargées depuis le Studio :
**Code → Bibliothèques**. Chaque release GitHub publie `index.json` (catalogue avec empreintes SHA-256) et un fichier
`<id>-<version>.bkl` par bibliothèque.

Le Studio lit : `https://github.com/berkiosbuinu-server/berkios-code/releases/latest/download/index.json`
(le dépôt doit donc être **public** et la dernière release ne doit être ni brouillon ni pré-version).

## Ajouter ou modifier une bibliothèque
1. Créer `libraries/<id>.bkl` (format `berkios-library/1`, voir [`docs/FORMAT.md`](docs/FORMAT.md)).
2. `node scripts/build-release.mjs` puis `node --test "tests/*.test.mjs"` pour contrôler et construire `dist/`.
3. Incrémenter `version` dans le `.bkl`, valider (`git commit`, `git push`), puis publier :
   `git tag v1.2.0 && git push origin v1.2.0` (le workflow `release.yml` crée la release).

Une bibliothèque ne contient **que des commandes écrites en BERKIOS CODE** (macros) : aucune exécution de programme.
Elle déclare les permissions de l'hôte qu'elle utilise ; le Studio les vérifie et les affiche avant l'ajout.

## Bibliothèques fournies
| id | contenu |
|---|---|
| `systeme` | `copier-valeur`, `exporter-texte`, `sauvegarder-valeur`, `restaurer-valeur` (fr, en, es, sw) |
| `datetime` | `date-et-heure`, `heure-courte`, `jour-actuel`, `date-courte`, `date-iso`, `dans-jours`, `dans-mois`, `jours-restants`, `jours-ecoules`, `est-passee`, `formater-duree`, `chrono-demarrer`, `chrono-lire` (fr, en, es, sw) — voir [`docs/datetime.md`](docs/datetime.md) |
| `randomy` 1.0.0 | Clone de `random` de Python (30 commandes) : `seed`, `randint`, `randrange`, `choice`, `choices`, `sample`, `shuffle`, lois de probabilité, `getrandbits`, `getstate`/`setstate`… mêmes tirages que CPython pour une même graine (fr, en, es, sw) — voir [`docs/randomy.md`](docs/randomy.md) |
| `golib` 1.0.0 | Clone de `pathlib` et `os.path` de Python (37 commandes) : `name`, `stem`, `suffix`, `parent`, `parts`, `joinpath`, `with_suffix`, `relative_to`, `match`, `normpath`, `relpath`, `commonpath`, `splitext`… chemins POSIX et Windows, calcul lexical sans disque (fr, en, es, sw). Aucune permission. |
| `numlib` 1.0.0 | Équivalent de NumPy (164 commandes) : `array`, `zeros`, `arange`, `linspace`, `reshape`, `slice`, `sum`, `mean`, `std`, `sort`, `unique`, `dot`, `matmul`, `det`, `inv`, `solve`, `qr`, `svd`, `eigh`, `polyfit`, `interp`… tableaux N-D avec diffusion et axes ; noms NumPy et français ; aucune permission. Référence : `docs/numlib.md`. |
| `video` 1.0.0 | Lecteur vidéo (24 commandes) : `ouvrir-video`, `lecture-pause-video`, `aller-a-video`, `volume-video`, `vitesse-video`, `boucle-video`, `plein-ecran-video`, `temps-video`… (fr, en, es, sw). Permission `video`. Voir `docs/video.md`. |
| `fichiers` 1.2.0 | Fichiers virtuels, ajout de ligne, suppression récursive virtuelle, lecture/écriture de fichiers réels et gestion de dossiers dans le répertoire de travail confiné. |
| `mygame` 1.0.0 | Création de jeux 2D : `jeu-canevas`, `jeu-image`, `jeu-afficher`, `jeu-rect`, `jeu-ligne`, `jeu-cercle`, `jeu-texte`, `jeu-sprite`, `jeu-gravite`, `jeu-sol`, `jeu-sauter`, `jeu-defiler`, `jeu-collision`, `jeu-animer`, `jeu-hasard`, `jeu-choisir`, `jeu-score-texte`, records et sons (fr, en). Voir [`docs/mygame.md`](docs/mygame.md). |
| `requeto` 1.0.0 | Requêtes HTTP GET (8 commandes) : `obtenir`, `obtenir-json`, `obtenir-formate`, `champ-ou`, `parametre-url`, `obtenir-cache`, `age-cache`, `vider-cache` — adresse vérifiée, extraction JSON, paramètres encodés, cache temporisé (fr, en, es). Permissions `reseau`, `stockage`. Voir [`docs/requeto.md`](docs/requeto.md). |
| `pdflab` 1.0.0 | Génération de PDF (39 commandes) : `pdf-nouveau`, `pdf-titre`, `pdf-texte`, `pdf-tableau`, `pdf-graphique`, `pdf-code-barres`, `pdf-generer`, `pdf-apercu`, `pdf-imprimer`, `pdf-telecharger`… (fr, en). Permissions `impression`, `fichiers`. Voir [`docs/pdflab.md`](docs/pdflab.md). |
| `uuid` 1.0.0 | Identifiants uniques (12 commandes) : `uuid4`, `uuid4-hex`, `uuid-urn`, `uuid-court`, `uuid4-secure`, `uuid4-seeded`, `uuid-nil`, `uuid-max`, `uuid-valide`, `uuid-version`, `uuid-normaliser`, `uuid-egal` (fr, en, es, sw). Aucune permission. Voir [`docs/uuid.md`](docs/uuid.md). |

## Licence
MIT — voir [`LICENSE`](LICENSE).


## Passo — mots de passe et sessions (bibliothèque native)

Passo n'est pas une bibliothèque `.bkl` (macros) mais un module natif exécuté par le Bridge : voir `docs/passo.md`, `passo/` et son manifeste `passo/passo.manifest.json`.


## KPartage — moteur de partage (bibliothèque native)

KPartage n'est pas une bibliothèque `.bkl` : c'est un module natif exécuté par le Bridge (comme Passo), car il manipule des appareils, des clés, des fichiers et des messages signés. 36 commandes `partage-*` (permissions `share.*`). Voir `kpartage/README.md` et `kpartage/COMMANDES.md`. Il sera complété par KConnect (connexion/découverte) et KTransfer (transferts).

## KConnect — connexion et découverte (bibliothèque native)

Transport IP + découverte UDP pour KPartage, 14 commandes `connect-*` (permissions `connect.read|manage`). Voir `kconnect/README.md` : il précise ce que Berkios peut faire (Wi-Fi, Ethernet, hotspot et Wi-Fi Direct établis par le système) et ne peut pas faire (créer un point d'accès, piloter Bluetooth sans hôte natif).


## Berkrypt

`berkrypt/` fournit le hachage bcrypt compatible avec les empreintes Python `bcrypt` (`$2a$`, `$2b$`, `$2y$`) via une extension native Bridge. Installation : `cd libraries-repo/berkrypt && npm install`. Les commandes nécessitent la permission `security.password`.


## ftpLab — client FTP / FTPS (bibliothèque native)

Client FTP et FTPS (TLS explicite par défaut, certificat vérifié, fichiers locaux confinés), 19 commandes `ftp-*` (permissions `ftp.connect|read|write`). Module natif du Bridge, sans dépendance. Voir `ftplab/README.md` et `ftplab/COMMANDES.md`.


## mdLab — fichiers Markdown (moteur JavaScript)

Lecture, écriture, génération et mise en forme de fichiers `.md` (CommonMark + GFM), rendu HTML assaini, outils d'analyse. Moteur dans `../mdlab/` (sans dépendance), référence `docs/mdlab.md`, application `../examples/application/markdown/`. **Pas encore exposé par une bibliothèque `.bkl` ni une commande native** (voir `docs/mdlab.md`, « Limites »).


## comptaLib — comptabilité en partie double (bibliothèque native)

Module natif du Bridge (comme KPartage), sans dépendance ni accès disque : 37 commandes `compta-*` (permissions `compta.read|write|manage`). Plan comptable (extrait SYSCOHADA simplifié), écritures validées et extournables à numérotation continue, grand livre, balance, résultat, bilan simplifié, clôture d'exercice, lettrage, TVA, amortissements, écritures de facture, de règlement et de paie. Montants en entiers (aucun flottant). Voir `comptalib/README.md` et `comptalib/COMMANDES.md`.
