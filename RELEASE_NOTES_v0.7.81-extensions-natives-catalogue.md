# BERKIOS GRAPHIC v0.7.81 — Catalogue d'extensions natives

- Ajout des routes Bridge authentifiées pour consulter le catalogue, lister, installer et retirer les extensions natives.
- Catalogue configurable par `BERKIOS_NATIVE_EXTENSION_CATALOG_URL`; aucun catalogue tiers n'est présumé fiable par défaut.
- Vérification SHA-256 du manifeste et de chaque fichier, limites de taille, refus des chemins dangereux et des redirections HTTP, validation du manifeste et de l'adaptateur.
- Vérification de compatibilité minimale/maximale avec la version du Studio.
- Installation atomique dans un répertoire dédié; découverte par le registre et chargement des adaptateurs par le générateur.
- Refus de remplacer une extension intégrée portant le même identifiant.
- Tests ajoutés pour installation, intégrité, compatibilité, suppression et découverte du registre.

Limite de sécurité : les empreintes garantissent l'intégrité par rapport au catalogue configuré, mais pas l'identité de l'éditeur. Les extensions natives exécutent du code compilé dans l'application et doivent provenir d'une source de confiance.
