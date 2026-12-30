# BERKIOS GRAPHIC v0.7.19 — édition et suppression des enregistrements métier

## Modifications
- Les tableaux liés à un modèle métier affichent maintenant des actions **Modifier** et **Supprimer** pour chaque enregistrement.
- Modifier charge les valeurs dans les composants liés du formulaire ; la prochaine soumission met à jour l’enregistrement sélectionné au lieu d’en créer un nouveau.
- Supprimer demande une confirmation, supprime l’enregistrement dans le stockage mémoire, localStorage ou SQLite via le pont Electron, puis actualise les tableaux liés.
- Les identifiants internes ne sont pas affichés comme une colonne de données.
- Ajout d’un test de régression sur les actions CRUD.

## Vérifications locales
- `npm run typecheck` : réussi.
- `npm test` : 128 tests réussis, 0 échec.
- `npm run build` : non certifié ; le binaire Vite n’est pas présent dans les dépendances installées de cet environnement (`vite: not found`).

## Limites
- Les actions sont implémentées dans l’aperçu Studio. La validation d’une application exportée/générée et des comportements de bout en bout dans l’interface native reste une étape séparée.
- Les contrôles spécialisés encore au statut `preview` ne sont pas déclarés entièrement finalisés.
