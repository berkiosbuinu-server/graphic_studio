# BERKIOS GRAPHIC v0.7.15 — premières corrections Entrées & formulaires

## Modifications
- `Zone de texte multiligne (TextArea)` est désormais créée comme un vrai composant de saisie (`input`) et non comme un simple panneau de texte.
- Le générateur Flutter produit un champ multiligne pour `input.textarea`.
- Le champ de mot de passe (`input.passwordinput`) masque désormais la saisie dans le runtime Flutter.
- Le champ de recherche (`input.searchinput`) affiche une icône de recherche dans le runtime Flutter.
- Les types de clavier téléphone, URL, date/heure et numérique sont traités explicitement par le générateur.
- Ajout de tests de non-régression sur les trois rendus spécialisés et sur la couverture des 25 composants.
- Les composants qui restent partiellement ou pas encore implémentés gardent le statut `preview` ou `planned` : ils ne sont pas présentés artificiellement comme terminés.

## Tests
- Studio : `node --experimental-strip-types --test 'tests/*.test.ts'` — 122 tests réussis.
- Bridge : `node --test 'tests/*.test.mjs'` — 60 tests réussis.
- Total vérifié pour ces deux suites : 182 tests réussis.
- Le build Vite/TypeScript n'est pas certifié dans cet environnement : l'installation de dépendances n'a pas abouti complètement et Node local est en v22.16, sous le minimum déclaré v22.18.

## Travaux restants avant de déclarer les 25 composants finalisés
- Implémenter et tester le groupe de cases à cocher, le sélecteur de code postal, le sélecteur avec recherche, les tags/chips, la plage de dates, le sélecteur de couleur, le double curseur et le sélecteur de fichiers.
- Définir une stratégie de signature numérique adaptée aux cibles prises en charge.
- Ajouter des tests d'intégration visuels et des builds natifs Windows/Android.
