# BERKIOS GRAPHIC v0.7.257 — Commandes BERKIOS personnalisées pour les actions de tableau

- Ajout des propriétés `tableEditCommand` et `tableDeleteCommand`.
- Chaque action visible peut appeler une commande BERKIOS du runtime Studio.
- La commande reçoit `[recordId, record]` et le contexte du modèle (lecture, création, mise à jour, suppression, navigation et notifications).
- Champ vide : comportement standard conservé (formulaire Modifier / confirmation puis suppression).
- Les commandes personnalisées déclenchent ensuite l’actualisation des tableaux liés au modèle.
- Les commandes sont transmises dans la configuration du générateur Flutter ; leur exécution native Flutter reste à raccorder à l’interpréteur d’actions de l’application.
