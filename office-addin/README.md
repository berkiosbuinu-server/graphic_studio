# Complément Office — BERKIOS GRAPHIC v0.4

Le Studio charge Office.js et expose une fenêtre **Connexion Excel** pour lire des cellules, écrire le texte du composant sélectionné et enregistrer une association cellule/composant dans le projet.

## Lancer / tester

1. Installer Node.js 22.18+.
2. Dans `studio`, exécuter `npm install`.
3. Configurer un serveur HTTPS local pour servir `studio` à l'adresse déclarée dans `manifest.xml` (`https://localhost:3000/`). Le manifeste fourni est un squelette de développement, pas un manifeste de production.
4. Faire approuver le certificat HTTPS par le système.
5. Charger `office-addin/manifest.xml` dans Excel via le chargement de complément personnalisé.
6. Ouvrir le complément, ouvrir **Connexion Excel**, puis tester une adresse comme `A1` ou `B2`.

## Limites connues

- Le complément nécessite une version d'Excel compatible avec Office.js et une connexion réseau permettant de charger Office.js.
- La configuration HTTPS, les icônes et la validation du manifeste doivent être finalisées avant distribution.
- La v0.4 prend en charge la lecture/écriture manuelle et stocke la liaison de cellule. La synchronisation automatique des données avec tous les types de composants et les événements de boutons sont prévus en v0.5.
- Cette intégration ne rend pas à elle seule le classeur Excel installable comme application autonome.
