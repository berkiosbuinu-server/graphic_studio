# BERKIOS GRAPHIC v0.7.233 — Composants réutilisables

## Nouveautés
- Catalogue `components` dans `berkios.project.json`.
- Compilation des fichiers de composants `.bk` contenant exactement une interface.
- Instanciation dans les écrans via `screens[].components`.
- Substitution de propriétés simples (`{{titre}}`), valeurs par défaut et surcharge par instance.
- Préfixage des identifiants des widgets, remappage des références d'actions internes et décalage des positions `x` / `y`.
- Surveillance des fichiers de composants pour le rechargement de l'aperçu.
- Exemple `application-modulaire` enrichi avec `carte-info.bk`.

## Validation
- `npm test` : 178 tests réussis, 0 échec.
- Compilation réelle de l'exemple modulaire : réussie ; le composant apparaît dans `i_accueil` avec ses propriétés personnalisées.

## Limites actuelles
- Un composant est défini par un seul fichier `.bk` et une seule interface.
- Les propriétés acceptent des valeurs simples (texte, nombre, booléen).
- Les composants sont instanciés dans les écrans déclarés par les modules du manifeste.
