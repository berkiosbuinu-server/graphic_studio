# v0.7.340 — moteur Python persistant dans les applications générées

## Modifications

- Runtime Desktop généré : le processus Python est désormais lancé en mode session (`--session`) et reste actif entre les appels. Les variables, imports, fonctions, classes, instances, connexions et fichiers ouverts restent dans le même espace mémoire ; aucun pickle n'est utilisé.
- Les appels Python venant de Dart sont sérialisés dans une file asynchrone afin d'éviter que deux blocs utilisent simultanément la même session.
- L'analyseur Dart reconnaît maintenant un sous-ensemble de Python écrit directement dans un script BERKIOS, sans exiger `python :` : imports, définitions, structures de contrôle, appels et affectations liées à la session. Les commandes BERKIOS restent prioritaires lorsqu'elles sont reconnues.
- Les variables simples créées/modifiées dans les blocs Python inline sont réexportées vers les variables BERKIOS `$nom`.
- Les adaptateurs Android (Chaquopy) et Web (Pyodide) réutilisent désormais un espace de noms Python persistant entre les appels ; les objets non sérialisables restent en mémoire.
- Ajout de la note Engine 1.4 manquante référencée par le générateur Flutter.

## Vérifications effectuées

- `node --check` sur les fichiers JavaScript modifiés : réussi.
- `python -m py_compile` sur le runtime Android : réussi.
- Test direct du worker PyInstaller en mode session : variable modifiée entre deux requêtes et objet fichier conservé entre plusieurs requêtes : réussi.
- Tests Bridge : exécutés ; les résultats sont consignés dans `TESTS_v0.7.340.md`.

## Limites à valider sur les plateformes cibles

- La compilation Flutter/Dart et les tests de génération d'applications doivent être exécutés sur un poste équipé du SDK Flutter. L'environnement de préparation ne contient pas Dart et Node est en 22.16 alors que le projet demande 22.18+.
- Android nécessite la configuration Chaquopy et sa validation sur les versions Android supportées ; iOS n'a pas encore d'adaptateur Python livré dans cette version.
- L'analyse inline Dart couvre les formes courantes mais n'est pas encore un port complet de `studio/src/model/python-inline.ts` : les appels multilignes complexes, certaines formes de f-strings et les cas ambigus avec les commandes BERKIOS nécessitent encore des tests de conformité.
- La coloration Python dans l'éditeur Studio repose sur le surligneur existant ; les scénarios hybrides complets restent à vérifier.
- Les bibliothèques Python natives ou volumineuses doivent être testées par plateforme et architecture. Un paquet Desktop doit être construit sur son système cible ; le cross-compiling PyInstaller n'est pas pris en charge.
