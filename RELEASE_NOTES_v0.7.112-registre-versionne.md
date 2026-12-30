# BERKIOS GRAPHIC v0.7.112 — Registre versionné

- Le Bridge passe à la version 0.7.42.
- Le registre conserve plusieurs versions immuables d'un même paquet.
- Le catalogue public expose la version sémantique la plus récente.
- Le téléchargement peut cibler une version exacte ou la dernière version.
- Les tests couvrent la publication de deux versions, le refus d'écrasement, le choix de la dernière version et le téléchargement épinglé.
- La publication reste protégée par un jeton éditeur séparé du jeton Bridge.

Limites : pas encore de signature Ed25519 de paquet, de comptes éditeurs multiples, ni de déploiement sur dev.berkios.online. Le Studio n'est pas encore connecté à un registre distant public.
