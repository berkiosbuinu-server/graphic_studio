# BERKIOS GRAPHIC v0.7.28 — Composants multi-sélection

## Inclus

- **CheckboxGroup** : cases à cocher multiples avec état sélectionné et écriture dans la liaison de données.
- **Searchable Select** : saisie de recherche, filtrage des options et écriture de la sélection.
- **Tags / Chips** : sélection multiple par étiquettes et conservation des valeurs comme liste JSON dans le modèle.
- Les options par défaut sont initialisées lors de l’ajout depuis la bibliothèque.

## Vérification

Les tests Bridge vérifient le code Flutter généré et la structure du Dart. Cela ne remplace pas une compilation Flutter ni un essai tactile réel sur Windows/Android. Les champs de modèle de type chaîne peuvent sérialiser les valeurs multiples sous forme de liste JSON au niveau du payload ; les champs doivent être configurés de manière cohérente dans le modèle de données.
