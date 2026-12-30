# BERKIOS GRAPHIC 0.7.206 — Conditions visuelles

## Nouveautés
- L’inspecteur permet d’activer une condition avant l’exécution d’une action.
- La condition choisit un composant source, un opérateur (égal, différent, contient, supérieur, supérieur ou égal, inférieur, inférieur ou égal, vrai/non vide, vide) et une valeur de comparaison.
- Les actions visuelles permettent de définir la valeur d’un composant, ou de l’augmenter/diminuer avec un pas numérique.
- Les actions conditionnelles sont enregistrées dans le même modèle `when` déjà interprété par le moteur d’événements.
- L’éditeur JSON avancé reste disponible pour préserver la compatibilité des projets existants.

## Validation
Tests ciblés du moteur d’événements exécutés avec Node.js. La compilation complète Studio doit être vérifiée dans un environnement où les dépendances npm sont installées.
