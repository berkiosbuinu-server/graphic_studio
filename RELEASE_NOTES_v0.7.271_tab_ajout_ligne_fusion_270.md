# BERKIOS GRAPHIC v0.7.271 — Tab ajoute une ligne (correctif) + patch 270 fusionné

## Cause
« Ajouter une ligne avec Tab » ne faisait rien : l'option n'était visible qu'en présentation Excel et le code exigeait `tableCellEditing`. Un tableau rendu modifiable par « Cellules modifiables directement » (`tableEditable`) n'ajoutait jamais de ligne ; Tab déplaçait seulement le focus, qui restait bloqué en fin de ligne.

## Correctifs
- `tableIsEditable()` : `tableEditable` ou `tableCellEditing` (Studio + Flutter).
- Option Tab visible dans tous les modes ; cocher l'option active l'édition des cellules.
- Tab / Maj+Tab : cellule suivante/précédente, passage à la ligne suivante, ajout de ligne sur la toute dernière cellule, sortie normale du tableau sinon.
- `appendTableRow` : dernière page, focus + défilement sur la nouvelle ligne ; bouton « + Ajouter une ligne » si le tableau lié est vide.
- Flutter : focus automatique de la nouvelle ligne, dernière page, ordre chronologique, bouton si vide.
- Erreur TypeScript du patch 270 corrigée (`Widget` → `BerkiosWidget`).

## Limites
- Un modèle lié avec champ obligatoire vide refuse la nouvelle ligne (message affiché).
- Non exécuté ici : build Vite, `flutter analyze`, test en navigateur (dépendances npm inaccessibles). Vérifiés : `tsc --noEmit`, 14 tests Studio ciblés, 44 tests générateur.
