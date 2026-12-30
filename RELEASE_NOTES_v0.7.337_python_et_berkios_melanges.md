# v0.7.337 — Python et BERKIOS mélangés partout, sans « python: »

Le code Python s'écrit directement parmi les commandes BERKIOS (code de composant, d'interface, fonctions, minuteries, touches) :

```
quand clic:
    import pandas as pd                      # Python
    $fichier = "ventes.csv"                  # BERKIOS
    df = pd.read_csv($fichier)               # Python — $fichier est remplacé par sa valeur
    total = df["montant"].sum()              # Python — « total » devient aussi $total
    message "Total : {$total}"               # BERKIOS
    berkios_set("$etat", "terminé")          # Python écrit une variable ou un composant BERKIOS
```

## Fonctionnement
- **Détection automatique** (`studio/src/model/python-inline.ts`) : import / from, def, class, for, while, if/elif/else/try/except/with terminés par « : »,
  décorateurs, appels `f(...)` / `obj.m(...)`, affectations avec indice, attribut, tuple, `+=`, ou valeur typiquement Python
  (appel, liste, dictionnaire, None, True/False, f-string, lambda). Les blocs indentés et les appels sur plusieurs lignes restent entiers.
- **Les commandes BERKIOS ne changent pas** : `$x = 3`, `x = 4`, `message …`, `message.info("…")`, `set …`, `si … alors …`.
  Une ligne ambiguë (`x = 4`) reste du BERKIOS, sauf si `x` est déjà une variable Python ou si la ligne suit du Python.
- **Variables Python partagées** entre segments d'une même exécution (session du Bridge) : imports, fonctions, classes et variables
  picklables (DataFrame, images, listes…) passent d'un segment au suivant.
- **BERKIOS → Python** : `$nom` est remplacé par un littéral sûr (nombre, texte, booléen), aussi dans `f"{$nom}"` ; jamais dans une chaîne ni un commentaire.
- **Python → BERKIOS** : les variables simples (texte, nombre, booléen) créées ou modifiées deviennent `$nom` ; `berkios_set("$x", v)` écrit explicitement ;
  `print(..., target="id")` reste disponible.
- L'ancien bloc `python:` fonctionne toujours (sans export automatique des variables, comportement inchangé).
- Le plan de build Python reconnaît les `import` écrits sans `python:`.

## Fichiers
`studio/src/model/python-inline.ts` (nouveau) · `studio/src/model/component-script.ts` · `studio/src/main.ts` (session) ·
`bridge/python-engine.mjs` (sessions) · `bridge/server.mjs` · `bridge/python-build.mjs` ·
tests : `studio/tests/python-inline.test.ts` (8, avec le vrai Python) · `bridge/tests/python-engine.test.mjs` (+1).

## Limites
- Aperçu du Studio et Bridge : complet. **Applications générées (runtime Dart)** : l'analyseur Dart (`bridge/runtime/berkios_script.dart`) n'est pas encore porté ;
  elles continuent d'exiger `python:` et n'ont pas de variables partagées entre segments.
- Les objets non picklables (connexions, fichiers ouverts) ne passent pas d'un segment au suivant.
- Pas encore de coloration syntaxique Python dans l'éditeur de code des composants.
