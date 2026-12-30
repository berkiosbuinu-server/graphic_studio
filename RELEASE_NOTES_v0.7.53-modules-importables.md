# BERKIOS GRAPHIC v0.7.53 — Modules importables dans BERKIOS Core

## Nouveautés
- Ajout des imports locaux de fichiers `.bks` pour réutiliser fonctions et types déclarés dans d'autres fichiers.
- Syntaxe localisée : `import` (anglais), `importer` (français), `importar` (espagnol), `agiza` (swahili).
- Résolution des chemins relatifs à partir du fichier qui contient l'import.
- Détection des modules introuvables et des cycles d'import avec diagnostics explicites.
- Les fonctions et types importés participent à la vérification statique et peuvent être appelés depuis le programme principal.
- Ajout d'un exemple complet de calcul de remise séparé en deux fichiers.

## Exemple
```text
module "Application de vente"
importer "maths-fr.bks"

fonction principale() -> Entier
  soit remise = calculer_remise(125, 15)
  afficher remise
  retourner 0
```

## Vérifications
- Suite complète : 66 tests réussis, 0 échec.
- Exemple multi-fichier exécuté par la CLI : remise `18.75`, total `106.25`.

## Limites
- Les imports sont locaux et chargent le module entier ; les imports sélectifs, les alias de modules, les paquets versionnés et la gestion de dépendances externes ne sont pas encore pris en charge.
- Les identifiants importés partagent actuellement l'espace global des fonctions/types ; les espaces de noms qualifiés seront ajoutés ultérieurement.
