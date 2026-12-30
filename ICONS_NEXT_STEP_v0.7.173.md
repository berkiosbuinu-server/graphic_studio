# Bibliothèques d’icônes — état de l’intégration

## Parcours pris en charge

1. Le Studio installe une bibliothèque et conserve ses fichiers localement.
2. L’export `.berkios` embarque les bibliothèques référencées par les composants.
3. Le Bridge transmet les ressources du paquet au générateur Flutter.
4. Le générateur extrait les fichiers sous `assets/icon_libraries/<id>/`, les déclare dans `pubspec.yaml` et génère les cas de rendu SVG/image/police connus.
5. Les ressources sont locales à l’application produite; l’application ne télécharge pas les icônes à l’exécution.

## Contrat d’icône personnalisé

- Référence du composant : `bg:library:<library-id>/<icon-name>`.
- Le fichier `icons.json` peut être une liste d’icônes ou un objet `{ "icons": [...] }`.
- Chaque icône peut fournir `name`, `asset` et/ou `unicodeCodepoint`.
- Les chemins sont relatifs à la racine de la bibliothèque. Les ressources sont copiées dans `assets/icon_libraries/<library-id>/`.
- Pour les polices, le manifeste embarqué doit contenir `format: "font"`, `fontFamily` et `asset`, et les icônes doivent fournir un `unicodeCodepoint` confirmé.

## Sécurité et limites

Les chemins absolus, `..`, les séparateurs `\\` et les chemins aux caractères inattendus sont refusés. Les ressources sont déclarées explicitement dans le `pubspec.yaml`. La prise en charge de l’export Web/Electron et des autres runtimes reste à implémenter; ne pas considérer ce jalon comme une intégration complète à toutes les cibles. Le build Flutter réel doit être vérifié dans un environnement où Flutter et ses dépendances sont installés.
