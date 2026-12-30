# BERKIOS GRAPHIC v0.7.298 — Projet en dossier sur le disque (gros projets)

## Ce qui change
Le Studio savait déjà créer des **modules** et **CetteApplication** et exporter/ouvrir un dossier en `.zip`. Cette version fait du **dossier** un vrai mode de travail :

- **Ouvrir un dossier** (ruban Accueil → Projet) : choisit le dossier du projet sur le disque (`manifest.json`, `interfaces/`, `modules/`, `CetteApplication.bk`, `data/`, `libraries/`). Si l'on choisit le dossier parent, le Studio descend dans l'unique sous-dossier projet.
- **Enregistrer dans un dossier** : une interface = un fichier, un module = un fichier `.bk`. Le dossier reste lié : **Enregistrer / Ctrl+S n'écrit que les fichiers modifiés** (renommer une interface remplace son fichier).
- **Sécurité des fichiers de l'utilisateur** : le Studio ne supprime que les fichiers qu'il gère (`manifest.json`, `project.json`, `CetteApplication.bk`, `interfaces/`, `modules/`, `data/`, `libraries/`, `excel/`). README, `docs/`, `.git`, `.gitignore`… ne sont jamais touchés. Un dossier non vide qui n'est pas un projet reçoit un sous-dossier au nom du projet.
- **Plus de limite de stockage du navigateur** pour un projet lié à un dossier : l'enregistrement va sur le disque, pas dans `localStorage` (≈ 5 Mo).
- **`.zip` compressé** (deflate) à l'export ; limites de lecture relevées (20 000 fichiers, 256 Mo). Les fichiers inutiles (images, binaires, `.git`, `node_modules`) ne sont ni lus ni décompressés.
- **Ouverture d'un `.zip` enveloppé dans un dossier racine** (cas d'un zip fait à la main via l'Explorateur) : le dossier racine est retiré automatiquement.
- Navigateurs sans File System Access API (Firefox, Safari) : ouverture d'un dossier en **lecture** via sélection de dossier ; l'enregistrement passe par « Dossier .zip ».

## Fichiers
- Nouveau : `studio/src/model/project-workspace.ts` (fonctions pures : normalisation, diff, chemins gérés), `studio/src/project-disk.ts` (accès disque), `studio/tests/project-workspace.test.ts`.
- Modifiés : `studio/src/model/zip.ts` (`createZipCompressed`, filtre `accept`, limites), `studio/src/main.ts` (boutons, état du dossier lié, Ctrl+S).
- Format du dossier inchangé (2.1) : le compilateur et le Bridge lisent les mêmes fichiers.

## Vérifications
- +15 tests (Studio : 1310, 1300 réussis, mêmes 10 échecs préexistants qu'avant cette version, vérifié sur l'archive d'origine).
- Gros projet simulé (300 interfaces, 40 modules, CetteApplication) : aller-retour disque sans perte ; modifier un module n'écrit que ce module + `project.json`.
- Les 77 exemples `*.berkios.json` de `examples/` font l'aller-retour projet → dossier → `.zip` compressé → projet sans perte.
- `tsc` : aucune nouvelle erreur.

## Limites connues
- **Non essayé dans un vrai navigateur** : l'accès disque a été testé sur un disque simulé qui respecte le contrat de la File System Access API, pas sur Chrome/Edge.
- L'enregistrement incrémental réécrit les fichiers modifiés **en entier** ; le Studio garde encore tout le projet assemblé en mémoire (pas de chargement à la demande par interface).
- Le dossier lié est oublié à la fermeture de l'onglet : il faut le rouvrir (Ouvrir un dossier) pour reprendre l'enregistrement incrémental.
- Si un fichier du dossier est modifié à la main pendant que le Studio est ouvert, le Studio ne le détecte pas et l'écrasera à l'enregistrement suivant s'il a lui-même changé ce fichier.
- Le bouton « Enregistrer » du ruban pour un projet non lié continue d'écrire dans « Mes projets » (`localStorage`).
