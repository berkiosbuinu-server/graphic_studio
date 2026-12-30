# Phase 3 — Index exacts pour les fonctions conditionnelles et de recherche

- Index réutilisables pour SUMIF et COUNTIF sur les critères exacts.
- Chemin indexé pour VLOOKUP en mode exact (FALSE/0). Le mode approximatif et les critères avec opérateurs/jokers gardent leur chemin de compatibilité.
- Tests ciblés pour SUMIF, COUNTIF, VLOOKUP exact et critères avec jokers.

Le recalcul incrémental et le worker ne sont pas encore implémentés. Le seuil de 2 secondes doit être mesuré avant toute revendication de performance.
