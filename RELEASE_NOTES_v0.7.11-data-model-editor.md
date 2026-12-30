# BERKIOS GRAPHIC v0.7.11 — Éditeur des modèles de données

## Numérotation
Conformément à la règle de versionnement du projet, la précédente version annoncée 0.8.0 est renommée 0.7.10. Cette livraison est donc 0.7.11.

## Nouveautés
- Ajout d’une section **Modèles de données** dans l’inspecteur de propriétés du projet.
- Création et suppression de modèles métier.
- Modification du nom et choix de persistance en mémoire ou SQLite local.
- Ajout de champs typés : texte, nombre, booléen et date.
- Option pour marquer un champ comme obligatoire.
- Suppression de champs avec confirmation.
- Génération d’une ligne d’exemple pour préparer le modèle.
- Validation des identifiants de champs et prévention des noms de modèles en doublon.
- Sauvegarde via le mécanisme de projet existant.

## Limites connues
- L’interface de définition des modèles est disponible dans l’inspecteur Projet ; les liaisons de formulaires et de tableaux aux opérations CRUD nécessitent encore une étape dédiée.
- Le build complet TypeScript/Vite et les tests manuels sous Windows doivent être exécutés dans un environnement disposant des dépendances du projet.
