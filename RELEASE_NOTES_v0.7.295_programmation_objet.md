# v0.7.295 — Programmation orientée objet (Core .bks et code des composants)

## 1. Langage Core (`.bks`, dossier `compiler/`)
Nouveautés sur `class` / `extends` / `implements` (4 langues pour les mots-clés : fr, en, es, sw) :

| Fonction | Syntaxe (exemple FR) |
|---|---|
| Constructeur | `constructeur(nom: Text)` ; `super(args)` en première instruction ; constructeur implicite = paramètres du parent + champs sans valeur par défaut |
| Valeur par défaut d'un champ | `pattes: Int = 4` |
| `super.methode()` | appelle l'implémentation du parent |
| Classes / méthodes abstraites | `classe abstraite Forme` · `abstrait fn aire() -> Float` (à implémenter dans toute classe concrète) |
| Visibilité | `public` · `privé` · `protégé` sur champs, méthodes, constructeurs (constructeur privé = singleton) |
| Statique | `statique total: Int = 0` · `statique fn creer() -> X` · accès `Classe.total`, `Classe.creer()` |
| Propriétés | `propriété age: Int` + `lire` / `ecrire(valeur)` (lecture seule ou écriture seule possibles) |
| Polymorphisme typé | une variable, un paramètre, un retour ou une `List<Parent>` accepte les sous-classes ; une variable du type d'une interface accepte toute classe qui l'implémente ; types communs de listes mixtes |

Nouveaux codes de diagnostic : `E_CORE_ACCESS`, `E_CORE_ABSTRACT`, `E_CORE_CTOR`, `E_CORE_PROPERTY`, `E_CORE_STATIC`.
Exemple : `compiler/examples/core/objet/formes-fr.bks`. Les programmes existants sont inchangés (178 tests d'origine OK).

## 2. Code des composants (BERKIOS CODE, Studio + Flutter)
Syntaxe sans accolades ni parenthèses, fidèle aux fonctions de la v0.7.115 :
```text
abstraite classe Compte
  champ solde 0
  prive champ code "0000"
  statique champ total 0
  constructeur titulaire solde
    $self.solde = $solde
  methode deposer montant
    calculer "$self.solde" "$self.solde" + "$montant"
    renvoyer "{$self.solde}"
  abstraite methode frais

classe Epargne herite Compte
  methode deposer montant
    parent.deposer $montant

quand clic
  nouveau Epargne "$e" "Awa" 100
  $r = $e.deposer 50
  message "{$e.solde} / {$Compte.total}"
```
- Mots-clés (FR/EN) : `classe|class` (`abstraite|abstract`), `herite|extends`, `champ|field`, `methode|method`, `constructeur|constructor`, `prive|private`, `protege|protected`, `public`, `statique|static`, `nouveau|new|instancier`, `parent|super`.
- Un objet est une **référence** (`obj:Classe#n`) stockée dans une variable ; ses champs s'écrivent `$objet.champ` (lecture, écriture, interpolation `{$objet.champ}`, commandes). Copier la variable (`$b = $a`) partage le même objet.
- Appel de méthode : `$objet.methode valeurs…`, `$r = $objet.methode …`, `Classe.methode …` (statique), `parent.methode …` / `parent.constructeur …`. Dans une méthode, `$self` désigne l'objet courant. Dispatch dynamique : la méthode de la classe réelle est appelée (polymorphisme).
- Statique : `$Classe.champ`. Visibilité contrôlée à l'exécution (privé = la classe, protégé = classe et filles).
- Vérifications à l'analyse : parent inexistant, cycle d'héritage, champ en double ou masquant un champ hérité, méthode abstraite non implémentée, méthode abstraite hors classe abstraite.
- Les classes déclarées dans le code de l'interface sont héritées par les composants.
- Exemple : `examples/code-composants/16-classes-comptes.berkios-code.txt`.

## 3. `.bk` (interface déclarative)
Le format `.bk` reste un langage de description d'interface, sans logique : la logique objet s'écrit dans les `.bks` (Core) et dans le code des composants. Aucun changement de syntaxe `.bk`.

## Vérification
- Compilateur : 190 tests (12 nouveaux dans `core-oop.test.mjs`). Studio : 11 nouveaux tests (`component-script-classes.test.ts`). Bridge : 3 nouveaux tests de parité Dart. Aucun nouvel échec par rapport à la v0.7.294 (échecs de référence : Studio 15, Bridge 5).
## Limites connues
- **Le code Dart n'a pas été compilé ni exécuté** (pas de SDK) : à tester sur une application générée.
- Propriétés get/set : seulement dans Core (pas dans le code des composants). Interfaces à méthodes par défaut : non faites.
- Le code des composants n'a pas de récursion de méthodes (garde-fou de 10 appels imbriqués) ; `$obj.champ` s'écrit avec `$` (y compris pour les champs statiques : `$Classe.champ`).
- Une classe de l'interface appelant une méthode redéfinie dans une classe d'un composant ne voit pas cette sous-classe (tables de classes séparées).
- Génération de code Dart pour Core (`.bks`) : l'exécution des classes se fait par l'interpréteur (JS) ; pas de nouveau générateur.
