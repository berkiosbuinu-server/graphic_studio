# v0.7.352 — Défilement de l'interface

## Propriété
Panneau « Interface » → section **DÉFILEMENT DE L'INTERFACE** :

| Réglage | Effet |
|---|---|
| Activer le défilement de l'interface (décoché, par défaut) | L'interface est ajustée à la fenêtre, comme avant. |
| Activé + **Vertical** | Largeur ajustée à la fenêtre ; le contenu plus long que le canevas défile de haut en bas. |
| Activé + **Horizontal** | Hauteur ajustée ; le contenu plus large que le canevas défile de gauche à droite. |
| Activé + **Vertical et horizontal** | Taille réelle (100 %) avec les deux barres. |

La zone de contenu s'étend automatiquement jusqu'au composant le plus bas (ou le plus à droite). La taille du canevas reste la taille de la fenêtre visible. Les dispositions `flex` et `grille` défilaient déjà et continuent de le faire. Dans l'éditeur, rien ne change.

Fichier projet : `interfaces[].windowSettings.scrollable` (booléen) et `scrollDirection` (`vertical` | `horizontal` | `both`).

## Par le code
```text
quand clic
  defilement vrai                 // active le défilement de l'interface courante
  defilement "Fiche" faux         // le désactive sur une autre interface
  defilement basculer horizontal  // bascule et choisit le sens
  defiler bas                     // haut | bas | gauche | droite | debut | fin
  defiler position 600            // y en pixels du canevas (x facultatif)
  defiler relatif -200            // décalage depuis la position actuelle
  defiler vers "Bouton_envoyer"   // aligne le composant en haut de la zone visible
```
- `defiler` exige que le défilement soit actif (propriété ou `defilement vrai`) ; sinon un message d'erreur clair l'indique.
- Réglages faits par `defilement` : temporaires, annulés en quittant l'aperçu (Studio) ; actifs pendant toute la session dans l'application exportée.
- `defiler vers` demande la disposition libre (positions x/y).

## Où c'est appliqué
- Studio : aperçu et fenêtre Application ; lecteur natif (Tauri/Electron, même lecteur).
- Application Flutter exportée (`generator.mjs` + `berkios_script.dart`).
- Site web (HTML) : inchangé, les pages défilent déjà naturellement.

## Vérification
- `studio` : `component-script-commands` (849 commandes, nouvelles syntaxes), `interface-scroll`.
- `bridge` : `interface-scroll-flutter` (Dart généré, structure équilibrée), suite complète sans échec.
- Mise en page vérifiée dans Chrome (verticale, horizontale, deux sens : pas de débordement parasite, `scrollTo` correct).

## Limites connues
- Dart non compilé dans l'environnement de préparation : `flutter analyze` et un essai sur Windows/Android restent à faire.
- Le Studio complet n'a pas pu être compilé par Vite ici (dépendances non installées) : `npm run build` et un essai de l'aperçu sont recommandés.
- Le simulateur d'appareil de l'aperçu et les modales empilées n'appliquent pas le défilement (ils ont leur propre mise en page).
- Pas encore d'événement « quand défilement » ni de lecture de la position de défilement.
