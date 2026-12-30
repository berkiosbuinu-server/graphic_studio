# BERKIOS GRAPHIC v0.7.54 — Types génériques

## Nouveautés

- Déclarations de types paramétrés : `type Boite<T>` et `type Paire<Cle, Valeur>`.
- Les paramètres génériques peuvent être employés dans les champs du type.
- Vérification des arguments génériques dans les signatures des fonctions.
- Erreurs explicites si le nombre d'arguments est incorrect ou si un type référencé est inconnu.
- Comparaison structurelle des arguments des types paramétrés pour la compatibilité des types.
- Syntaxe indépendante de la langue : les déclarations `type`, `tipo` et `aina` sont conservées selon les règles linguistiques existantes.

## Exemple

```bks
module "Conteneurs"
type Boite<T>
  valeur: T
type Paire<Cle, Valeur>
  cle: Cle
  valeur: Valeur
fn lire(boite: Boite<Int>) -> Int
  return 1
fn main() -> Int
  return 0
```

## Limites connues

Cette version couvre les déclarations et contrôles de types génériques. Elle ne fournit pas encore de constructeur implicite de valeurs génériques ni de fonctions génériques (`fn identite<T>(...)`). Ces fonctionnalités seront ajoutées séparément pour éviter de donner une fausse impression de prise en charge complète.

## Vérification

Suite de tests du compilateur : `cd compiler` puis `node --experimental-strip-types --test tests/*.test.mjs`.
