# BERKIOS GRAPHIC v0.7.60 — Héritage et polymorphisme

## Nouveautés

- Syntaxe d'héritage simple : `class Enfant extends Parent`.
- Les constructeurs positionnels prennent en compte les champs hérités, parent d'abord, puis enfant.
- Les champs et méthodes du parent sont accessibles sur les instances enfants.
- Une méthode enfant peut redéfinir une méthode parente si sa signature correspond exactement.
- L'appel de méthode utilise la classe concrète de l'objet, permettant une première forme de polymorphisme dynamique.
- Le compilateur détecte les parents inconnus, l'héritage depuis un type qui n'est pas une classe, les cycles, les champs redéclarés et les signatures de redéfinition incompatibles.

## Exemple

Voir `compiler/examples/core/heritage/animaux-fr.bks`.

## Limites connues

- Les variables explicitement typées avec une classe de base n'acceptent pas encore automatiquement les instances des sous-classes.
- L'héritage générique, `super`, les classes abstraites et les interfaces génériques ne sont pas encore pris en charge.

## Vérification

Suite du compilateur : `node --experimental-strip-types --test tests/*.test.mjs` exécutée avec succès (83 tests).
