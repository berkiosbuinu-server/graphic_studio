# BERKIOS GRAPHIC v0.6.68 — BERKIOS Core multilingue (préversion)

## Changements

- Étend la syntaxe typée de BERKIOS Core aux formes de mots-clés français, anglais, espagnols et swahilis.
- Ajoute les alias de types `Entero`, `Lista`, `Número`, `Orodha`, `Desimali`, `Nambari`, etc., normalisés vers les types internes du compilateur.
- Ajoute des alias de fonctions natives pour la somme (`sum`, `somme`, `suma`, `jumlisha`) et la longueur (`len`, `longueur`, `longitud`, `urefu`).
- Reconnaît les points d'entrée localisés `principal`, `principale` et `kuu` en plus de `main`.
- Accepte les conversions numériques compatibles entre `Int`, `Float` et `Decimal`, y compris les listes numériques.
- Ajoute un test d'équivalence qui compile, vérifie et exécute le calcul de moyenne dans les quatre syntaxes.

## Vérification

- Suite complète : 60 tests réussis, 0 échec dans l'environnement de développement utilisé.

## Limites connues

- Cette version fournit les principales formes syntaxiques localisées, mais n'impose pas encore strictement la langue configurée par projet dans BERKIOS Core.
- Les diagnostics de BERKIOS Core ne sont pas encore traduits systématiquement.
- Les lexiques et types swahilis constituent une première proposition à valider avec des développeurs parlant couramment le kiswahili.
- Les génériques complets, `Option`, `Result`, fonctions de première classe, contrats avancés et concurrence sûre restent à implémenter.
