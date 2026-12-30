# BERKIOS Graphic Studio 0.7.336 — sorties Python vers l'interface

## Comportement de `print()`

Le moteur Python expose maintenant la sortie de `print()` dans l'application BERKIOS :

- `print("Bonjour")` : affiche un message visible (notification BERKIOS).
- `print("Calcul terminé", target="result")` : écrit le texte dans le composant `result`.
- `print("Détails", component="details")` et `print("Détails", to="details")` sont des alias de destination.
- Plusieurs sorties conservent leur ordre et leurs retours à la ligne ; les `print()` successifs dirigés vers le même composant sont concaténés avant sa mise à jour.
- `$python_sortie`, `$python_erreur` et `$python_ok` restent disponibles pour les scripts BERKIOS existants.
- `message` reste une commande BERKIOS indépendante.

La sortie ciblée passe par le mécanisme `set` du moteur : elle fonctionne avec les composants textuels que l'hôte sait mettre à jour (labels, boutons, champs et composants avec texte). Un panneau/conteneur n'affiche le texte que si son rendu expose une zone textuelle.

## Intégration

- Bridge Desktop : wrapper d'exécution Python avec capture des sorties dirigées.
- Studio : affichage automatique de stdout et routage vers les composants ciblés.
- Flutter : interpréteur BERKIOS Dart relaie stdout et les sorties ciblées vers l'hôte.
- Android/Chaquopy et Web/Pyodide : wrappers alignés sur le même contrat.

## Exemple

```python
print("Moyenne :", 21)
print("Racine :", 12, target="result")
```

La première ligne affiche un message. La seconde met à jour le composant `result`.

## Validation

- Tests ciblés du parseur/interpréteur Studio.
- Tests Bridge d'exécution Python et de routage des sorties.
- Vérification de syntaxe des scripts JavaScript et Python des adaptateurs.
- Les builds Android, iOS, Web et Flutter natifs doivent encore être exécutés dans un environnement avec les SDK correspondants.
