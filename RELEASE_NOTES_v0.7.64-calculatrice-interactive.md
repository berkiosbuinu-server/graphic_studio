# BERKIOS GRAPHIC v0.7.64 — Calculatrice scientifique interactive

## Correction
- Les boutons de l’exemple de calculatrice scientifique sont maintenant reliés à une action runtime `calculator-key`.
- La saisie des chiffres et opérateurs s’écrit dans le champ Expression de l’aperçu.
- `AC` efface la saisie, `⌫` supprime le dernier caractère et `=` évalue l’expression puis affiche le résultat.
- Les opérateurs `+`, `−`, `×`, `÷`, `^`, les parenthèses, `π`, `e`, les fonctions `sin`, `cos`, `tan`, `sqrt`, `log` et `ln` sont gérés par un analyseur arithmétique sans `eval()`.
- La maquette reste un exemple d’application, pas un composant du catalogue.

## Test
- Test de régression ajouté pour vérifier que chaque bouton de l’exemple a une action et cible les champs Expression et Résultat.
- Exécuter les tests et la compilation depuis `studio/` avec `npm ci`, `npm test` et `npm run build`.
