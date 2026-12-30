# BERKIOS GRAPHIC v0.7.100 — échappements du runtime Dart et aperçu séparé par projet

Base : v0.7.99. Deux corrections rapides issues des limites de la bibliothèque `fichiers`.

## 1. Retour à la ligne : le runtime Dart décode enfin `\n`, `\r` et `\t`
- Depuis la v0.7.96, le **Studio** décode `\n`, `\r` et `\t` dans les textes entre guillemets (`tokenizeLine`). Le **runtime Dart** des applications générées (`_tokenizeLine`) ne le faisait pas : il écrivait la lettre `n`. Un script `set "$t" "a\nb"` donnait donc deux lignes dans l'aperçu et `anb` dans l'application.
- Le tokenizer Dart applique maintenant exactement la règle du Studio : `\n` `\r` `\t` → caractères de contrôle, `\x` → `x` pour tout autre caractère, `\\` → `\`. Il n'existe qu'un seul tokenizer Dart (corps de macro de bibliothèque, entête de touche, ligne de script) : tout est couvert.
- Contrat partagé : `conformance/escapes.json` (9 cas). `studio/tests/script-escapes.test.ts` exécute ces cas dans le Studio et vérifie le code du tokenizer Dart.
- **Pas de nouveau jeton** : un jeton `{saut-de-ligne}` avait été envisagé, mais `\n` existe déjà et fait le même travail ; ajouter un second mécanisme n'aurait fait que doubler la surface à maintenir et à documenter.
- **À faire** : régénérez vos applications avec ce Bridge. Une application générée avant la v0.7.100 garde l'ancien comportement.

## 2. Aperçu : mémorisation séparée par projet
- Les commandes `stocker`, `lire` et `oublier` partageaient les mêmes clés (`berkios.script.store.v1:`) pour **tous** les projets ouverts dans le même navigateur. La portée est maintenant le **projet** : son identifiant de bibliothèque s'il est enregistré, sinon son nom (`studio/src/model/script-store.ts`, préfixe `berkios.script.store.v2:`). Seuls trois appels de `studio/src/main.ts` changent.
- Un renommage ne change pas la portée d'un projet enregistré.
- **À savoir** : (a) un projet jamais enregistré garde ses valeurs sous son **nom** ; au premier enregistrement il reçoit un identifiant, donc **une nouvelle portée** (les valeurs d'essai d'avant l'enregistrement ne sont plus visibles). (b) Les anciennes valeurs partagées (`…v1:`) ne sont **plus relues** ni effacées ; elles restent dans le navigateur. (c) Les variables `$nom` (v0.7.96) gardent leur règle : tous les projets non enregistrés partagent la portée `__unsaved_project__`. Les applications Flutter générées ne sont pas concernées : leur mémoire est déjà propre à l'application.

## Bibliothèque `fichiers` 1.1.0 (28 commandes)
- Nouvelle commande `fichier-ajouter-ligne` (`append-line`) : ajoute le texte sur une nouvelle ligne. Elle vérifie que `\n` est décodé (`set "$fsnl" "\n"` puis `verifier "$fsnl" != "n"`) et s'arrête avec un message clair sinon, sans rien écrire.
- `fichier-ajouter` est inchangée (séparateur facultatif) ; son résumé renvoie vers la nouvelle commande.
- Documentation de référence ajoutée : `libraries-repo/docs/fichiers.md` ; tableau de `libraries-repo/README.md` et de `docs/LIBRARIES.md` complété (`pdfreader`, `fichiers`).

## Mise en cohérence
`scripts/check-consistency.mjs` signalait 8 écarts dans la v0.7.99 : `VERSION.txt` (0.7.91), titre et note du README (0.7.80), titre du README du Bridge (0.7.33 pour un paquet en 0.7.37), titre du README du backend (la règle accepte maintenant « Backend comptes et abonnements BERKIOS »), bannière du Studio (0.7.82), manifest Office (0.7.80) ; le verrou `studio/package-lock.json` (0.7.98) est aligné. Tous sont corrigés.

## Tests
- `studio/tests/script-escapes.test.ts` (11), `studio/tests/script-store.test.ts` (6).
- `studio/tests/library-fichiers.test.ts` : 17 tests (dont `fichier-ajouter-ligne` et sa garde de version).

## Limites
- Le Dart n'a pas été compilé ici : la correction de `_tokenizeLine` est de quelques lignes, mais lancez `flutter analyze` sur une application générée et essayez `message "a\nb"`.
- Le typecheck et le build complets de `main.ts` n'ont pas été exécutés (dépendances non installées) ; son analyse syntaxique est valide.
- Ces corrections ne changent pas : les vrais dossiers sur disque, la lecture de fichiers existants, l'interdiction d'une commande de bibliothèque après `si` ou dans une boucle (`repeter`, `pendant-que`, `pour-chaque`).
