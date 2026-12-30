# BERKIOS CODE / Core — contrat d’intégration avec BERKIOS GRAPHIC

## État intégré dans v0.7.105

- Le dossier `compiler/` est aligné sur BERKIOS CODE v0.8.0.
- Le compilateur `.bk` produit des projets BERKIOS GRAPHIC au schéma 1.2.
- BERKIOS Core (`.bks`) dispose de ses commandes de validation/exécution.
- `berkios apercu` fournit un aperçu local navigateur avec rechargement.
- Le terrain de jeu `compiler/web/` prend en charge les exemples CLI, Core et les interfaces déclaratives.
- L’accueil du Studio propose un accès à `https://dev.berkios.online` et explique le rôle du Bridge pour le desktop.

## Point important : ce qui reste à faire pour suivre toutes les bibliothèques

La version v0.8.0 du compilateur déclaratif connaît encore un ensemble limité de composants de base. Elle n’interroge pas automatiquement le catalogue de composants du Studio ni son registre de bibliothèques. L’intégration des nouvelles bibliothèques sans modifier le cœur du compilateur doit donc être réalisée par une étape dédiée, et ne doit pas être présentée comme déjà terminée.

## Architecture cible recommandée

1. **Contrat de composant versionné** : chaque composant expose un identifiant stable, un schéma de propriétés, ses événements/actions, ses capacités de cible et sa version minimale du runtime.
2. **Registre de bibliothèques** : chaque bibliothèque déclare son identifiant, sa version, ses composants, ses dépendances et ses adaptateurs par cible. Le Studio, le compilateur et le Bridge lisent le même manifeste.
3. **Résolution des imports** : BERKIOS CODE accepte une déclaration d’import de bibliothèque avec contrainte de version. La compilation résout le manifeste installé et vérifie les propriétés/événements sans coder les composants un par un dans `compile.mjs`.
4. **Sortie compatible** : le compilateur émet les identifiants de composants et les métadonnées de dépendances dans le projet JSON, sans embarquer les implémentations de la bibliothèque.
5. **Validation par cible** : le Bridge vérifie que chaque bibliothèque dispose d’un adaptateur compatible avec la cible (web, Flutter, desktop natif) avant de générer.
6. **Rétrocompatibilité** : le compilateur maintient la compatibilité avec les versions de schéma déclarées. Une nouvelle bibliothèque ne doit pas forcer la mise à jour du Studio si le contrat et le runtime installés la prennent en charge.
7. **Tests de contrat** : ajouter des tests communs couvrant le manifeste, les propriétés obligatoires, les événements, les dépendances manquantes et les cibles non prises en charge.

## Principe de séparation

- **BERKIOS CODE / Core** : syntaxe, analyse, types, diagnostics, compilation et exécution des programmes.
- **Bibliothèques** : composants et fonctions livrés indépendamment, avec manifeste/version.
- **Studio** : édition visuelle, import/export du projet et expérience de développement.
- **Bridge** : génération et exécution adaptées à chaque plateforme.

Le lien de l’accueil ouvre l’environnement en ligne ; le contenu de cette archive ne déploie pas automatiquement une nouvelle version sur le serveur `dev.berkios.online`.

> **Mise à jour :** le bouton « Ligne de commande » de l’accueil du Studio ouvre désormais **BERKIOS Editor** (dossier `editor/`, voir `editor/README.md`) au lieu de `https://dev.berkios.online`.
