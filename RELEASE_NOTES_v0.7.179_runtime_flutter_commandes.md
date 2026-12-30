# BERKIOS GRAPHIC v0.7.179 — Runtime Flutter de données

Cette version ajoute `runtime_flutter/lib/data_command_runtime.dart`, un répartiteur Dart pour les commandes de tableaux et le stockage JSON persistant. Le stockage doit être placé par l'application hôte dans le répertoire privé des données utilisateur.

Les commandes SQL et médias passent par des interfaces d'adaptateurs explicites. Elles ne sont pas simulées : si aucun adaptateur n'est injecté, le runtime renvoie une erreur `UnsupportedError`. Les permissions et le choix du pilote doivent être vérifiés par l'hôte.

## Vérifications

- Tests Node de contrat sur la présence des commandes, de la persistance JSON et des adaptateurs.
- Les tests Node du Bridge restent disponibles via `cd bridge && npm test`.
- Aucun résultat de compilation Flutter Windows/Android n'est revendiqué : le SDK Dart/Flutter n'était pas disponible pendant la préparation de cette archive.

## Étapes suivantes

1. Relier le répartiteur au runtime des événements des applications générées.
2. Ajouter et tester les pilotes SQLite sur Windows et Android.
3. Fournir les adaptateurs natifs caméra, sélection de fichiers et audio.
4. Compiler et tester une application réelle sur Windows et Android.
