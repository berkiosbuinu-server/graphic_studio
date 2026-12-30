# BERKIOS GRAPHIC v0.7.14 — Éditeur de modèles de données

## Modifications
- « Nouveau modèle » ouvre désormais un éditeur intégré au lieu d'une succession de fenêtres `prompt`.
- Ajout d'un formulaire d'édition pour le nom, la persistance, les champs, les types et l'obligation.
- Ajout/suppression de champs dans l'éditeur, avec un raccourci pour insérer les champs d'exemple `id`, `nom` et `email`.
- Validation des noms de modèles et des identifiants de champs (format et doublons).
- Les actions « Ouvrir l’éditeur » et « + Champ » réutilisent le même éditeur.
- Les modifications sont enregistrées dans le modèle de projet et passent par `commit()`.

## Vérifications
- `npm test` : 120 tests réussis.
- `npm run build` non vérifié : l'installation des dépendances a dépassé le délai d'exécution de l'environnement de préparation. À exécuter dans le poste de développement avec `npm ci`, puis `npm run build`.

## Suite prévue
- Vérifier le cycle complet lecture/écriture des liaisons formulaire-modèle et tableau-modèle dans l'aperçu et les applications générées.
- Finaliser et tester individuellement les 25 composants « Entrées & formulaires », en séparant les composants réellement opérationnels de ceux encore en aperçu.
