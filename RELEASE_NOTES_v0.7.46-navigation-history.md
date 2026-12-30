# BERKIOS GRAPHIC v0.7.46 — Navigation avancée

## Nouveautés
- Ajout de deux composants prêts à l’emploi : **Interface précédente** et **Interface suivante**. Ils utilisent un historique de navigation distinct de la pile des fenêtres modales.
- Le composant **Fil d’Ariane** affiche le parcours des interfaces visitées et permet de revenir à une étape précédente.
- Les composants **Barre d’onglets** et **Barre de navigation latérale** affichent des destinations cliquables reliées aux interfaces du projet.
- Les options de navigation configurées peuvent cibler une interface par son identifiant ou son nom.
- Les actions de navigation actualisent l’interface complète, l’inspecteur et la liste des interfaces, et ajoutent une entrée à l’historique.
- Ajout de styles pour l’affichage horizontal, les onglets actifs, le fil d’Ariane et le menu latéral.
- Catalogue mis à jour : 282 composants.

## Vérifications exécutées
- `node --experimental-strip-types --test "tests/*.test.ts"` : **180 tests réussis, 0 échec**.
- `npx tsc --noEmit` : réussi.
- `npm run build` : non terminé ici, car Vite n’est pas installé dans l’environnement de vérification (`vite: not found`). Sur Windows, exécuter d’abord `npm ci`, puis `npm run build`.
