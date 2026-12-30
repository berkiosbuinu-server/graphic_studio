# BERKIOS GRAPHIC STUDIO 2026 — améliorations ruban et sélection

## Icônes SVG dans les rubans
- Remplacement des caractères décoratifs des commandes du ruban par des pictogrammes SVG vectoriels.
- Ajout d'icônes SVG aux onglets Fichier, Accueil, Insertion, Disposition, Sources de données, Déploiements, Code, Design, Affichage et Aide.
- Remplacement du glyphe du bouton de réduction du ruban par un SVG.

## Sélection multiple sur le canevas
- `Ctrl + clic` (ou `Cmd + clic` sur macOS) ajoute ou retire un composant de la sélection.
- Le déplacement d'un composant sélectionné déplace ensemble tous les composants de la sélection, en conservant leurs positions relatives.
- Un clic gauche maintenu sur une zone vide du canevas, suivi d'un glissement, dessine un rectangle de sélection.
- Le rectangle sélectionne tous les composants qu'il intersecte ; `Ctrl`/`Cmd` permet d'ajouter les éléments à la sélection existante.
- Cliquer sur un composant déjà sélectionné conserve la sélection multiple pour permettre de déplacer le groupe depuis n'importe lequel de ses membres.

## Validation
- Vérification TypeScript exécutée. Elle s'arrête sur une erreur préexistante de configuration de types Vite dans `studio/src/atelier-loader.ts` (`ImportMeta.env`), sans erreur signalée dans les modifications ci-dessus.
