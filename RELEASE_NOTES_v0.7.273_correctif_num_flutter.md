# BERKIOS GRAPHIC v0.7.273 — correctif de build Flutter Windows

Erreur observée : `lib/main.dart: The method '_num' isn't defined for the type '_BerkiosRuntimeHomeState'` (8 occurrences, plus « Inferred type argument 'dynamic' doesn't conform to the bound 'num' » sur `math.max`).

Cause : régression des tableaux (v0.7.267+). `_num` était défini seulement dans `_BerkiosGameCanvasPainter`.
Correctif : `double _num(Object? v, [double fallback = 0])` ajouté dans `_BerkiosRuntimeHomeState` (bridge/generator.mjs).
Non vérifié ici : compilation Flutter (pas de SDK). Contrôle réalisé : tous les appels `_num(` du code généré sont dans la classe qui le définit désormais.
