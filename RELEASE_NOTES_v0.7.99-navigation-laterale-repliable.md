# BERKIOS GRAPHIC v0.7.99 — Barre latérale repliable

## Fonctionnalités
- Ajout de l’action `toggle-sidebar` pour masquer/afficher la barre latérale d’un shell de navigation.
- Quand la barre est masquée, ses composants internes sont retirés du rendu, sauf le bouton de bascule.
- La zone hôte de contenu s’étend sur toute la largeur et conserve une zone supérieure pour le bouton de réouverture.
- Ajout de `sidebarWidgetId` aux propriétés d’interface pour déclarer le panneau de navigation.
- BERKIOS CODE prend en charge `basculer-barre-laterale` et `toggle-sidebar` sans argument.
- Nouvel exemple : `examples/navigation-laterale-repliable.berkios.json`.

## Utilisation
1. Dans Propriétés → Interface, configurez la zone hôte du contenu, le contenu initial et la barre latérale repliable.
2. Ajoutez un bouton avec l’action « Afficher / masquer la barre latérale ».
3. Alternative en BERKIOS CODE : `quand clic` puis `basculer-barre-laterale`. Ne configurez pas simultanément l’action et le script sur le même bouton, afin d’éviter deux bascules successives.

## Validation
Les tests automatisés et la vérification TypeScript sont lancés pour cette version. La compilation native Flutter reste une étape distincte.
