# BERKIOS GRAPHIC — Phase A16

## Éditeur composite : historique et opérations multi-sélection

### Ajouts
- Historique local Annuler/Rétablir dans l’éditeur de composants composites, limité aux 50 derniers états enregistrés.
- Raccourcis clavier Ctrl/Cmd+Z, Ctrl/Cmd+Y (et Ctrl/Cmd+Maj+Z), Ctrl/Cmd+C et Ctrl/Cmd+V lorsque le focus n’est pas dans un champ de formulaire.
- Sélection multiple avec Ctrl/Cmd + clic sur les éléments du canevas.
- Déplacement groupé des éléments sélectionnés.
- Copier/coller des éléments sélectionnés dans le même éditeur, avec identifiants nouveaux, noms uniques et décalage de position.
- Alignement à gauche/en haut et distribution horizontale appliqués à la sélection lorsqu’au moins deux éléments sont sélectionnés ; sinon les commandes s’appliquent à l’ensemble des éléments.
- Suppression de tous les éléments sélectionnés, tout en conservant au moins un élément dans le composant.

### Limites
- L’historique est local à la session de l’éditeur : il n’est pas conservé après fermeture du dialogue.
- Copier/coller fonctionne à l’intérieur d’un même éditeur de composant composite, pas entre projets ou entre l’éditeur composite et le canevas principal.
- Le déplacement groupé s’effectue par pointeur ; le redimensionnement reste individuel.
