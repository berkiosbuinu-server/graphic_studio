# BERKIOS GRAPHIC v0.7.42 — liens externes et navigation

## Ajouts
- Nouvelle action configurable « Ouvrir un lien externe » pour le composant Lien hypertexte cliquable.
- Champ de configuration `linkUrl`, conservé dans le modèle du projet et lors de l’import/export.
- Prise en charge des liens `http:`, `https:`, `mailto:` et `tel:`.
- Ouverture Web dans un nouvel onglet avec `noopener,noreferrer`.
- Refus des protocoles non autorisés et messages d’erreur pour les adresses invalides.
- Tests automatisés de la configuration et de la validation des protocoles.

## Vérifications
- `npm test` : 165 tests réussis.
- `tsc --noEmit` passe dans `npm run build`; la compilation Vite complète n’a pas été possible dans cet environnement car le paquet Vite n’est pas installé.

## Utilisation
Sélectionner le composant « Lien hypertexte cliquable », ouvrir Propriétés → Action au clic → « Ouvrir un lien externe », puis saisir l’adresse. Tester en mode Aperçu.
