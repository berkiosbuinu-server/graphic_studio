# BERKIOS GRAPHIC v0.7.155 — Évolution du compilateur procédural

## Changements
- Ajout d'un mode explicite `procedural` / `vba-translated` au compilateur BERKIOS, sans modifier la grammaire déclarative existante.
- Ajout d'un analyseur procédural produisant un IR `berkios-procedural` avec fonctions, déclarations, affectations, expressions, conditions, boucles `pour` et `pendant-que`, répétitions, affichage, saisie, journalisation et opérations de cellules Excel.
- Diagnostics bloquants pour les instructions et expressions non prises en charge, avec numéros de ligne.
- Le pipeline VBA transmet désormais le code traduit au mode procédural du compilateur et expose l'IR obtenu dans ses métadonnées.
- Le code source importé n'est jamais exécuté pendant la traduction ou la compilation.

## Validation
- Tests ciblés du compilateur procédural et du pipeline VBA : 6/6 réussis.
- Suite combinée compiler + moteur Excel : 147/148 réussis; un test d'intégration Studio échoue dans l'environnement Node à l'import direct d'un fichier TypeScript (`ERR_UNKNOWN_FILE_EXTENSION`), sans rapport avec le nouveau compilateur procédural.

## Limites
- Cette version produit un IR validé, mais ne génère pas encore du Dart/Flutter exécutable. Le backend doit encore mapper l'IR vers les API autorisées du runtime, l'état des formulaires, les événements et les services Excel.
- Les appels externes, ActiveX, `On Error`, `GoTo`, `Shell` et toute instruction non reconnue restent bloquants et nécessitent une conversion explicite.
