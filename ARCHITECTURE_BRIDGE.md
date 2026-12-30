# Architecture cible — BERKIOS GRAPHIC + Berkios Bridge

## Flux visé

1. L'utilisateur installe l'add-in BERKIOS GRAPHIC depuis Microsoft AppSource et/ou l'application Studio desktop.
2. Le premier lancement explique l'installation optionnelle de Berkios Bridge, avec lien officiel à fournir lors de la publication.
3. Le Studio crée un projet Excel ou autonome. Les projets Excel peuvent aussi utiliser les actions API REST ; le mode indique la présence de l'intégration Office.js, pas l'interdiction d'autres connecteurs.
4. Le projet est exporté en paquet `.berkios` contenant une enveloppe JSON, la configuration du mode et des plateformes, le projet et un checksum SHA-256.
5. Après consentement, le complément envoie le paquet au Bridge local authentifié sur `127.0.0.1`.
6. Le Bridge vérifie le paquet, enregistre une copie et, dans une version future, transmet le projet à un pipeline de génération Flutter par plateforme.
7. Le pipeline futur doit produire les artefacts demandés dans un dossier choisi par l'utilisateur, sans écraser de fichiers existants sans confirmation.

## État de la v0.5.18

- Accueil réouvrable depuis le Studio et choix de nouveau projet Excel / autonome.
- Le choix depuis l'accueil crée un nouveau projet au lieu de convertir silencieusement le projet courant.
- Catalogue indexé Material et Cupertino synchronisé depuis le dépôt central `berkios_icons` ; recherche par nom/famille et codepoints Unicode vérifiés.
- Plateformes de cible : Excel, Windows, macOS, Linux, Android et iOS.
- Paquet `.berkios` avec checksum SHA-256 et import avec vérification.
- Bridge v0.2 : vérification du paquet, analyse du schéma/cibles/composants et génération de projet Flutter source.
- Exemple `gestion-stock.berkios` et code Flutter correspondant : recherche, stocks bas, indicateurs, ajout de produits et ajustement des quantités.
- Build Windows possible sur demande si Flutter est installé et si `BERKIOS_ENABLE_FLUTTER_BUILD=1` est explicitement configuré ; désactivé par défaut.

## Pas encore livré

- Les polices officielles des icônes Flet intégrées au Studio/runtime ; le catalogue PDF fournit les noms et codes, pas les fichiers de police.
- L'installateur signé de Berkios Bridge.
- L'add-in publié dans AppSource et son endpoint hébergé.
- Le runtime Flutter générique ne couvre pas encore toutes les actions et tous les composants ; les autres cibles natives et les actions métier complètes restent à implémenter.
- Les certificats de signature, la notarisation macOS, Xcode pour IPA et la configuration de build Linux.

Le checksum du paquet détecte les corruptions accidentelles mais ne remplace ni une signature numérique ni une politique de confiance.


## Portée exacte de la v0.5.18

Le Bridge génère maintenant des fichiers source Flutter à partir d'un paquet `.berkios` vérifié. Le générateur `inventory` reconnaît le modèle métier de l'exemple de stock ; les autres projets reçoivent un rendu visuel générique. Le code source Flutter est produit sans dépendance npm externe.

La compilation Windows est optionnelle, explicitement activée par l'administrateur local, et n'exécute qu'une commande fixe sans shell. Elle n'a pas été exécutée dans l'environnement de préparation car Flutter et les outils C++ Windows n'y étaient pas installés. Il n'est donc pas encore correct de présenter l'archive v0.5.18 comme contenant un EXE compilé.

La démonstration de stock conserve les modifications en mémoire. L'intégration SQLite, la migration générale des événements vers Dart, les builds Android/macOS/Linux et les installateurs signés restent des étapes ultérieures.
