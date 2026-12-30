# BERKIOS GRAPHIC v0.7.93 — Boucles et listes

## Ajouts
- Nouvelle instruction `pour-chaque … dans …` en français, `for-each … in …` en anglais, `para-cada … en …` en espagnol et `kwa-kila … ndani ya …` en swahili.
- Expressions de listes avec crochets : `["Cahier", "Stylo", "Sac"]`.
- Exécution de chaque élément dans une portée de boucle isolée.
- Conservation des boucles `pour … fois` / `répéter … fois` et `pendant-que`.
- Limite globale d'étapes d'exécution conservée pour empêcher les boucles infinies.
- Exemples français et anglais dans `compiler/examples/boucles.*.bk`.

## Syntaxe
```text
pour-chaque produit dans ["Cahier", "Stylo", "Sac"]
  afficher "Produit : " et produit
```

Les boucles sont prises en charge par le compilateur BERKIOS CODE et son runtime CLI. L'intégration complète à l'éditeur de code des composants visuels du Studio nécessite encore le raccordement de cet éditeur à ce runtime ; elle n'est pas annoncée comme terminée dans cette version.
