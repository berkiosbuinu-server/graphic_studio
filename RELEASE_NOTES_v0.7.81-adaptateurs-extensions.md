# BERKIOS GRAPHIC v0.7.81 — adaptateurs d'extensions natives

## Changements

- Extraction du rendu du lecteur PDF dans `bridge/extensions/pdf.viewer/flutter/adapter.dart`.
- Ajout au manifeste des champs `dartAdapterFile`, `dartImports` et `renderers`.
- Génération des imports Dart et des cas de rendu à partir des manifestes actifs.
- Suppression du couplage direct entre `bridge/generator.mjs` et `BerkiosPdfReader`.
- Conservation des dépendances PDF conditionnelles et du fichier `berkios.lock`.
- Correction de la déclaration `Uint8List? _bytes` utilisée par le lecteur PDF.
- Ajout d'un test qui confirme que le générateur ne contient plus l'implémentation PDF en dur.

## Vérifications

- Tests ciblés extensions et lecteur PDF : 5/5 réussis.
- Suite complète du Bridge : 88/90 réussis sous Node.js 22.16.0.
- Les deux échecs restants sont les tests de synchronisation des tables du runtime Dart, car ils importent un fichier TypeScript directement avec Node.js 22.16.0. `bridge/package.json` demande Node.js >=22.18. Ces deux tests doivent être relancés avec la version requise.

## Limites actuelles

Le contrat de rendu actuel cible des widgets Flutter à constructeur `const` sans argument. Le verrou de dépendances est généré mais n'est pas encore utilisé comme mécanisme strict de restauration ou de mise à jour. Les extensions natives téléchargées doivent être vérifiées et intégrées au build ; ne pas exécuter aveuglément du code d'extension non fiable.
