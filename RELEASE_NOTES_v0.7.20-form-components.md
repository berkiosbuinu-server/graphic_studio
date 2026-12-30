# BERKIOS GRAPHIC v0.7.20 — composants de formulaire

## Changements

- Remplacement du faux curseur unique par un véritable RangeSlider à deux poignées (minimum/maximum), avec bornes cohérentes et valeur liée normalisée sous la forme `min - max`.
- Ajout d'un SignaturePad dans l'aperçu Studio : dessin au pointeur (souris, stylet ou doigt), effacement, restauration et valeur PNG encodée en data URL.
- Correction du FilePicker : le navigateur ne transmet plus son chemin fictif `C:\fakepath\...` comme valeur du champ ; les noms de fichiers sélectionnés sont utilisés comme métadonnées. Le contenu binaire des fichiers n'est pas encore persisté comme pièce jointe.
- Validation des plages de dates également lors de la soumission du formulaire.
- Nettoyage visuel de la signature lors de la réinitialisation et restauration de l'image lors du chargement d'un enregistrement à modifier.

## Vérification

- `npm run typecheck` : réussi.
- `npm test` : 132 tests réussis, dont les tests de régression du RangeSlider, du SignaturePad, du FilePicker et de la validation de DateRangePicker.
- Le build Vite et les tests d'interface réels doivent encore être exécutés dans un environnement qui possède les dépendances complètes.

## Limites connues

- Le FilePicker stocke uniquement les noms des fichiers sélectionnés ; l'envoi et la persistance des octets du fichier restent à implémenter.
- Le SignaturePad est disponible dans l'aperçu Studio et ses données peuvent être liées au modèle métier ; la prise en charge par toutes les cibles générées doit être validée séparément.
- Les composants incomplets conservent leur statut `preview` ou `planned` tant que leur prise en charge complète n'est pas vérifiée dans les applications générées.
