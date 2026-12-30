# BERKIOS GRAPHIC v0.7.31 — Persistance de bout en bout

- Ajout d’un test d’intégration SQLite utilisant un fichier temporaire réel : fermeture, réouverture, lecture, modification et suppression d’un enregistrement.
- Le test vérifie que les données JSON d’une pièce jointe (Data URL) et d’une signature (PNG Data URL) restent intactes après réouverture de la base.
- Ajout d’un contrôle de régression du chemin formulaire → valeurs liées → création/modification d’un enregistrement.
- Cette vérification utilise SQLite local réel via `node:sqlite`, mais ne lance pas Electron ni une interface navigateur. Elle ne certifie donc pas à elle seule le comportement de l’application packagée sur Windows ou Android.
- La version Web utilise le stockage navigateur et n’est pas une base SQLite.
