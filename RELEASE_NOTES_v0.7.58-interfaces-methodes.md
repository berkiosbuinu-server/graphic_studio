# BERKIOS GRAPHIC v0.7.58 — Méthodes obligatoires des interfaces

## Nouveauté

Les interfaces BERKIOS Core peuvent maintenant déclarer des signatures de méthodes sans corps. Une classe qui déclare `implements` doit fournir chaque méthode requise avec le même nombre de paramètres, les mêmes types de paramètres et le même type de retour.

```bks
module "Services"

interface Rechargeable
  fn recharger(quantite: Int) -> Int

class Batterie implements Rechargeable
  niveau: Int

  fn recharger(quantite: Int) -> Int
    self.niveau = self.niveau + quantite
    retourner self.niveau

fn main() -> Int
  soit batterie = Batterie(10)
  afficher batterie.recharger(5)
  retourner 0
```

Sortie attendue : `15`.

## Vérifications

- Refus d'une classe qui omet une méthode obligatoire.
- Refus d'une signature incompatible (paramètres ou retour).
- Conservation des interfaces structurelles basées sur les champs.
- Suite complète du compilateur : 78 tests réussis.

## Limites connues

Les interfaces ne prennent pas encore en charge les méthodes génériques, les propriétés en lecture seule ni les méthodes par défaut. L'héritage et le polymorphisme restent des étapes ultérieures.

## Test

```bash
node --experimental-strip-types --test compiler/tests/*.test.mjs
node compiler/bin/berkios.mjs core compiler/examples/core/interfaces/rechargeable.bks
```
