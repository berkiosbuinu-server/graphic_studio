# BERKIOS GRAPHIC v0.7.157 — Composants Excel supplémentaires

## Changements
- Ajout d'une catégorie **Excel & feuilles de calcul** dans la bibliothèque de composants du Studio.
- 15 composants ajoutés pour mieux représenter les classeurs importés et les UserForms VBA :
  - barre de formule et zone Nom/adresse de cellule ;
  - onglets de feuille et grille de cellules ;
  - liste de validation de données ;
  - segment (Slicer) et filtre chronologique ;
  - bouton de commande VBA ;
  - case à cocher, bouton d'option, zone de liste et curseur/SpinButton ;
  - tableau croisé dynamique, graphique lié et note/commentaire de cellule.
- Les composants s'appuient sur les types natifs déjà pris en charge par le Studio (input, button, checkbox, select, radio, slider, table et chart) afin d'être enregistrables dans un projet BERKIOS.
- Les fonctionnalités qui nécessitent encore une logique Excel dédiée — notamment les onglets réellement liés aux feuilles, les segments/chronologies et le calcul du tableau croisé dynamique — sont marquées **preview** au lieu d'être présentées comme entièrement opérationnelles.
- Le catalogue contient désormais 300 composants avec des identifiants stables et des icônes distinctes.

## Vérifications
- `cd studio && npm test` : 853 tests réussis.
- `cd studio && npm run typecheck` : réussi.

## Limites
Les composants en aperçu sont des bases visuelles/configurables ; le filtrage croisé, le recalcul de TCD et la navigation synchronisée entre feuilles doivent encore être reliés au moteur Excel/runtime pour reproduire intégralement le comportement de Microsoft Excel.
