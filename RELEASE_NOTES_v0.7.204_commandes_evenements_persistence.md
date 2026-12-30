# BERKIOS GRAPHIC v0.7.204 — commandes natives dans les événements Studio

- Ajout de l'action d'événement `berkios-command` avec identifiant de commande, arguments, modèle de données et champ de résultat facultatif.
- Les commandes `donnees-ajouter`, `donnees-modifier` et `donnees-supprimer` sont raccordées aux fonctions de persistance du Studio : SQLite Desktop, feuilles Excel importées ou stockage local selon le modèle.
- Les commandes `donnees-rechercher`, `donnees-filtrer`, `donnees-trier`, `donnees-compter` et `donnees-est-vide` lisent les enregistrements réels du modèle.
- Les commandes `interface-ouvrir`, `interface-naviguer` et `notification-afficher` sont raccordées aux services hôtes du Studio.
- Les autres commandes utilisent le moteur navigateur partagé. Les arguments peuvent référencer un composant avec `{{NomDuComposant}}` ou la date avec `{{__date_aujourdhui}}`.
- Ajout de tests d'intégration de l'adaptateur.

Les opérations CRUD héritent des validations, clés primaires, relations et règles de persistance déjà appliquées par le Studio. Les commandes restantes qui exigent un service natif (système de fichiers, impression, SQL externe, matériel) nécessitent toujours leur adaptateur de plateforme.
