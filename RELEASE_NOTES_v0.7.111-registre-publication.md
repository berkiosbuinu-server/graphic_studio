# BERKIOS GRAPHIC v0.7.111 — Registre de publication

- Ajout de `POST /api/packages/publish` avec secret éditeur distinct.
- Ajout de `POST /api/packages/download` et vérification des empreintes SHA-256 au téléchargement.
- Les paquets publiés apparaissent dans le registre partagé avec les racines locales configurées.
- Contrôle des manifestes, chemins de fichiers, doublons, taille et version déjà publiée.
- Tests du Bridge étendus pour l'autorisation, la publication, le catalogue, le téléchargement et le refus d'écrasement.

Limite : registre local uniquement ; pas de déploiement distant, de comptes multi-éditeurs ou de signature asymétrique dans cette version.
