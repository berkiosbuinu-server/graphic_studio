# BERKIOS GRAPHIC v0.5.47

## Correctifs et évolution du registre
- Correction du clic sur l’onglet **Code** : `code` est désormais un onglet reconnu par le modèle de disposition du ruban.
- Le registre de 250 composants possède maintenant des identifiants stables (`id`) et un statut de maturité (`ready`, `preview`, `planned`).
- La palette affiche le statut et permet de filtrer les composants disponibles. Le compteur de la palette est calculé à partir du registre.
- Correction de bases incohérentes pour checkbox, switch, radio, menu déroulant, groupes de cases à cocher, signature et graphiques.
- Les widgets conservent `componentId`, options numériques et un script BERKIOS associé lors de l’import/export du projet. `catalogType` reste pris en charge pour compatibilité.
- Le générateur Flutter reçoit désormais `componentId`, `catalogType` et le script associé dans sa configuration.

## Limites connues
- Les composants marqués `preview` ou `planned` ne possèdent pas encore tous un rendu métier natif. Le statut évite de les présenter comme entièrement opérationnels.
- L’éditeur Code enregistre les scripts dans le projet, mais la compilation sémantique du script via `/api/compile` et son raccordement complet aux événements restent à réaliser.
- Le rendu spécialisé des graphiques, tableaux de données et contrôles avancés reste une étape suivante.
