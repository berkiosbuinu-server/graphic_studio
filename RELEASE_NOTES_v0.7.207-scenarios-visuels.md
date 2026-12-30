# BERKIOS GRAPHIC v0.7.207 — Socle des scénarios visuels

Cette évolution introduit `studio/src/model/scenario-logic.ts`, le modèle typé et le moteur indépendant des scénarios.

## Capacités du moteur
- Conditions élémentaires : égalité, différence, contient, comparaisons numériques, vrai/non vide et vide.
- Groupes logiques ET / OU, imbriquables librement.
- Branches SI / SINON SI (liste ordonnée de branches) / SINON.
- Actions séquentielles et sous-scénarios imbriqués.
- Validation avant exécution et arrêt explicite si le scénario est incomplet.
- Exécution asynchrone qui attend chaque action avant de passer à la suivante.

## Modèle utilisateur
Le modèle `VisualScenario` est un objet typé manipulable par l'interface. Le concepteur visuel doit produire ce modèle directement. Aucune saisie JSON n'est requise. La sérialisation de projet, si nécessaire, reste interne.

## Tests
`studio/tests/scenario-logic.test.ts` couvre les groupes ET/OU imbriqués, l'ordre d'exécution, le choix SI/SINON et la validation.

## Étape d'intégration
Le moteur est isolé afin de permettre le raccordement sûr à l'inspecteur visuel des composants et au runtime des événements sans modifier le comportement historique des événements existants. L'éditeur graphique et le raccordement au runtime doivent être activés ensemble dans la prochaine étape d'intégration.
