# Registre BERKIOS — v0.7.112

## Versions immuables

Les paquets publiés sont stockés dans `BERKIOS_PUBLISHED_PACKAGES_DIR/<id>/<version>/`.
Une version existante ne peut pas être écrasée ; une nouvelle publication doit incrémenter la version sémantique.

- `/api/packages/publish` : publie une version nouvelle, authentification par `BERKIOS_PACKAGE_PUBLISH_TOKEN`.
- `/api/packages/registry` : expose la version publiée la plus récente par identifiant, en conservant la découverte des bibliothèques locales.
- `/api/packages/download` : accepte `{ "id": "demo.extension" }` pour la dernière version, ou `{ "id": "demo.extension", "version": "1.0.0" }` pour une version exacte.
- `/api/packages/resolve` : résout les dépendances à partir des versions visibles dans le catalogue ; il sélectionne actuellement la dernière version publiée de chaque identifiant.

Les téléchargements vérifient les empreintes SHA-256 inscrites dans le reçu. Cela garantit la détection d'altérations accidentelles ou malveillantes des fichiers après publication, mais ne constitue pas une signature cryptographique de l'éditeur.

## Déploiement

Cette version ajoute la gestion des versions au service Bridge. Elle ne déploie pas le service sur `dev.berkios.online` et ne remplace pas la nécessité de configurer TLS, une politique d'éditeur, la rotation du secret de publication et des sauvegardes du dossier du registre.
