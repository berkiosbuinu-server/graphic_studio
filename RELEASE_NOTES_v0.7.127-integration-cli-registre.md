# BERKIOS GRAPHIC v0.7.127 — Intégration du registre système à la CLI

## Changements

- Mise à disposition du catalogue des commandes système dans le paquet BERKIOS CODE : `compiler/src/system-command-registry.json`.
- Nouvelle commande `berkios systeme commandes [--lang fr|en|es|sw]` (alias anglais `system commands`).
- Nouvelle commande `berkios systeme info <identifiant>` pour afficher le contrat d'une commande.
- Le catalogue expose les identifiants, libellés, paramètres, types de retour, plateformes, permissions et statut d'implémentation.
- Version du paquet compilateur incrémentée à `0.8.3`.

## Limites explicites

Cette étape connecte le catalogue à la CLI pour consultation et inspection. Elle ne rend pas encore les appels système directement exécutables dans le langage BERKIOS CODE et ne contourne pas les contrôles d'autorisation du Bridge. Le registre embarqué doit être synchronisé avec le registre du Bridge lors des publications.

## Vérification

Tests ciblés : intégrité du catalogue, libellés en quatre langues, affichage CLI, lecture de contrat et gestion d'identifiant inconnu.
