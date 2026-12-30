# BERKIOS GRAPHIC v0.7.144 — Feuilles Excel dans le Studio

## Nouveautés
- Ajout de **Fichier → Feuilles importées / données Excel** pour consulter et modifier les données d'un classeur converti.
- Grille autonome avec sélecteur de feuille, édition directe des cellules et recalcul à la demande.
- Recalcul Studio local pour les références de cellules, opérations arithmétiques simples et fonctions courantes `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA`, `ABS`, `ROUND` et `IF`.
- Mise à jour des tables extraites et conservation des données dans le projet `.berkios.json`.
- Après importation depuis la version desktop, le projet est basculé en mode autonome et la grille s'ouvre automatiquement.
- Le schéma Studio conserve désormais `excelTables` lors de l'ouverture/sauvegarde d'un projet.

## Validation
- `npx tsc --noEmit` : réussi.
- Tests Studio : 843 réussis.
- Tests Excel Engine : 6 réussis.
- `npm run build` : TypeScript passe, mais la génération Vite n'a pas pu être exécutée car le binaire `vite` n'est pas présent dans l'environnement courant. Installer les dépendances Studio avant le build complet.

## Limites connues
- La grille est limitée à 30 colonnes et 200 lignes affichées à la fois pour préserver les performances ; les autres données restent dans le projet.
- Le recalcul intégré au Studio couvre un sous-ensemble de formules. Les fonctions non prises en charge sont signalées ; la compatibilité Excel complète n'est pas garantie.
- Les macros VBA ne sont pas exécutées par cette grille.
- L'import des fichiers `.xlsx`, `.xlsm` et `.xls` demeure disponible via le sélecteur natif de la version desktop. Le runtime après conversion ne nécessite pas Excel.
