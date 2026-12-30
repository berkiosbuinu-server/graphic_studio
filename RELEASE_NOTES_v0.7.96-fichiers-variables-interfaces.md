# BERKIOS GRAPHIC v0.7.96 — fichiers, variables isolées et code d'interface

## Corrections ciblées
- Les chaînes BERKIOS entre guillemets décodent `\\n`, `\\r` et `\\t` en caractères de contrôle réels.
- Les variables temporaires `$nom` sont isolées par identifiant de projet dans le Studio : les valeurs de l'aperçu d'un projet ne fuient pas vers un autre projet.
- Ajout de la bibliothèque `fichiers` dans `libraries-repo/libraries/fichiers.bkl` avec ses commandes et sa documentation de référence.
- Ajout des tests de contrat de la bibliothèque fichiers et d'un test de régression sur les échappements de texte.

## Fichiers virtuels et vrais fichiers
La bibliothèque `fichiers` fournit un espace de fichiers virtuel persistant partagé par les commandes BERKIOS, avec création, lecture, écriture, copie, renommage, suppression et export par téléchargement. L'accès direct aux dossiers de l'ordinateur reste une capacité distincte qui doit être accordée par l'hôte desktop ; le navigateur conserve le mode virtuel et ne reçoit jamais un accès arbitraire au système de fichiers.

## Code d'interface et héritage — contrat proposé
Les champs d'interface existants `theme`, `fontFamily`, `windowSettings` et `layout` peuvent rester facultatifs : une propriété absente signifie « hériter du projet ». Le code d'interface devrait être ajouté comme un script d'événements séparé, avec un espace de variables globales du projet et des variables locales à chaque interface. Le runtime doit lancer `quand chargement` à l'ouverture, sans réexécuter les initialisations globales à chaque changement de page.

Pour une barre latérale, la navigation recommandée est : chaque bouton de menu exécute `aller "NomInterface"`; l'interface principale garde la barre latérale et affiche le contenu de l'interface active dans une zone de contenu. Cette version documente le contrat, mais ne prétend pas fournir une nouvelle UI complète d'édition de code d'interface.

## Validation
Exécuter dans `studio/` : `npm test` puis `npm run typecheck`. La construction complète requiert les dépendances du projet installées (`npm install`).
