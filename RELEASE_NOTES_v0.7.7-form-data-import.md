# BERKIOS GRAPHIC v0.7.7 — Import de données de formulaire

## Nouveautés
- Import JSON : applique automatiquement les propriétés `fields` (format d’export BERKIOS) ou les propriétés d’un objet JSON aux composants portant le même nom interne.
- Import CSV : associe les colonnes aux noms des composants ; prend aussi en charge le format d’export BERKIOS `Champ;Valeur`. Les guillemets CSV et guillemets doublés sont interprétés.
- Les types de champs booléens (cases à cocher et interrupteurs) et les champs de sélection sont pris en compte.
- Les fichiers texte non reconnus comme données structurées continuent d’être chargés dans la cible configurée.
- Les règles de validation des champs sont réévaluées après import et les champs invalides sont signalés.
- Le chargement fonctionne dans Electron (sélecteur natif) et dans le navigateur (sélecteur de fichier).

## Vérification
- Tests Studio : à exécuter avec `npm test` depuis `studio`.
- Le contrôle TypeScript dépend de l’installation complète des dépendances npm.
- Essai manuel Windows/Electron encore nécessaire avant diffusion stable.
