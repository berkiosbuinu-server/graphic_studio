# BERKIOS GRAPHIC v0.5.31

## BERKIOS CODE — applications en ligne de commande

Le langage sait maintenant décrire des outils en ligne de commande, en français comme en anglais.

```
commande saluer
  argument nom : texte, obligatoire
  option répétitions : nombre entier, par défaut 1
  action
    répéter répétitions fois
      afficher "Bonjour " et nom
```

- **`berkios lancer outil.bk saluer Alice --répétitions 2`** exécute l'application directement.
- **`berkios exporter outil.bk -o outil.mjs`** crée un script Node.js autonome (Node 18+), qui ne dépend ni de BERKIOS ni d'aucun paquet.
- **`berkios nouveau outil.bk --type commande`** crée un fichier de départ dans votre langue.
- Aide automatique (`--aide`/`--help`), validation des arguments et options, codes de sortie 0 (succès), 1 (erreur d'exécution), 2 (mauvaise utilisation), ou celui demandé par `arrêter avec le code`.
- Contrôles à la compilation : variables inconnues avec suggestion, arguments non modifiables, valeurs par défaut incohérentes, `sinon` isolé, doublons, mélange commande/interface.
- Un fichier = toujours une seule langue : un mot-clé de l'autre langue dans une action est refusé.

## Autres changements

- `berkios traduire` contrôle que le texte traduit se relit dans la langue cible et redonne exactement le même programme ; sinon il refuse (ex. : un argument nommé `a` devient un mot vide en anglais).
- Correctifs du moteur : mots-clés de plus de quatre mots (« est supérieur ou égal à ») et mots vides en fin de mot-clé (« est différent de »).

## Limites

- Pas d'exécutable natif (`.exe`) ni de code Dart : l'application s'exécute avec l'interpréteur de BERKIOS ou comme script Node.js exporté.
- Pas encore de lecture/écriture de fichiers, de saisie au clavier, d'appels réseau, de listes, de fonctions ni de boucle « tant que ».
- `règle` reste « pas encore pris en charge ».

## Validation

- Tests automatisés : compilateur 49/49, Bridge 9/9, Studio 86/86.
- Le script exporté est testé en le lançant réellement avec Node (codes de sortie compris).
- **Non validé :** exécution sous Windows (chemins et terminal), `flutter analyze`/`flutter build`.
