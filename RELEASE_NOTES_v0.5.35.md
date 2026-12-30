# BERKIOS GRAPHIC v0.5.35 — Runtime responsive P1

## Implémenté

- Le Bridge transmet désormais `layout` au runtime Flutter pour le projet et chaque interface.
- Le runtime Flutter générique rend les dispositions `absolute`, `flex` (ligne/colonne) et `grid` (`GridView.count`) avec espacement configurable.
- Les composants peuvent déclarer un facteur `layout.grow` en mode flex colonne.
- Les widgets conservent `events`, `binding`, `layout` et les actions déclarées dans le paquet généré.
- Les événements `click` exécutent les actions de base `message`, `show-widget`, `hide-widget`, `toggle-widget`, `open-interface` et `reset-form`.
- Les avertissements du Bridge ont été ajustés pour distinguer ce qui est exécuté de ce qui reste à implémenter.
- Tests du Bridge ajoutés pour le rendu flex/grille et le dispatch d'événements.

## Limites restantes

- Les modèles de données sont transmis au runtime mais ne disposent pas encore d'un dépôt CRUD générique.
- La persistance SQLite, les liaisons bidirectionnelles, les événements `change`/`submit`/`load` et les actions métier arbitraires ne sont pas encore implémentés de bout en bout.
- Le build Flutter natif doit être validé sur une machine disposant du SDK Flutter et des toolchains Windows/Android/macOS/Linux.
