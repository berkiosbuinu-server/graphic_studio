# BERKIOS GRAPHIC v0.7.130 — Animations du moteur

## Changements
- Étend `animer` / `animate` à tous les composants identifiables dans l’interface.
- Animations disponibles : `secousse`, `secousse-verticale`, `pulsation`, `fondu`, `fondu-entree`, `rebond`, `rotation`, `zoom`, `glisser-gauche`, `glisser-droite`, `glisser-haut`, `glisser-bas`.
- Ajoute `examples/berkios_animation.berkios.json`, une vitrine interactive BERKIOS GRAPHIC avec des boutons pour tester les animations.
- Les noms français et anglais sont acceptés par BERKIOS CODE.

## Exemple
```berkios
quand clic
  animer "brand_logo" "rotation"
  animer "brand_title" "pulsation"
  animer "brand_subtitle" "glisser-gauche"
```

La cible est l’identifiant (`id`) du composant dans l’interface. Les animations sont déclenchées par événement et peuvent être appliquées à n’importe quel composant rendu par le moteur.


## Validation complémentaire
- Les 12 types d'animation sont maintenant normalisés dans la commande `animer` du Studio, avec alias français et anglais.
- L'aperçu Web du Studio sait exécuter les 12 animations et annule l'animation précédente sur la même cible avant d'en lancer une nouvelle.
- Le tableau de syntaxe BERKIOS CODE côté Dart a été régénéré pour rester synchronisé.
- Tests exécutés : Studio **843/843 réussis** ; Bridge **130/130 réussis** ; commandes BERKIOS CODE **181/181 réussies**.
- La compilation Flutter native complète et les tests visuels sur Windows/Android/Web ne sont pas exécutés dans cet environnement.
