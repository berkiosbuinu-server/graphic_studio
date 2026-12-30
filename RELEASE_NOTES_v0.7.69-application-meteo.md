# BERKIOS GRAPHIC v0.7.69 — Application météo (requêtes HTTP dans BERKIOS CODE)

## BERKIOS CODE
- `requete` / `http` / `fetch "URL" "$cible"` : GET HTTP(S), délai 10 s. Une commande asynchrone suspend la suite du script jusqu'à la réponse ; en cas d'échec, message d'erreur avec le numéro de ligne.
- `extraire` / `json "$source" "chemin" "$cible"` : lecture dans une réponse JSON (`a.b.0.c`).
- `associer` / `map "$valeur" "$cible" "table"` : correspondance par valeurs, listes et plages (`0:…|1,2:…|51-57:…|*:…`).
- `{composant:url}` : valeur encodée pour une adresse web.
- Touche Entrée dans un champ de saisie : déclenche `quand touche entree` (les autres touches restent ignorées pendant la saisie).

## Exemple : `examples/application-meteo.berkios.json`
Champ ville + « Rechercher » (clic ou Entrée), boutons Lagos / Kinshasa / Paris / Nairobi / New York, température, description avec icône, ressenti, humidité, vent et prévisions sur 4 jours. API : Open-Meteo (géocodage + prévisions), gratuite, sans clé.

## Tests
`component-script.test.ts` : 14 tests. Vérifié dans Chromium **avec de fausses réponses Open-Meteo** (le poste de développement n'avait pas accès à Internet) : chargement, bouton de ville, ville introuvable, Entrée, panne réseau.

## Limites
Internet requis ; non testé contre l'API réelle depuis cet environnement. Aperçu du Studio uniquement. Les 7 échecs préexistants (v0.7.65) sont inchangés.
