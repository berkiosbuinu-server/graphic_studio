# Berkios v0.7.192 — Sécurité applicative avancée et `naviguer-vers`

## Sécurité applicative avancée (Bridge)
- 21 nouvelles commandes système : `chiffrer-symetrique`, `dechiffrer-symetrique`, `signer-donnee`, `verifier-signature`, `cle-signature-generer`, `certificat-verifier`, `secret-lire`, `secret-ecrire`, `jeton-generer`, `jeton-verifier`, `jeton-renouveler`, `session-creer`, `session-detruire`, `session-verifier`, `csrf-generer`, `csrf-verifier`, `limiter-tentatives`, `verrouiller-compte`, `role-verifier`, `audit-securite`, `masquer-donnee`. (`permission-verifier` existait déjà.)
- Registre : 216 commandes (195 → 216), catalogue du compilateur resynchronisé, nouvelles permissions `security.crypto`, `security.vault`, `security.session`, `security.audit`.
- Le verrouillage de compte s'applique aussi aux commandes Passo `passo-authentifier` et `passo-mot-de-passe-changer`.
- Documentation : `docs/securite-avancee.md` (limites, état en mémoire, gestion de la clé du coffre).
- Tests : `bridge/tests/security-advanced.test.mjs` (12 tests, dont épinglage TLS contre un serveur local et audit falsifié).

## `naviguer-vers` dans l'interpréteur Dart
- Le test `script-runtime` échouait : les 25 commandes « Interface avancée » du Studio n'avaient aucun `case` dans `berkios_script.dart`.
- Ajout de `BerkiosScriptHost.uiCommand` et d'un dispatch commun (arguments interpolés, nombre minimal d'arguments, `parametre-route` écrit dans sa cible).
- L'hôte Flutter généré implémente réellement `naviguer-vers`, `naviguer-retour`, `dialogue-ouvrir`, `dialogue-fermer` et `toast`. `parametre-route` renvoie une valeur vide. Les 19 autres lèvent une erreur explicite « non prise en charge par cette application générée » au lieu d'échouer silencieusement.

## Non validé
Le code Dart (interpréteur et hôte généré) n'a **pas été compilé** : aucun SDK Dart/Flutter dans l'environnement de préparation. Seuls les tests de structure et de synchronisation passent. Les nouvelles commandes de sécurité sont disponibles via le Bridge, pas dans les applications Flutter générées ni comme mots-clés du langage de script du Studio.
