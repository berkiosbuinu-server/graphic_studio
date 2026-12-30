# BERKIOS GRAPHIC v0.7.57 — Méthodes d’instance

## Ajouts

- Les classes peuvent déclarer des méthodes avec les syntaxes de fonction déjà prises en charge.
- Appel d’une méthode sur une instance : `compte.deposer(50)`.
- `self` et `this` désignent l’instance courante dans le corps d’une méthode.
- Affectation d’un champ depuis une méthode : `self.solde = self.solde + montant`.
- Vérification statique de l’existence de la méthode, du nombre et des types des arguments, des types de retour et des champs affectés.
- Exécution des méthodes avec conservation de l’état de l’objet.

## Exemple

Voir `compiler/examples/core/classes/compte.bks`.

## Limites connues

Cette version n’ajoute pas l’héritage, les méthodes statiques, la surcharge, les constructeurs personnalisés, les propriétés privées ni les signatures de méthodes dans les interfaces. Les classes restent un sous-ensemble expérimental du langage.

## Validation

Suite du compilateur : 75 tests réussis.
