# BERKIOS GRAPHIC v0.7.32 — Entrées & formulaires prêts dans Studio

## Changements

- Les 25 composants de la catégorie « Entrées & formulaires » sont désormais marqués `ready` dans le catalogue Studio.
- Le statut est couvert par les tests de catalogue et de présence des rendus spécialisés.
- DateRangePicker : plage début/fin, contraintes croisées et blocage des plages inversées à la soumission.
- ColorPicker : synchronisation palette/code `#RRGGBB` et validation du code.
- RangeSlider : deux poignées, bornes cohérentes et valeur composite synchronisée.
- FilePicker : lecture en data URL, affichage/téléchargement des pièces jointes, limites de 1 Mio par fichier et 2 Mio par sélection.
- SignaturePad : dessin souris/stylet/tactile, effacement et conservation de la signature en PNG dans l'état du formulaire.
- Code postal/Ville : champ avec autocomplétion locale indicative. Les suggestions ne sont pas une base postale officielle ni un service de géocodage.

## Portée et limites

`ready` signifie que le composant est disponible dans le catalogue et que son rendu/interactions Studio sont implémentés. Il ne certifie pas à lui seul un essai manuel de chaque navigateur ou système d'exploitation. Les pièces jointes sont embarquées dans les données du formulaire et sont limitées en taille pour éviter des enregistrements trop volumineux. Les suggestions de ville restent une liste locale modifiable.
