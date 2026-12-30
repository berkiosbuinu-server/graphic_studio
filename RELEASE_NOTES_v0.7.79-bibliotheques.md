# BERKIOS GRAPHIC v0.7.79 — bibliothèques BERKIOS CODE (extensions)

Base : v0.7.78 (icône par défaut). Spécification : `docs/LIBRARIES.md`.

## Ajouts
- **Bibliothèques** (`.bkl`, JSON `berkios-library/1`) : commandes sous forme de macros BERKIOS CODE, développées à l'analyse en commandes intégrées. Aucune exécution de code externe ; permissions déduites et vérifiées.
- **Studio** : Code → *Bibliothèques* (projet / installées / en ligne), activation dans le projet (`libraries`, définition embarquée dans le fichier).
- **Bridge** : routes `/api/libraries/{catalog,installed,install,remove}`, téléchargement depuis la release GitHub `berkiosbuinu-server/berkios-code`, contrôle SHA-256, https obligatoire. Capacité `berkios-libraries` dans `/health`.
- **Runtime Flutter** : `setActiveLibraries()` et même développement des macros que le Studio (`berkios_script.dart`) ; les bibliothèques du projet sont intégrées à `lib/main.dart`.
- **Dépôt `libraries-repo/`** (à pousser dans `berkios-code`) : bibliothèque `systeme` (copier-valeur, exporter-texte, sauvegarder-valeur, restaurer-valeur ; fr/en/es/sw), script de build, workflow de release.
- **Contrat commun** `conformance/libraries.json` : mêmes cas pour le Studio (testé) et le runtime Dart (à brancher dès que Flutter est disponible en CI).
- **Exemple** `examples/bibliotheques/01-bloc-notes-systeme.berkios.json` : bloc-notes qui mémorise, restaure, copie et exporte sa note avec `systeme` (voir `examples/bibliotheques/README.md`).

## Limites connues
- **Le Dart n'a pas été compilé** (pas de Flutter dans l'environnement). Contrôles faits : équilibre syntaxique, tables d'alias à jour, logique miroir du TypeScript testé. Si `flutter analyze` signale une erreur dans `lib/berkios_script.dart`, envoyez le message.
- Catalogue non signé (SHA-256 seulement). Macros uniquement (pas de plugin natif).
- Aucune migration nécessaire : les projets sans `libraries` fonctionnent comme avant.

## Tests
- Bridge : 84 (6 nouveaux). Studio : 444 dont 1 échec préexistant (`FilePicker…`) ; `tsc` : seule l'erreur d'environnement `style.css` (vite non installé ici).
