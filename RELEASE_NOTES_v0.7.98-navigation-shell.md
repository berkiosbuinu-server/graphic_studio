# BERKIOS GRAPHIC v0.7.98 — Navigation à shell persistant

## Objectif
Corriger la faiblesse où une barre latérale devait être dupliquée dans chaque interface.

## Modifications
- Nouvelle action `navigate-content` qui cible une interface et l’affiche dans la zone hôte du shell.
- Nouvelles propriétés de l’interface : `contentHostWidgetId` et `contentDefaultInterfaceId`.
- Dans **Propriétés > Interface**, le développeur peut choisir le panneau hôte et le contenu initial.
- Le rendu Studio garde les widgets du shell en place et dessine le contenu de la section dans un conteneur découpé et mis à l’échelle.
- Le générateur Flutter/Bridge reçoit aussi `navigate-content` : les applications générées gardent le shell et rendent la section enfant dans le panneau hôte.
- L’action `open-interface` conserve son comportement classique pour les changements d’interface complets.
- L’exemple dans `examples/navigation-laterale-contenu-droit.berkios.json` a été refait pour ne contenir qu’une barre latérale.

## Validation
- Test ajouté pour parser/sérialiser la configuration du shell, la zone hôte, le contenu initial et l’action `navigate-content`.
- Suite Studio : **499 tests réussis, 0 échec**.
- Suite Bridge : **97 tests réussis, 0 échec**. Le runtime Dart a également été synchronisé pour exécuter les commandes `while` et `foreach` manquantes.
- `tsc --noEmit` : réussi.
- `tsc --noEmit` : réussi.
- La compilation Vite et une compilation Flutter native n’ont pas été exécutées : Vite/Flutter ne sont pas installés dans cet environnement.
