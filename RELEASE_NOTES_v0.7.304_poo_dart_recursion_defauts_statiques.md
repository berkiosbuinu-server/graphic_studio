# v0.7.304 — POO : port Dart, récursion, méthodes par défaut, propriétés statiques et d'interface, Core

Cette version reprend les « limites » de la v0.7.303.

## 1. Code des composants (Studio)
- **Récursion** : fonctions et méthodes peuvent s'appeler elles-mêmes (directement ou non). L'ancien refus à l'analyse disparaît. Garde-fous à l'exécution : 100 appels imbriqués maximum (au lieu de 10) et 20 000 appels par exécution d'événement. En récursion, déclarez les variables de travail avec `local`, sinon les appels imbriqués écrasent celles de l'appelant.
- **Méthodes par défaut d'interface** : dans une `interface`, `methode nom` sans corps reste une signature à implémenter ; avec un corps, c'est une méthode par défaut. Priorité : la classe, puis ses parents, puis les interfaces (ordre : interfaces de la classe, puis de ses parents, puis celles qu'elles étendent). Un défaut peut appeler les méthodes de l'interface par `$self`. La redéfinition doit garder le même nombre de paramètres.
- **Propriétés d'interface** : `propriete nom [lire] [ecrire]` exige que la classe concrète ait un champ ou une propriété de ce nom, avec les accesseurs demandés (un champ convient toujours). `propriete nom` seul exige la lecture.
- **Propriétés statiques** : `statique propriete total` avec `lire` / `ecrire` ; accès par la classe (`$Compteur.total`), hérité par les classes filles, privé/protégé possibles.

## 2. Port Dart (`bridge/runtime/berkios_script.dart`)
Interfaces, `implemente`, propriétés (dont statiques et d'interface), `est`, `nomclasse`, méthodes par défaut, récursion et garde-fous sont portés.
**Non compilé** : il n'y a pas de SDK Dart dans l'environnement de travail. Contrôles faits : équilibre des accolades, relecture du diff, et `bridge/tests/script-poo-dart.test.mjs` (présence des éléments, mêmes messages que le Studio, et les expressions régulières Dart extraites du fichier puis exécutées sur des exemples). Faites un `dart analyze` / `flutter test` avant diffusion.
**Différence de mise en œuvre** : le Studio appelle les accesseurs pendant la lecture d'une variable, ce qui est synchrone. Le Dart est asynchrone. `lire` est donc appelé juste avant chaque instruction qui cite `$objet.propriete`, et `ecrire` juste après l'instruction qui l'affecte. Conséquence : dans une même instruction, une propriété écrite n'est pas relue avec sa nouvelle valeur. Une instruction par ligne suffit presque toujours.

## 3. Compilateur Core (`.bks`)
- Interfaces : `fn nom() -> Type` avec un corps = méthode par défaut (vérifiée en type, `self` typé par l'interface). Les classes peuvent l'omettre ou la redéfinir ; la classe et ses parents l'emportent.
- Propriétés statiques : `static property total: Int` + `get` / `set(v)`, lues et écrites par `Classe.total`, avec contrôle de type, lecture seule et visibilité.
- `abstract property` reste refusé.
- Exemple : `compiler/examples/core/objet/interfaces-defaut-fr.bks`.

## 4. Format `.bk`
Inchangé, volontairement : un `.bk` décrit des écrans (composants, propriétés, liaisons) et ne contient ni classes ni logique. La POO vit dans le code des composants et dans les `.bks`.

## Vérification
- Studio : 1346 tests, 1336 réussis ; les 10 échecs sont ceux d'avant. `tsc --noEmit` sans erreur dans les fichiers modifiés.
- Compiler : 222 / 222.
- Bridge : 315 tests, 310 réussis ; les 5 échecs existaient déjà. Les 2 tests de parité Dart échouent bien avec l'ancien fichier Dart, ce qui confirme qu'ils testent le port.

## Limites restantes
- Dart non compilé (voir plus haut).
- Quand deux interfaces fournissent le même défaut et que la classe ne le redéfinit pas, aucun conflit n'est signalé : la première gagne.
- Les accesseurs ne peuvent pas attendre une opération asynchrone (requête, pause) dans le Studio.

## Fichiers modifiés
`studio/src/model/component-script.ts`, `studio/tests/component-script.test.ts`, `studio/tests/component-script-poo3.test.ts` (nouveau), `bridge/runtime/berkios_script.dart`, `bridge/tests/script-poo-dart.test.mjs` (nouveau), `bridge/tests/script-runtime.test.mjs`, `compiler/src/core-language.mjs`, `compiler/tests/core-oop.test.mjs`, `compiler/examples/core/objet/interfaces-defaut-fr.bks` (nouveau), `examples/code-composants/18-…txt` (nouveau), `examples/code-composants/README.md`.
