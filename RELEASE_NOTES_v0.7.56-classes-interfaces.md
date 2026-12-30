# BERKIOS GRAPHIC v0.7.56 — Classes et interfaces

## Ajouts

- Déclaration de classes avec `class` (également `classe`, `clase`, `darasa`).
- Déclaration d'interfaces structurelles avec `interface` (également `interfaz`, `kiolesura`).
- Les classes peuvent annoncer les interfaces implémentées avec `implements` (formes localisées disponibles).
- Vérification statique des membres requis, de leurs types, des interfaces inexistantes et des membres manquants.
- Les classes restent constructibles par position et les champs restent accessibles avec la notation `objet.champ`.
- Les interfaces et classes sont préservées lors des imports de modules.

## Exemple

```bks
module "Exemple"
interface Identifiable
  id: Int
  nom: Text

class Personne implements Identifiable
  id: Int
  nom: Text

fn main() -> Int
  soit personne = Personne(7, "Amina")
  afficher personne.nom
  retourner personne.id
```

## Limites de cette étape

Les interfaces vérifient actuellement les membres de données typés. Les méthodes d'instance, l'héritage de classes et les interfaces contenant des signatures de méthodes restent des évolutions ultérieures.

## Tests

Depuis le dossier `compiler` :

```bash
node --experimental-strip-types --test tests/*.test.mjs
```

Résultat de validation de cette version : 73 tests réussis, 0 échec.
