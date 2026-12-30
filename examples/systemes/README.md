# Applications système — BERKIOS GRAPHIC

Dix exemples d'applications orientées outils système, construits avec les composants visuels et les scripts BERKIOS CODE.

1. `01-explorateur-fichiers.berkios.json` — exploration de l'espace de travail autorisé.
2. `02-bloc-notes-systeme.berkios.json` — lecture/écriture de notes.
3. `03-moniteur-reseau.berkios.json` — requête HTTP/HTTPS.
4. `04-journal-systeme.berkios.json` — journalisation et export.
5. `05-sauvegarde-fichiers.berkios.json` — assistant de copie de fichier texte.
6. `06-gestion-taches-systeme.berkios.json` — suivi des tâches de maintenance.
7. `07-parametres-application.berkios.json` — préférences persistantes.
8. `08-presse-papiers.berkios.json` — utilitaire presse-papiers.
9. `09-verificateur-configuration.berkios.json` — validation de configuration.
10. `10-centre-maintenance.berkios.json` — checklist et rapport de maintenance.

## Sécurité et compatibilité

Les opérations disque passent par le répertoire de travail autorisé de l'application ; elles ne permettent pas d'exécuter arbitrairement des commandes shell. Les fonctions natives dépendent de l'hôte (application de bureau ou navigateur). Importer chaque fichier depuis l'accueil du Studio pour l'ouvrir comme exemple.

## Commandes utilisées

Les exemples réutilisent les commandes natives déjà disponibles : `disque-lire`, `disque-ecrire`, `disque-lister`, `disque-dossier-creer`, `requete`, `journal`, `copier`, `stocker`, `lire`, `telecharger`, `obligatoire`, `verifier`, `liste-ajouter`, `message` et `demander`.
