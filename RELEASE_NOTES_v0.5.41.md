# Notes de version — BERKIOS GRAPHIC v0.5.41

## Synchronisation automatique des tableaux

- Chargement automatique des tableaux connectés à un modèle SQLite au démarrage de l’application.
- Actualisation de toutes les vues liées au modèle après `data-create`, `data-update` et `data-delete`.
- Propagation du rafraîchissement entre plusieurs interfaces, pas uniquement dans l’interface active.
- Même actualisation après modification ou suppression d’une ligne depuis un tableau.
- Test de génération ajouté pour les tableaux liés à un modèle commun sur plusieurs interfaces.

## Vérifications et limites

Vérifications exécutées : 18/18 tests du Bridge, 90/90 tests du Studio, contrôle de cohérence des versions et `node --check bridge/generator.mjs` réussis. La compilation native Flutter doit être faite sur une machine équipée du SDK Flutter et des outils Windows/Android ; elle n’est pas déclarée comme vérifiée ici.
