# BERKIOS GRAPHIC v0.7.281 — amorce BERKIOS Excel Sync

Ajout du noyau de synchronisation du complément Excel : snapshots Office.js, diff cellule A1, détection des conflits concurrents, file offline et client HTTP injectable. Contrat serveur et limites documentés dans `office-addin/BERKIOS_EXCEL_SYNC.md`.

Cette version constitue la première brique cliente. La synchronisation multi-utilisateur réelle nécessite encore l'API serveur, les migrations PostgreSQL, l'interface du panneau et le déploiement du ruban Office.
