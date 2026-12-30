# BERKIOS GRAPHIC — Phase A22 : hiérarchie des groupes

## Nouveautés

- Arborescence des calques avec indentation visuelle pour les groupes et sous-groupes.
- Déplacement coordonné des membres d'un groupe, y compris ses descendants imbriqués, depuis le canevas.
- Visibilité et verrouillage d'un groupe propagés à ses descendants.
- Duplication d'un groupe avec ses composants, positions décalées et identifiants de groupe remappés pour éviter de fusionner l'original et la copie.
- Suppression de groupe avec choix explicite : `CONSERVER` les composants en dissolvant le groupe, ou `SUPPRIMER` le groupe et ses composants.
- Raccourcis : `Ctrl/Cmd+D` dupliquer le groupe sélectionné ; `Ctrl/Cmd+Maj+G` dégrouper ; `Delete`/`Backspace` supprimer la sélection.

## Vérifications

- Tests ciblés `tests/composite-editor-tools.test.ts` : 25 réussis, 0 échec.
- La suite complète a été lancée, mais le délai d'exécution de l'environnement a été atteint avant son achèvement ; résultat global non confirmé.
- Compilation TypeScript et build Vite non confirmés dans cet environnement.
