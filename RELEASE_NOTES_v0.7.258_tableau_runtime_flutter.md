# BERKIOS GRAPHIC v0.7.258 — Exécution des actions de tableau dans Flutter

- Le générateur Flutter lit maintenant `tableEditCommand` et `tableDeleteCommand` au clic.
- Champ vide : le comportement standard reste inchangé (formulaire d'édition / confirmation puis suppression).
- Alias natifs `donnees-modifier`, `tableau-modifier`, `data-update` et `donnees-supprimer`, `tableau-supprimer`, `data-delete` exécutent les flux CRUD intégrés du runtime Flutter.
- Toute autre valeur est transmise à `BerkiosDataCommandRuntime.execute()` avec les arguments positionnels `[recordId, record, modelId]`. Seules les commandes réellement enregistrées dans ce runtime (notamment les commandes de tableaux, stockage, SQL et médias si l'adaptateur est configuré) peuvent s'exécuter ; une commande inconnue affiche une erreur explicite, sans exécution arbitraire.
- Après l'action, les tableaux liés au modèle sont actualisés.
- Validation effectuée : `node --check bridge/generator.mjs` et `node --test bridge/tests/generator.test.mjs` (35/35 réussis).
- La compilation Flutter/Dart native doit encore être exécutée sur une machine équipée du SDK Flutter.
