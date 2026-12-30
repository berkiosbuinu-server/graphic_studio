# BERKIOS GRAPHIC v0.7.59 — Fonctions génériques

## Nouveautés

- Déclaration de fonctions génériques avec `fn identite<T>(valeur: T) -> T`.
- Paramètres génériques utilisés dans les paramètres et les types de retour.
- Inférence des paramètres de type depuis les arguments, y compris les types composés tels que `List<T>`.
- Vérification de cohérence quand un paramètre générique est utilisé plusieurs fois.
- Exécution des fonctions génériques par l'interpréteur BERKIOS Core.
- Exemple français dans `compiler/examples/core/generiques/fonctions-fr.bks`.

## Vérification

Dans `compiler/` :

```bash
node --experimental-strip-types --test tests/*.test.mjs
```

Résultat de cette version : 81 tests réussis.

## Limites actuelles

La syntaxe d'arguments de type explicites à l'appel, les contraintes génériques (`T implements Interface`) et la spécialisation générique restent à développer. L'inférence actuelle est conçue pour les paramètres directs et les types composés courants.
