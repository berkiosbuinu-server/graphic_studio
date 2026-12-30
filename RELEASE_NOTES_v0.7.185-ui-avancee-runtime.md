# BERKIOS GRAPHIC v0.7.185 — intégration UI avancée (aperçu Web)

Cette version relie les commandes UI avancées du langage de scripts à l'hôte d'exécution Web du Studio.

## Adaptateurs inclus
- Navigation entre interfaces du projet, retour et lecture des paramètres de l'URL.
- Modale programmatique, fermeture de modale et notifications toast.
- Activation d'onglets existants, menu contextuel simple et infobulles.
- États de chargement/skeleton via attributs ARIA et classes CSS.
- Sélection, tri et filtrage de lignes d'un tableau HTML existant.
- Déplacement DOM entre composants et rendu de secours JSON pour grille, graphique, carte, Kanban et calendrier.
- Vérifications d'accessibilité de base et de débordement responsive.
- Changement du thème via `document.documentElement.dataset.theme`.

## Limites connues
- Les composants de données (graphique, carte, Kanban, calendrier, grille) utilisent encore un rendu JSON de secours : ce n'est pas un véritable moteur de visualisation.
- `contraste-verifier` signale les couleurs calculées mais ne calcule pas encore le ratio WCAG.
- Le menu contextuel affiche les choix, mais les choix ne sont pas encore reliés à des scripts d'action.
- L'intégration native Flutter/Dart n'est pas incluse dans cette étape.
- Le typecheck global est actuellement bloqué par des erreurs préexistantes dans `studio/src/model/module-contracts.ts` et `studio/src/model/project-folder.ts`; les erreurs propres au nouvel adaptateur doivent être corrigées séparément si elles apparaissent.
