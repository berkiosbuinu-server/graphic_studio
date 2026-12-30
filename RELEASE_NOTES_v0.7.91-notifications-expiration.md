# BERKIOS GRAPHIC v0.7.91 — Rappels d’expiration configurables

## Nouveautés
- Ajout d’un registre durable des notifications d’expiration, avec statut, tentatives, horodatage et erreur.
- Envoi des rappels par webhook HTTP configuré côté serveur (`BERKIOS_NOTIFICATION_API_URL`), avec jeton Bearer facultatif (`BERKIOS_NOTIFICATION_API_TOKEN`).
- Exigence HTTPS en production, délai maximal de 8 secondes, contrôle `super_admin`, journal d’audit et limitation des doublons : un rappel déjà envoyé pour un abonnement et une période ne repart pas.
- Tableau d’administration : bouton d’envoi explicite, état du fournisseur et historique des envois. Les échecs sont consignés et peuvent être retentés.
- Aucun fournisseur n’est activé par défaut : sans URL configurée, l’API répond 503 et aucun message n’est envoyé.

## Contrat du webhook
Le backend envoie un `POST` JSON avec `to`, `subject`, `text`, `template`, `userId`, `subscriptionId`, `expiresAt` et `daysRemaining`. Le fournisseur configuré doit accepter ce contrat et répondre avec un statut HTTP 2xx. Les clés et URL restent exclusivement sur le serveur.

## Limites
- Ce n’est pas un fournisseur d’e-mail intégré : l’administrateur doit configurer un service ou un petit adaptateur HTTP compatible.
- Les rappels ne sont pas envoyés automatiquement par une tâche planifiée; l’envoi est déclenché explicitement dans le tableau d’administration.
- Les SMS/WhatsApp ne sont pas implémentés dans cette version.

## Tests
Les tests existants couvrent les comptes, paiements, reçus, remboursements, historique, échéances et CSV. Ajouter des tests d’intégration pour un webhook réel de test avant d’activer l’envoi en production.
