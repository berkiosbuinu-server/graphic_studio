# BERKIOS SETUP roadmap

## 2.3.0 — Package Repository
- Registry self-hostable `.bksp`.
- Bearer token for publication/deletion.
- Immutable app/version releases.
- BKSP container, TAR/Zstandard and per-file integrity verification.
- Python CLI publish/list/info/download/delete.

## 2.4 — Update Client
- In-app update check against repository metadata.
- Version comparison and update channels (stable/beta).
- Download to staging, verify hash/signature, then transactional install.
- User consent, release notes and rollback.

## 2.5 — Publisher Trust & Operations
- Publisher signing identity and signature verification.
- Roles, scoped tokens, audit log and quotas.
- Repository backup/restore and retention policy.
- Optional private catalogue and organization tenancy.


## v2.4.0 — livré
- Dépôt multi-canaux stable/beta et agent de mise à jour Windows.
- Staging, contrôle SHA-256, Authenticode et délégation au Setup.exe interactif.


## v2.5.0 — livré
- Planificateur de vérification périodique Windows.
- Prompt de mise à jour et lancement interactif de Setup.exe.
- État local de version et contrôle du manifeste de fichiers installés.


## v3.0.0 — livré
- BERKIOS Store web : catalogue, recherche, catégories, plateformes et téléchargement.
- Soumission développeur et workflow de modération.
- Séparation des clés éditeur et administrateur.
- Guide de publication et politique éditoriale initiale.

## v3.1 — proposé
- Comptes développeurs individuels, tableaux de bord et clés par éditeur.
- Page détaillée d'application avec captures d'écran et historique de versions.
- Signalement d'applications et procédure de retrait.
- Journal d'audit des actions de modération.
