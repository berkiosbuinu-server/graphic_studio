# Registre de publication BERKIOS — v0.7.111

## Configuration

Définir dans l'environnement du processus Bridge :

- `BERKIOS_PACKAGE_PUBLISH_TOKEN` : secret distinct du jeton Bridge, requis pour publier.
- `BERKIOS_PUBLISHED_PACKAGES_DIR` : dossier de stockage, par défaut `~/.berkios/published-packages`.
- `BERKIOS_PACKAGE_REGISTRY_PATHS` : racines de paquets additionnelles, séparées par le séparateur de chemins de l'OS.

Le jeton de publication doit être long, aléatoire et réservé aux administrateurs de confiance. Ne pas l'intégrer au code client ou au dépôt Git.

## Routes

Toutes les routes utilisent `POST` et le jeton Bridge dans `Authorization: Bearer ...`.

- `/api/packages/registry` — liste les manifestes installés/découverts.
- `/api/packages/resolve` — résout les dépendances (`packages`, `target`).
- `/api/packages/publish` — exige aussi `publishToken`, un manifeste `berkios-package/1` et un tableau `files` de `{path, content}`.
- `/api/packages/download` — reçoit `{id}` et retourne le manifeste, le reçu et les fichiers base64 après vérification SHA-256.

## Sécurité et limites actuelles

- Manifeste validé selon le contrat du compilateur.
- Jeton de publication séparé et comparé en temps constant.
- 100 fichiers maximum, 1,5 Mo de contenu total maximum, corps HTTP limité à 2 Mo.
- Chemins absolus, traversées `..`, chemins dupliqués et extensions non autorisées refusés.
- Un paquet déjà publié n'est pas écrasé : la mise à jour de versions doit utiliser un workflow de version distinct.
- Chaque fichier possède une empreinte SHA-256, vérifiée au téléchargement. SHA-256 protège l'intégrité, mais ne remplace pas une signature Ed25519 ou une politique de confiance pour un registre public.
- Il s'agit pour l'instant d'un registre local au Bridge. Le déploiement public, l'authentification multi-éditeur, la modération et les signatures asymétriques restent à réaliser.
