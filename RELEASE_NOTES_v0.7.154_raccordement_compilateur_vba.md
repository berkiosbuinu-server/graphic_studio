# BERKIOS GRAPHIC v0.7.154 — Raccordement du compilateur pour la traduction VBA

## Changements
- Le pipeline VBA appelle maintenant directement l'API `compile()` du compilateur BERKIOS livré dans le dépôt.
- Le résultat de validation réelle du compilateur est exposé dans `excelTranslation.macros[].pipeline.compiler` : statut, diagnostics, indication d'un projet/CLI généré.
- Les diagnostics du compilateur conservent la sévérité, le code, la ligne, la colonne et le message.
- La compilation est uniquement une validation statique ; le code VBA ou BERKIOS n'est pas exécuté et les événements ne sont pas activés automatiquement.
- Ajout d'un test de contrat pour vérifier l'appel du compilateur et la remontée des diagnostics.

## Validation
- `excel_engine`: 33 tests réussis.

## Limite importante
Le traducteur produit encore une syntaxe procédurale BERKIOS candidate qui n'est pas entièrement compatible avec le DSL déclaratif accepté par le compilateur actuel. Le pipeline marque donc correctement le module `needs-review` lorsque le compilateur le refuse. La génération Dart/Flutter n'est pas déclarée terminée. L'étape suivante est de définir/implémenter une représentation procédurale BERKIOS prise en charge par le compilateur et son backend, puis de traduire les appels Excel/UserForms vers les APIs natives correspondantes.
