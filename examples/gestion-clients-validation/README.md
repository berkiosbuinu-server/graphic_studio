# Exemple de validation — Gestion des clients (v0.7.22)

Cette application de test cible Flutter/Windows et utilise SQLite. Le projet source BERKIOS est `project.json`; `lib/main.dart` et `pubspec.yaml` sont générés par `bridge/generator.mjs`.

## Scénario manuel de bout en bout

1. Installer Flutter stable et les outils de compilation Windows (Visual Studio avec la charge de travail C++).
2. Dans ce dossier, exécuter `flutter pub get`, puis `flutter run -d windows`.
3. Soumettre un nom vide, un e-mail invalide, un âge inférieur à 18 puis un âge supérieur à 120 : l'enregistrement doit être bloqué et un message de validation affiché.
4. Créer un client valide et vérifier son apparition dans le tableau lié.
5. Modifier le client dans le tableau, enregistrer et vérifier la valeur modifiée.
6. Supprimer le client et confirmer sa disparition du tableau.
7. Créer un autre client, fermer complètement l'application, la relancer et confirmer que le client est toujours présent.

## Statut de validation

Les tests Node du générateur vérifient la génération du formulaire, la validation avant CRUD, les actions de création/modification/suppression, le rafraîchissement des tableaux et la configuration SQLite. La compilation Flutter et l'essai interactif avec redémarrage doivent être exécutés sur une machine disposant de Flutter et du SDK Windows ; ils ne sont pas déclarés comme réussis par les tests Node.
