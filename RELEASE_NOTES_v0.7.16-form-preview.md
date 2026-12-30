# BERKIOS GRAPHIC v0.7.16 — contrôles interactifs dans l’aperçu

## Modifications
- Ajout de rendus spécialisés dans l’aperçu Studio pour le code postal/ville, le groupe de cases à cocher, le sélecteur avec recherche, les tags/chips, la plage de dates, le sélecteur de couleur, le curseur numérique et la sélection de fichiers.
- Les groupes de cases, les tags et la plage de dates mettent à jour une valeur composite liée au composant dans le runtime de prévisualisation.
- Ajout de styles dédiés aux composants de formulaire spécialisés.
- Les composants restent au statut `preview` tant que leur génération native et leur intégration complète aux modèles de données ne sont pas validées.

## Vérifications
- `npm run typecheck` : réussi.
- `npm test` : 123 tests réussis.
- `npm run build` : non terminé ; la commande échoue car le binaire `vite` n’est pas installé dans l’environnement (`vite: not found`).

## Limites connues
- Cette étape concerne les rendus interactifs dans l’aperçu du Studio. Elle ne certifie pas encore la génération native Windows/Android de ces contrôles.
- Les suggestions de ville sont des exemples locaux statiques, pas un service de géolocalisation/adresse.
- La signature numérique reste à concevoir et à tester.
