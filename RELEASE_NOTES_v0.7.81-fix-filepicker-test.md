# Correctif de test — FilePicker et extensions natives

## Correction

Le test de couverture FilePicker attendait un ancien appel à `renderAttachmentList(widget.id, root, files)`. L'implémentation actuelle transmet correctement le conteneur du composant (`widgetEl`) et la liste des pièces jointes (`attachments`). Le test vérifie désormais cet appel réel :

`renderAttachmentList(widget.id, widgetEl, attachments)`

Aucun comportement runtime n'a été modifié par ce correctif ; le test a été aligné sur l'implémentation actuelle.

## Vérification

- Suite des tests Studio : 480 réussis, 0 échec avec Node.js 22.16.0.
- Vérification TypeScript / build Vite : non exécutée, car `npm ci` a dépassé le délai d'exécution dans l'environnement de vérification.
- Le projet déclare Node.js >= 22.18 ; utiliser cette version ou une version ultérieure pour les validations de livraison.
