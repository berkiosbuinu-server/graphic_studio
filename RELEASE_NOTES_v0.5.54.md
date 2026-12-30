# BERKIOS GRAPHIC v0.5.54 — Fiabilisation des graphiques

## Changements
- Les graphiques en barres représentent désormais les valeurs négatives sous l’axe zéro au lieu d’afficher leur valeur absolue.
- Les courbes positionnent les points selon l’étendue réelle des données, y compris lorsque les valeurs sont négatives ou mélangées.
- Ajout d’un axe zéro discret et de garde-fous pour les zones de dessin trop petites.
- Mise en cohérence de la version du Studio, du manifeste Office, de la documentation et de l’archive.

## Validation
Les tests Node vérifient le contrat de génération et les branches du code Dart généré. Un `flutter analyze` et un build natif restent nécessaires pour confirmer la compilation et le rendu réel sur Windows/Android.
