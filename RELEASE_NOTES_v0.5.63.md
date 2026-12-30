# BERKIOS GRAPHIC v0.5.63 — Une icône propre pour chaque composant

- Les 250 composants de la bibliothèque ont chacun une icône distincte (auparavant 29 icônes pour 250 entrées : « ▦ » ×53, « 📊 » ×39…).
- Glyphes Unicode compatibles Windows 10 et suivants (Emoji ≤ 12), sans police d'icônes à embarquer.
- Nouveau test : aucune icône n'est partagée entre deux composants (variantes d'émoji `U+FE0F` ignorées).
- L'icône personnalisée d'un composant déjà placé sur le canevas n'est pas modifiée.
- `npm test` : 104 tests.
