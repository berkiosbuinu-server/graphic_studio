# BERKIOS GRAPHIC v0.7.252 — Tableau Excel : clavier et presse-papiers

- `Tab` et `Shift+Tab` déplacent la sélection horizontalement.
- `Shift+clic` étend une sélection rectangulaire de cellules.
- `Ctrl+C` / `Cmd+C` copie la sélection en texte tabulé (TSV).
- `Ctrl+V` / `Cmd+V` colle des données tabulées si `tableCellEditing` est activé.
- Les flèches directionnelles continuent de déplacer la cellule active.
- La sélection reste propre à chaque tableau.

La copie dépend des permissions presse-papiers du navigateur. Le collage est volontairement désactivé si l'édition des cellules n'est pas autorisée.

Validation locale : TypeScript Studio et syntaxe du générateur Flutter vérifiés.
