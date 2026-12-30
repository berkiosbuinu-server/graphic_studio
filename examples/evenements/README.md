# 10 applications de démonstration — événements multilingues

Tous les projets sont importables via **Fichier → Importer**. Ils ciblent les plateformes prises en charge par BERKIOS GRAPHIC. Les messages d’événement ont des traductions `fr`, `en`, `es`, `sw` et `ar`. La langue principale du projet est configurable dans les propriétés du projet.

- **`01-compteur.berkios.json` — Compteur de clics** : Compteur interactif avec incrémentation, décrémentation et remise à zéro.
- **`02-calculatrice.berkios.json` — Calculatrice** : Addition, soustraction, multiplication et division avec messages localisés.
- **`03-alerte-stock.berkios.json` — Alerte de stock** : Alerte conditionnelle selon la quantité disponible.
- **`04-suivi-depenses.berkios.json` — Suivi des dépenses** : Formulaire de dépense avec validation conditionnelle et réinitialisation.
- **`05-gestion-taches.berkios.json` — Gestionnaire de tâches** : Saisie et changement d’état d’une tâche via les événements.
- **`06-rendez-vous.berkios.json` — Prise de rendez-vous** : Formulaire de rendez-vous avec contrôle du nom et confirmation localisée.
- **`07-avis-client.berkios.json` — Avis client** : Collecte d’une note et d’un commentaire avec validation par condition.
- **`08-calcul-remise.berkios.json` — Calcul du prix remisé** : Exemple de calcul événementiel pour prix et remise commerciale.
- **`09-demande-acces.berkios.json` — Demande d’accès** : Formulaire de demande avec actions conditionnelles et affichage/masquage de l’aide.
- **`10-suivi-commandes.berkios.json` — Suivi de commande** : Consultation et mise à jour du statut d’une commande.

## Format des messages multilingues

```json
{ "type": "message", "messages": { "fr": "Stock bas !", "en": "Low stock!", "es": "¡Pocas existencias!", "sw": "Bidhaa zimekaribia kuisha!", "ar": "المخزون منخفض!" }, "when": { "widgetId": "quantite", "operator": "lte", "value": "5" } }
```

Les projets existants utilisant `message: "..."` restent compatibles. Le compteur et la calculatrice illustrent les actions `increment-value`, `decrement-value` et `calculate`.
