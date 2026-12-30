# BERKIOS GRAPHIC v0.5.62 — Bibliothèque : identifiants stables, composants natifs, info-bulles

## Nouveautés
- **Info-bulles dans la bibliothèque** : chaque composant a une description d'une phrase, affichée au survol et au focus clavier avec son état (Prêt / Aperçu / Prévu). La même description remplace le texte générique par catégorie sur les cartes et est prise en compte par la recherche.
- **Composants natifs** : 20 entrées du catalogue reçoivent désormais leur vrai type au lieu d'un simple panneau.
  - Graphiques : colonnes et camembert (prêts) ; courbes, aires, barres, histogramme, anneau, Pareto, combiné, mini-graphiques (aperçu, rendu approché avec le bon `chartKind`).
  - Curseur de valeur : prêt. Indicateurs (carte unique, delta budgétaire, tendance) : KPI natif en aperçu.
  - Champs e-mail, téléphone, nombre, monétaire, pourcentage, date, heure : `inputKind` pré-réglé (plus de déduction par expression régulière sur le nom). Sélecteur d'heure passe à « Prêt ».
- **Registre** : 18 composants prêts (contre 14), 231 en aperçu, 1 prévu.

## Identifiants
- 146 identifiants illisibles (accents supprimés : `input.champ.de.num.ro.de.t.l.phone`) sont remplacés par des identifiants propres (`input.champ.numero.telephone`).
- `component-legacy-ids.ts` conserve la table ancien → nouveau. Les projets déjà enregistrés sont migrés automatiquement à l'ouverture ; ne jamais retirer une entrée de cette table.

## Vérifications
- `npm test` : 103 tests (5 nouveaux : descriptions, identifiants, migration, cohérence des composants natifs, ouverture d'un ancien projet).
