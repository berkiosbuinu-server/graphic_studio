# BERKIOS GRAPHIC v0.7.115 — Fonctions dans le code des composants

## Ajouts
- Le code d'un composant peut maintenant **déclarer et appeler des fonctions**, sans accolades ni parenthèses : un en-tête `fonction nom paramètres`, puis les commandes en retrait.
- Appel **direct par le nom** (`total 12 3`) ou explicite (`appeler total 12 3`). Une fonction peut être déclarée avant ou après son utilisation.
- `renvoyer valeur` (`give` en anglais) place la valeur dans `$resultat` et termine la fonction.
- Une fonction s'appelle aussi après `si … alors`, dans `repeter`, `pendant-que`, `pour-chaque`, depuis une minuterie, une touche ou une autre fonction.
- Bouton **Fonction…** dans la barre de modèles de l'éditeur de code.
- Même comportement dans l'aperçu du Studio (`component-script.ts`) et dans le runtime Dart des applications générées (`berkios_script.dart`).
- Nouvel exemple : `examples/code-composants/13-fonctions-facture.berkios.json`.

## Syntaxe
```text
fonction ligne prix quantite
  calculer "$montant" "$prix" * "$quantite"
  renvoyer "{$montant}"

quand clic
  ligne "Prix unitaire" "Quantité"
  set "Total de ligne" "{$resultat}"
```
`fonction nom avec prix quantite` est aussi accepté (`avec` / `with` est ignoré). Les paramètres s'écrivent sans `$` dans l'en-tête et s'utilisent avec `$` dans le corps.

## Règles
- Les paramètres sont des variables `$nom` **globales** (pas de portée locale) : ils sont écrits avant l'exécution du corps, après évaluation de toutes les valeurs (`croiser $y $x` fonctionne donc correctement).
- Le nombre de valeurs doit être égal au nombre de paramètres (8 paramètres maximum).
- Un nom de fonction ne peut pas être celui d'une commande existante, ni être déclaré deux fois.
- **La récursion est refusée à l'analyse**, directement ou via d'autres fonctions. Garde-fou d'exécution supplémentaire : 10 appels imbriqués.
- `quitter` et `renvoyer` à l'intérieur d'une fonction terminent seulement cette fonction.
- Une erreur dans le corps d'une fonction est signalée une seule fois, avec la ligne de la commande fautive.
- Un script qui ne contient que des fonctions est signalé : aucun événement ne les appelle.

## Vérification
- Tests Studio : 551 réussis, 0 échec (`cd studio && npm test`) — 9 nouveaux tests sur les fonctions.
- Tests Bridge : 102 réussis, 0 échec (`cd bridge && npm test`). Le test de parité attend maintenant 145 commandes (32 historiques + 113 nouvelles) ; `appeler` (`call`) et `renvoyer` (`give`) s'ajoutent aux 30 commandes historiques.
- Tables d'alias Dart régénérées (`node --experimental-strip-types scripts/generate-dart-script-tables.mjs`).

## Limites connues
- **Le code Dart n'a pas été compilé ni exécuté** : aucun SDK Dart/Flutter n'était disponible. Il suit la logique du code TypeScript testé et passe les vérifications structurelles du Bridge, mais doit être compilé et essayé sur une machine avec Flutter avant diffusion.
- `tsc --noEmit` signale deux erreurs sur les imports CSS de `main.ts` (dépendances Vite non installées dans cet environnement) ; elles n'ont pas de lien avec ce changement. Le build de production n'a pas été exécuté.
- `check-consistency.mjs` signale 7 incohérences de numéros de version qui existaient déjà dans l'archive (VERSION.txt, README, CHANGELOG…) ; elles n'ont pas été modifiées ici.
- Pas de variables locales, de valeur de retour typée ni de récursion : à prévoir si le besoin apparaît.
