# BERKIOS GRAPHIC v0.7.138 — Solitaire dans l’aperçu Studio

## Correction
- Les commandes `solitaire-new`, `solitaire-draw`, `solitaire-tap`, `solitaire-undo` et `solitaire-render` ne renvoient plus le diagnostic « nécessite le runtime compilé » dans l’interpréteur TypeScript du Studio.
- L’aperçu possède désormais son propre état Klondike par canevas, un rendu natif via les opérations canevas MyGame, une pioche 1/3, recyclage de la pioche, sélection de cartes, déplacements légaux de séquences sur le tableau, déplacements vers les fondations et annulation.
- L’état est isolé par canevas via les fonctions de stockage du ScriptHost.

## Vérification
- `studio/npm run typecheck` réussi.
- `studio/npm test` : 843 tests réussis.
- La compilation Flutter/native et un test manuel de l’aperçu dans le navigateur restent à effectuer dans l’environnement du développeur.
