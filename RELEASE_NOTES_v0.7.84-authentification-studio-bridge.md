# BERKIOS GRAPHIC v0.7.84 — Authentification Studio ↔ Bridge

## Changements
- Le Studio transmet désormais le jeton de compte BERKIOS (`accountToken`) dans toutes les requêtes POST du Bridge.
- Les opérations POST du Bridge depuis le Studio sont bloquées localement si aucune session de compte n'est ouverte ; le panneau Profil est proposé pour se connecter ou créer un compte.
- Une session invalide renvoyée par le backend provoque la réouverture du Profil au lieu de laisser l'utilisateur poursuivre silencieusement.
- Version du backend mise à jour en 0.7.84 et version du Bridge en 0.7.35.

## Configuration production
Dans l'environnement du Bridge, configurer `BERKIOS_ACCOUNT_ENFORCEMENT=1` et `BERKIOS_ACCOUNT_API_URL=https://<domaine-api>` pour que les droits soient vérifiés côté serveur. Ne jamais placer `BERKIOS_SUPER_ADMIN_TOKEN` dans le Studio ou le Bridge client.

## Limites restantes
- Le contrôle hors ligne avec licence signée n'est pas encore implémenté ; le mode hors ligne ne doit pas être présenté comme une validation cryptographique.
- L'authentification des outils BERKIOS Code et BERKIOS Core indépendants du Studio doit être raccordée aux mêmes règles dans leurs propres points d'entrée.
- Une vérification de compte est requise pour les opérations POST du Studio ; les lectures locales et l'édition hors ligne restent accessibles, mais les opérations Bridge sont bloquées sans session.
