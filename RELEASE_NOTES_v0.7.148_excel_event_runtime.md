# BERKIOS GRAPHIC v0.7.148 — Runtime déclaratif des événements Excel

## Ajouts
- Nouveau `excel_engine/src/event-runtime.mjs` pour router les événements importés vers des actions structurées autorisées.
- Déclencheurs pris en charge : `application.start`, `application.beforeClose`, `sheet.change`, `sheet.selectionChange`, `sheet.doubleClick`, `sheet.activate`, `ui.click` et `ui.change`.
- Les événements issus de VBA restent `needs_review` tant qu'ils ne sont pas validés et associés à des actions prises en charge.
- Les actions arbitraires et l'exécution de code VBA/JavaScript sont rejetées.
- Recalcul et rafraîchissement des liaisons possibles après événement.

## Tests
Exécuter `npm test` depuis `excel_engine/`.

## Limites
Ce module est un adaptateur déclaratif, pas un interpréteur VBA complet. Les événements détectés doivent être validés et associés à des actions sûres avant activation.
