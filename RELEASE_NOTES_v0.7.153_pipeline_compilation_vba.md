# BERKIOS GRAPHIC v0.7.153 — Pipeline de compilation VBA → BERKIOS

## Changements
- Ajout de `excel_engine/src/vba-pipeline.mjs`, qui prépare une unité de compilation depuis chaque module VBA importé.
- Production d'une source BERKIOS candidate, d'opérations classées, de la liste des procédures et événements, ainsi que de diagnostics traçables.
- Le convertisseur Excel enregistre désormais un résumé `excelTranslation.vbaPipeline` indiquant la cible BERKIOS puis Dart/Flutter et l'état de validation du compilateur.
- Le pipeline conserve une posture sûre : le code source n'est pas exécuté, les événements ne sont pas activés automatiquement et la génération Dart/Flutter reste en attente de validation réelle par le compilateur.
- Tests ciblés couvrant les opérations traduites, les diagnostics d'instructions non prises en charge et l'état de sécurité.

## Limite explicite
Cette version établit le contrat d'intégration entre l'import Excel et la chaîne de compilation, mais ne revendique pas encore une compilation effective de la logique VBA en Dart/Flutter. La validation syntaxique/sémantique du langage BERKIOS procédural et son backend Dart/Flutter doivent être raccordés aux constructions VBA prises en charge avant d'autoriser l'exécution.
