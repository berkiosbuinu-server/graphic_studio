# BERKIOS GRAPHIC v0.7.81 — dépendances natives conditionnelles

## Changements

- `file_picker` et `pdfrx` sont ajoutés au `pubspec.yaml` uniquement lorsque le projet utilise le lecteur PDF.
- Les imports Dart et le rendu PDF ne sont plus générés dans les projets qui n'utilisent pas ce composant.
- La détection couvre les composants présents dans `widgets` et dans les widgets de toutes les interfaces.
- Ajout d'un test de non-régression pour vérifier qu'une application sans lecteur PDF ne reçoit pas les dépendances ni le code PDF.
- Documentation mise à jour pour distinguer les bibliothèques `.bkl` (macros) des futures extensions natives.

## Vérifications

- `node --check bridge/generator.mjs` : réussi.
- `node --test bridge/tests/pdf-reader.test.mjs bridge/tests/generator.test.mjs` : 30 tests réussis.
- `node --test bridge/tests/*.test.mjs` : 84 tests réussis, 2 échecs environnementaux liés à Node.js v22.16.0 qui ne charge pas directement `studio/src/model/component-script.ts`. Le projet déclare Node.js >=22.18.

## Limite connue

Le lecteur PDF est encore implémenté dans `bridge/generator.mjs`. Cette étape élimine les dépendances inutiles, mais la prochaine étape doit extraire le rendu PDF et ses métadonnées vers un registre d'extensions natives afin qu'une nouvelle bibliothèque compatible puisse être ajoutée sans modifier le générateur central.
