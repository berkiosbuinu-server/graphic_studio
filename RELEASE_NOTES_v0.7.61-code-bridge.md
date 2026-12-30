# BERKIOS GRAPHIC v0.7.61 — Compilation réelle via le Bridge

## Ajouts
- `POST /api/compile` est une route authentifiée du Bridge.
- Mode `bk` : appelle `compile()` du compilateur BERKIOS CODE et renvoie le projet compilé ou les diagnostics.
- Mode `core` : appelle `parseCore()` puis `checkCore()` et renvoie un résumé des fonctions, types et interfaces.
- Les erreurs incluent un code, une ligne, une colonne et un message ; les sources vides ou supérieures à 500 Ko sont refusées.
- Le bouton « Vérifier » dans l’éditeur de code du projet appelle le Bridge et remplace les contrôles regex par la compilation réelle.
- Dix exemples de composants restent disponibles dans `examples/code-composants/`.

## Sécurité et limites
- Le Bridge exige `Authorization: Bearer …`, comme ses autres routes POST.
- Aucun `eval` ni exécution de JavaScript libre n’est ajouté.
- Le code associé aux composants est interprété uniquement dans l’aperçu du Studio à ce stade. Le runtime Flutter généré n’exécute pas encore `widget.script`; cette intégration doit être implémentée et testée séparément.

## Tests
- Tests d’intégration Bridge : route protégée, compilation `.bk` valide, diagnostics `.bk` invalide et validation BERKIOS Core.
