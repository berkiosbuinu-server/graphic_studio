# v0.7.168 — Formules Excel, dates/texte et compatibilité

## Changements
- Ajout au runtime de `TODAY`, `NOW`, `DATE`, `YEAR`, `MONTH`, `DAY`, `TRIM`, `UPPER`, `LOWER`.
- Ajout des fonctions d'erreur `IFNA`, `ISNA`, `ISERR`, `ISERROR`, avec `IFERROR` conservée.
- Ajout des noms BERKIOS correspondants dans le traducteur de formules.
- Ajout de tests de résultats, de dates sérialisées Excel, de fonctions d'erreur et du contrat traducteur/runtime.
- Documentation de la différence entre « reconnu par le traducteur » et « exécutable par le runtime ».

## Sécurité et exécution
Le code VBA importé reste du contenu source non fiable. Il n'est pas exécuté. Les actions traduites doivent passer par les opérations explicitement autorisées du runtime BERKIOS et les événements doivent rester désactivés tant qu'ils ne sont pas validés.

## Limites non masquées
La génération d'interface depuis une feuille Excel reste une reconstruction sémantique et non une copie visuelle garantie. Une fidélité de disposition complète nécessite une étape dédiée qui conserve et rend les dimensions de lignes/colonnes, cellules fusionnées, styles, dessins, graphiques et contrôles pris en charge, et qui signale les objets non reproductibles.
