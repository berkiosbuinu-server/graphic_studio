# BERKIOS GRAPHIC v0.7.85 — Licences signées et liaison machine

- Ajout d'un endpoint d'émission de licences hors ligne signées Ed25519, authentifié.
- Liaison d'un abonnement à la première machine qui demande un bail; refus d'une seconde machine.
- Durée maximale de chaque bail : 24 heures; une offre payante expirée ne peut pas obtenir de nouveau bail.
- Génération de clés et documentation de déploiement VPS.
- Tests automatisés de signature valide, signature altérée, expiration et machine différente.

**Attention :** l'émission du bail et le vérificateur sont fournis; le mode hors ligne complet n'est pas encore branché au contrôle d'accès du Bridge. Voir `backend/OFFLINE_LICENSES.md`.
