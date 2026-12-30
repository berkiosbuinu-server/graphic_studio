# BERKIOS GRAPHIC v0.7.86 — Cycle des abonnements

## Changements

- Les activations/renouvellements conservent la liaison à la machine déjà enregistrée.
- Ajout de `POST /api/admin/subscriptions/transfer-machine` : réservé à `super_admin`, réinitialise la liaison après vérification du compte et consigne l'action dans le journal d'audit.
- Ajout de `POST /api/admin/subscriptions/revoke` : réservé à `super_admin`, bascule le compte sur Free et journalise la révocation.
- Le passage automatique à Free après la période de grâce de 48 heures reste appliqué lors de la lecture du statut d'abonnement.
- La licence hors ligne signée est limitée à 24 heures; une révocation serveur ne peut pas invalider instantanément un bail déjà signé pendant une période sans réseau.
- Versions : Studio/Backend 0.7.86, Bridge 0.7.37.

## Opérations administrateur

Les deux routes administratives demandent l'en-tête `X-Berkios-Admin-Token` et un JSON contenant `email` ou `phone`. Elles ne doivent jamais être appelées depuis une interface publique avec le secret administrateur embarqué dans le client.

```http
POST /api/admin/subscriptions/transfer-machine
X-Berkios-Admin-Token: <secret administrateur>
Content-Type: application/json

{"email":"client@example.com","reason":"Remplacement du PC"}
```

```http
POST /api/admin/subscriptions/revoke
X-Berkios-Admin-Token: <secret administrateur>
Content-Type: application/json

{"email":"client@example.com","reason":"Fin de contrat"}
```

## Validation avant production

Les tests de signature et les tests du Studio/Bridge doivent être exécutés dans l'environnement cible. Il reste nécessaire de tester le cycle réel sur VPS et plusieurs machines, de sauvegarder la clé privée, de configurer HTTPS et de protéger les routes administratives au niveau réseau. La liaison actuelle repose sur un identifiant dérivé du nom d'hôte, du système et de l'architecture; ce n'est pas une empreinte matérielle inviolable.
