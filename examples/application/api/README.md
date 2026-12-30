# Application API — Client HTTP avec Requeto

`requeto-client-api.berkios.json` est un client d'API HTTP **GET** construit avec la bibliothèque `requeto` (embarquée dans le projet : rien à installer). Il interroge par défaut l'API publique de démonstration JSONPlaceholder (sans clé).

## Ce que montre l'exemple
- **Adresse composée** : base + chemin (`joindre-url`, commande intégrée) puis paramètre facultatif (`parametre-url` : ignoré si nom ou valeur est vide, sinon encodé).
- **Envoi direct** (`obtenir`) ou **avec cache de 30 s** (`obtenir-cache`) ; l'état indique l'âge de la réponse mémorisée (`age-cache`, 0 = requête à l'instant) ; **Oublier le cache** (`vider-cache`) force une nouvelle requête.
- **Lecture d'un champ JSON** avec valeur par défaut (`champ-ou`) : `title`, `0.title`, `address.city`… Un champ absent ou une réponse qui n'est pas du JSON donne « champ absent » sans interrompre le script ; une valeur `false` est conservée.
- Type (objet / tableau JSON / texte), taille et aperçu de la réponse.
- Quatre raccourcis : un article, les articles de l'utilisateur 1 (`posts?userId=1`), un utilisateur, une tâche.

## Utilisation
- **Studio** : ouvrir le fichier, passer en aperçu, cliquer sur un raccourci puis sur « Envoyer ». Internet est requis et l'API appelée doit autoriser CORS (JSONPlaceholder le fait).
- **Application Flutter** : générer via le Bridge ; la bibliothèque demande les permissions `reseau` et `stockage`.

## Limites
GET uniquement : `requete` ne gère ni en-têtes, ni corps, ni code HTTP. Une erreur réseau interrompt le script (le libellé d'état reste sur « ⏳ ») ; une adresse invalide est détectée avant l'envoi et affichée dans l'état. Voir `libraries-repo/docs/requeto.md`.

## Vérification
`studio/tests/example-requeto-api.test.ts` analyse chaque script et exécute les boutons sur le vrai moteur avec un réseau simulé. Aucun appel à JSONPlaceholder n'a été fait pendant le développement : l'affichage réel dans l'aperçu n'a pas été vérifié visuellement.

## Régénérer l'exemple
```
node scripts/build-requeto-example.mjs
```
