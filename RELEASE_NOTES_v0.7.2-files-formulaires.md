# BERKIOS GRAPHIC v0.7.2 — Fichiers et formulaires

## Nouveautés

- Les boutons configurés en **Écrire / exporter un fichier** proposent désormais trois formats : JSON, CSV et texte brut (TXT).
- Le CSV utilise un séparateur point-virgule, échappe les guillemets et inclut un BOM UTF-8 pour améliorer l'ouverture dans les tableurs courants.
- Le TXT fournit une exportation lisible avec le nom du projet, la date et les champs du formulaire.
- Le nom de fichier peut être personnalisé ; les noms par défaut suivent le format sélectionné.
- Le format d'exportation est conservé lors de l'import/export du projet.

## Vérification

- Studio : vérification TypeScript réussie.
- Tests Studio : 107 réussis, aucun échec.
- La génération Vite complète n'a pas pu être vérifiée dans cet environnement, car le paquet natif optionnel `@rollup/rollup-linux-x64-gnu` est absent de `node_modules`.

## Limites

La lecture de fichiers texte dans l'aperçu reste limitée aux fichiers pris en charge par le sélecteur et à 10 Mo. L'accès arbitraire au système de fichiers des applications générées dépend encore du moteur cible et de ses permissions.
