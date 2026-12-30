# BERKIOS GRAPHIC v0.7.30 — Pièces jointes et signatures

## Corrections

- Un champ FilePicker obligatoire ne peut plus être ignoré lors de la validation du formulaire. Une pièce jointe déjà enregistrée/restaurée satisfait cette règle.
- « Réinitialiser le formulaire » efface également la sélection de fichiers et les aperçus des pièces jointes, afin d’éviter qu’une ancienne sélection soit conservée visuellement après réinitialisation.
- Les limites annoncées sont cohérentes avec les contrôles : 1 Mo par fichier et 2 Mo au total.

## Vérifications

- Tests automatisés du Studio et vérification TypeScript exécutés dans l’environnement de développement.
- Ces tests ne remplacent pas une validation interactive sur navigateur, Windows et Android. Les composants FilePicker et SignaturePad ne sont donc pas déclarés certifiés multiplateforme dans cette version.
