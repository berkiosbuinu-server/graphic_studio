# BERKIOS GRAPHIC v0.7.52 — BERKIOS Core multilingue élargi

## Objectif
Faire progresser le langage de programmation BERKIOS afin que le développeur écrive les mots-clés, les types et les opérations dans la langue définie par le projet, au lieu de devoir apprendre la syntaxe anglaise.

## Ajouts
- Exemples de programme complet en français, anglais, espagnol et swahili.
- Prise en charge de la boucle conditionnelle `while`, `tant que`, `mientras` et `wakati`.
- Alias de fonctions mathématiques localisés : `multiplier` / `multiply` / `multiplicar` / `kuzidisha`, `diviser` / `divide` / `dividir` / `gawanya`, ainsi que les variantes d'addition et de soustraction.
- Alias supplémentaires de types de données courants.
- Tests couvrant fonctions, types, variables, calculs, listes, conditions, boucles et gestion d'erreurs dans les quatre langues.
- Version du paquet du compilateur portée à 0.7.33.

## Compatibilité
Les syntaxes anglaises historiques et les programmes BERKIOS Core existants restent acceptés. La langue du projet peut être transmise à `parseCore` ou définie via `codeLanguage` dans le fichier projet.

## Limites connues
Cette livraison étend BERKIOS Core mais ne prétend pas encore offrir toutes les fonctions d'un langage généraliste mature. Les modules importables, les génériques avancés, les interfaces/classes, les opérations asynchrones, les E/S fichiers réseau natives, le débogueur et la prise en charge complète de la syntaxe localisée dans chaque sous-système restent des étapes distinctes. Les noms de variables, fonctions, champs et identifiants de composants restent ceux choisis par le développeur et ne sont pas automatiquement traduits.
