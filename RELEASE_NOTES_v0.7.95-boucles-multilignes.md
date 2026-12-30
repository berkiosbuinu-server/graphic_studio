# BERKIOS GRAPHIC v0.7.95 — Boucles multilignes : préparation et exemples

## Contenu de cette archive
- Base du projet issue de BERKIOS GRAPHIC v0.7.94.
- Exemples pédagogiques supplémentaires pour les boucles imbriquées, `pour-chaque`, `pendant-que` et `pour-que`.
- Spécification de comportement et cas de test pour la prochaine intégration du parseur multiligne.

## Important — état réel
Cette archive est une version de travail basée sur v0.7.94. Elle ajoute la documentation et les exemples de référence, mais **ne prétend pas que les blocs multilignes sont déjà exécutables dans le runtime des composants visuels**. La v0.7.94 documente encore les boucles de composants en syntaxe une ligne avec `alors`. Les exemples `.bk` du compilateur peuvent utiliser des blocs indentés, mais cela ne prouve pas l'intégration du même parseur à l'éditeur des composants.

## Syntaxe cible
```text
quand clic
  définir compteur comme 0
  pendant-que compteur est inférieur à 5
    définir compteur comme compteur + 1
    afficher compteur
  afficher "Terminé"

pour-chaque produit dans ["Cahier", "Stylo", "Sac"]
  afficher "Produit : " et produit

pour-que condition est vraie
  traiter élément
```

`pour-que` est ici une syntaxe cible documentée, pas une commande garantie dans l'interpréteur actuel. Le parseur doit définir clairement sa condition d'arrêt et limiter les itérations pour éviter les boucles infinies.

## Cas de validation à exécuter lors de l'intégration
1. Boucle comptée avec zéro, une et plusieurs itérations.
2. `pendant-que` dont la condition devient fausse.
3. `pour-chaque` sur liste vide, liste de chaînes et liste de nombres.
4. Boucles imbriquées avec portée des variables.
5. Erreur de syntaxe avec numéro de ligne et indentation incorrecte.
6. Arrêt de sécurité pour une boucle infinie.
7. Exécution via un événement de composant dans le Studio et dans une application générée.

## Vérification
Aucun résultat de tests ou build nouveau n'est revendiqué par cette archive. Exécuter les tests du Studio et du compilateur, puis un build de production dans un environnement où les dépendances sont installées.
