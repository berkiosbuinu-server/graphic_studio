# BERKIOS GRAPHIC v0.7.56 — Constructeurs et valeurs typées

Cette version prolonge les types génériques introduits en v0.7.54.

## Nouveautés
- Construction de valeurs avec `Point(10, 20)` ou `Boite(42)` selon l'ordre des champs déclarés.
- Accès aux champs avec `point.x` ou `boite.valeur`.
- Inférence des paramètres génériques simples à partir des valeurs fournies au constructeur.
- Vérification du nombre d'arguments et de la compatibilité des types de champs.
- Les noms de champs qui coïncident avec un mot-clé peuvent être utilisés après le point, par exemple `point.y`.

## Exemple

```bks
module "Exemple"
type Boite<T>
  valeur: T

fn main() -> Int
  soit boite: Boite<Int> = Boite(42)
  afficher boite.valeur
  retourner boite.valeur
```

## Limites actuelles
Les constructeurs sont positionnels et suivent l'ordre des champs déclarés. Les fonctions génériques, les constructeurs nommés et les méthodes attachées aux types ne sont pas encore implémentés.
