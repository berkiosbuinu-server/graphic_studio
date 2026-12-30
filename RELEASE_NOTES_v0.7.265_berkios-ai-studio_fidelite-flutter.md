# BERKIOS GRAPHIC v0.7.265 — Berkios AI dans la barre du Studio, rendu Flutter fidèle à Excel

## Berkios AI
- **Applications générées** : le bouton flottant « Berkios AI » et sa boîte de dialogue sont supprimés de `bridge/generator.mjs`.
- **Studio** : « ✦ Berkios AI » est un bouton de la barre de titre, juste à droite de « Profil » (`studio/src/berkios-ai-studio.ts`, et le bundle `studio/dist`). Le panneau s'ouvre sous la barre ; il reste masqué à l'impression.

## Fidélité Flutter d'un classeur Excel importé
- Les images et groupes Excel (`excelDrawing`) étaient perdus à la génération : ils sont désormais transmis (images dédupliquées dans `excelMedia`, référencées par `imageKey`) et dessinés : image seule, groupes (images + zones de texte, rotation, miroirs, ordre Z).
- Image de fond d'une interface (`backgroundImage`, taille, position, répétition) reproduite.
- Style des composants : bordures par côté (`borderSides`), traits pleins/pointillés/points/doubles (`borderStyle`), `fontFamily`, italique, souligné, alignement vertical, retrait gauche.
- Un projet importé d'Excel sans thème enregistré est généré en thème clair, police Calibri (repli Segoe UI / Roboto).
- Les macros attachées aux dessins ne sont pas transmises à l'application.

## Tests
`bridge/tests/generator.test.mjs` : +1 test (39/39). Suite bridge : 240 réussis ; 5 échecs déjà présents avant ce changement (exemple `11-carnet-depenses…` manquant, `/health`, catalogue, interpréteur Dart, DataGrid).

## Limites (non masquées)
- **Jamais compilé** : pas de SDK Flutter/Dart ici. Structure Dart vérifiée (`checkDartStructure`) et contrôle du JSON embarqué. À faire : `flutter analyze && flutter build windows`.
- L'import réel de `FACTURE_AUTOMATISEE.xlsm` n'a pas pu être rejoué (paquet npm `xlsx` bloqué) : le rendu n'est pas comparé image à image.
- Calibri n'est pas embarquée : sous Android/iOS/Linux, la police de repli est utilisée.
- Formes sans image ni texte (dessins vectoriels purs) : non tracées.
