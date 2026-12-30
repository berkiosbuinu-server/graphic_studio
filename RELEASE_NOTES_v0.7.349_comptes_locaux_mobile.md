# v0.7.349 — Comptes locaux sur mobile (A4)

- Nouveau `runtime_flutter/lib/passo_local_runtime.dart` : PBKDF2-HMAC-SHA256 salé (format Passo/2 identique au Bridge, calcul dans un Isolate),
  comptes, sessions révoquables, verrouillage réglable, `session-*`, `limiter-tentatives`.
- `BerkiosDataCommandRuntime.execute` route les 13 commandes ; l'application générée les branche sur sa base SQLite (dépendance `crypto`).
- Réglages par la clé de projet `localAccounts` : maxAttempts, windowSeconds, lockSeconds, sessionSeconds, iterations (voir libraries-repo/passo/COMMANDES.md).
- Registre : `passo-*`, `session-*`, `limiter-tentatives` ouvertes à desktop (Windows), server, android, ios.
- Test : `bridge/tests/passo-local-dart.test.mjs` (boucle PBKDF2 identique à node:crypto, tables identiques au Bridge, génération).
- Limite : code Dart non compilé ici (pas de SDK) ; lancer `flutter analyze` et un test sur appareil.
