# BERKIOS GRAPHIC v0.5.25

## Correctifs et évolutions
- Le Bridge exécute `flutter create --platforms=windows --project-name <nom> .` pour créer le squelette Windows complet (runner natif, CMakeLists, runner C++), dès que Windows est une cible du projet.
- La génération remplace ensuite `lib/main.dart` et `pubspec.yaml` sans supprimer le dossier `windows/` créé par Flutter.
- Le journal d’échec de `flutter create` est renvoyé au Studio.
- La palette Propriétés contient désormais les onglets **Composant**, **Interface** et **Projet**. Les dimensions, canevas, propriétés de fenêtre, boutons de titre, transparence, position, taille, plein écran, adaptation au contenu et transition sont regroupés dans **Interface**.
- Suppression de la note technique sur l’index Material/Cupertino dans l’interface de propriétés.
- Ajout des onglets du ruban **Sources de données** (Connexion Excel) et **Déploiements** (génération/compilation/export).
- Les réglages responsive et tactiles sont exposés dans les propriétés d’interface ; la prise en charge native varie encore selon la cible/runtime.

## Validation
Le build Flutter réel dépend du Flutter configuré sur le poste Windows. Les tests automatisés et le contrôle TypeScript doivent être exécutés avant publication.
