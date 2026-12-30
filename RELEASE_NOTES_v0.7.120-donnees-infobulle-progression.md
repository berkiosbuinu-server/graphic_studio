# v0.7.120 — DataGrid, tableau éditable, carte de donnée, infobulle, barre de progression

Composants passés de « aperçu » à « prêt » (Studio + application Flutter) : DataGrid, Tableau éditable, Carte de données unique, Infobulle (layout.tooltip et display.tooltip), Barre de progression (layout.linearprogress et display.progress.bar).

- **DataGrid** : colonnes + lignes saisies dans les propriétés (« ; » entre cellules) sans modèle, ou lié à un modèle ; recherche, tri, pagination.
- **Tableau éditable** : cellules modifiables en place (Entrée / clic ailleurs valide, Échap annule). Modèle lié : conversion par type, validation et écriture dans le modèle ; sinon lignes en mémoire. Événement `change`. Flutter : champs dans les cellules, mêmes règles.
- **Carte de données unique** : composant KPI (valeur, tendance, unité, agrégation d'un modèle — voir v0.7.117).
- **Infobulle** : repère ⓘ avec bulle au survol/focus, ou bulle attachée à un autre composant (survol/focus, Échap) ; position haut/bas. Flutter : `Tooltip`.
- **Barre de progression** : valeur initiale, mode indéterminé, pourcentage affichable, titre ; modifiable par script ; Flutter : `LinearProgressIndicator`.
- Nouveaux champs : `tableRowsText`, `tableEditable`, `progressValue`, `progressIndeterminate`, `progressShowLabel`, `tooltipTargetId`, `tooltipPlacement`.
