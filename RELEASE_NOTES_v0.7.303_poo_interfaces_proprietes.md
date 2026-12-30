# v0.7.303 — POO du code des composants : interfaces, propriétés, `est`, éditeur

La v0.7.295 avait déjà apporté classes, héritage, abstrait, statique, visibilité et constructeurs. Cette version comble les manques notés dans ses « limites connues » (hors récursion et Dart) et rend la POO utilisable depuis l'éditeur.

## 1. Interfaces
```text
interface Imprimable
  methode imprimer entete

interface Taxable herite Imprimable, Autre      # une interface peut en étendre plusieurs
  methode taxe

classe Facture herite Base implemente Taxable, Autre
  ...
```
- Mots-clés : `interface|interfaz|kiolesura`, `implemente|implémente|implements`, `herite|extends` (pour étendre une interface).
- Une interface ne contient que des signatures `methode nom paramètres` (publiques, d'instance, sans corps) : pas de champ, de constructeur, de statique, de privé ni de propriété.
- Vérifié à l'analyse : interface ou classe inexistante, classe écrite après `implemente` (ou interface après `herite`), cycle entre interfaces, méthode de l'interface non implémentée par une classe concrète (parents compris), même nombre de paramètres. Une classe abstraite peut reporter l'implémentation à ses filles.
- `nouveau UneInterface` est refusé à l'exécution.

## 2. Propriétés
```text
classe Personne
  champ _age 0
  propriete age
    lire
      renvoyer "{$self._age}"
    ecrire valeur
      si "$valeur" >= 0 alors set "$self._age" "{$valeur}"
```
- `$p.age = 20`, `$a = $p.age` et `{$p.age}` appellent les accesseurs. `lire` seul = lecture seule ; `ecrire` seul = écriture seule ; calculée possible.
- `prive` / `protege` s'appliquent à la propriété. Héritée par les classes filles. Utilisable en chemin : `$classe.delegue.age`.
- Le paramètre de `ecrire` se nomme comme on veut (`valeur` par défaut). `$resultat` est sauvegardé et restauré autour de `lire`.
- Un accesseur ne peut pas attendre une opération asynchrone (requête, pause). Dans un accesseur, utiliser un champ de stockage distinct (`_age`) : `$self.age` dans `lire age` se rappellerait lui-même.

## 3. Méthodes natives de tout objet
- `$r = $objet.est Nom` → `1` si l'objet est de la classe `Nom`, d'une classe fille, ou implémente l'interface `Nom` (directement, par un parent ou par une interface étendue), sinon `0`. Alias `instanceof`.
- `$nom = $objet.nomclasse` → nom de la classe réelle. Alias `classname`.
- Une méthode de même nom déclarée par l'utilisateur garde la priorité. Ces noms ne sont réservés que dans les scripts qui déclarent une classe ou une interface.

## 4. Éditeur BERKIOS CODE
- Cinq boutons d'insertion : Classe…, Classe fille…, Interface…, Propriété…, Objet….
- Coloration des déclarations POO (`classe`, `interface`, `herite`, `implemente`, `champ`, `methode`, `propriete`, modificateurs), noms de classes et de méthodes. Seulement sur les lignes de déclaration : `nouveau` et les autres commandes gardent leur couleur.

## Exemple
`examples/code-composants/17-interfaces-proprietes.berkios-code.txt`.

## Vérification
- Studio : 1338 tests, 1328 réussis. Les 10 échecs sont les mêmes qu'avant ce patch (liste de la v0.7.301). Nouveaux : `component-script-poo2.test.ts` (11 tests, dont l'exemple 17), 1 test de coloration. Les 11 tests de `component-script-classes.test.ts` (v0.7.295) passent sans modification. `tsc --noEmit` : aucune erreur dans les fichiers modifiés.

## Limites
- **Port Dart non fait** : le code Dart n'a pas pu être compilé ici (pas de SDK). `bridge/runtime/berkios_script.dart` ne connaît pas encore interfaces, propriétés, `est` ni `nomclasse` : ces scripts fonctionnent dans l'aperçu du Studio, pas encore dans l'application Flutter générée.
- Récursion de méthodes : inchangée (garde-fou de 10 appels imbriqués).
- Pas de méthodes par défaut dans les interfaces, pas de propriétés dans les interfaces, pas de propriétés statiques.
- Les modifications du code Core `.bks` (`compiler/`) et du format `.bk` ne font pas partie de cette version.

## Fichiers modifiés
`studio/src/model/component-script.ts`, `studio/src/model/code-highlight.ts`, `studio/src/main.ts`, `studio/src/style.css`, `studio/tests/component-script-poo2.test.ts` (nouveau), `studio/tests/code-highlight.test.ts`, `examples/code-composants/17-…txt` (nouveau), `examples/code-composants/README.md`.
