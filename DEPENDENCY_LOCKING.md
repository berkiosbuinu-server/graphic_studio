# Verrouillage des dépendances dans les projets Flutter générés

BERKIOS GRAPHIC distingue deux fichiers :

- `berkios.lock` décrit les extensions BERKIOS détectées et les contraintes de dépendances déclarées par leurs manifestes.
- `pubspec.lock`, géré par Dart/Flutter, enregistre les versions exactes des packages effectivement résolus. C'est ce fichier qui doit être conservé avec le projet pour reproduire un build.

## Comportement

1. Au premier build, si `pubspec.lock` n'existe pas, le script exécute `flutter pub get` et crée le verrou officiel.
2. Les builds suivants utilisent `flutter pub get --enforce-lockfile`. Si `pubspec.yaml` ne correspond plus aux versions verrouillées, le build échoue au lieu de mettre à jour les packages silencieusement.
3. Pour mettre à jour volontairement les dépendances, lancer `update-dependencies.bat` (Windows) ou `./update-dependencies.sh` (macOS/Linux). Cette opération demande confirmation puis exécute `flutter pub upgrade`.
4. Après une mise à jour, vérifier les changements de `pubspec.lock`, exécuter les tests et compiler les cibles concernées avant de distribuer l'application.

## Règles de livraison

- Conserver `pubspec.lock` dans le contrôle de version pour les applications générées.
- Ne pas supprimer `pubspec.lock` lors d'une compilation ordinaire.
- Ne jamais utiliser `flutter pub upgrade` dans les scripts de build standards.
- `berkios.lock` ne remplace pas `pubspec.lock` : il décrit l'origine BERKIOS des dépendances, tandis que le verrou Dart fixe leur résolution réelle.
- Les empreintes SHA-256 des manifestes d'extensions aident à identifier la définition de l'extension au moment de la génération. Elles ne garantissent pas à elles seules que du code natif téléchargé soit sûr ; les extensions doivent provenir d'une source de confiance et être contrôlées avant installation.
