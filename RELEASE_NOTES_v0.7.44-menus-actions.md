# BERKIOS GRAPHIC v0.7.44 — Menus d’actions et navigation

## Changements
- Le composant **Menu déroulant d’actions groupées** est désormais un véritable bouton, et non un champ de saisie.
- En aperçu, le bouton déroule les options définies dans les propriétés du composant.
- Le **Menu contextuel au clic droit** ouvre son menu à l’endroit du pointeur et neutralise le menu contextuel natif du navigateur.
- Les menus ferment le menu ouvert précédent, sont utilisables au clavier et disposent d’un style clair/sombre.
- Les options peuvent contenir un libellé simple, ou une cible avec la syntaxe `Libellé|cible` :
  - `Afficher le tableau|#ID_DU_COMPOSANT` : bascule la visibilité du composant ciblé.
  - `Ouvrir les clients|@Nom de l’interface` (ou ID) : ouvre une interface existante.
  - `Documentation|https://exemple.com` : ouvre un lien Web. `mailto:` et `tel:` sont également acceptés.
  - Une option sans cible affiche une confirmation. Une option contenant « actualiser » ou « rafraîchir » actualise les données liées.
- Les options initiales sont des exemples modifiables. Configurez leurs libellés/cibles dans les propriétés du composant.

## Vérifications
- Tests ciblés ajoutés pour les menus, les cibles d’action et les styles.
- Commandes de validation : `npm test`, `npm run typecheck`, puis `npm run build` dans `studio/`.
- Le build Vite dépend de l’installation complète des dépendances et doit être vérifié dans l’environnement de développement.
