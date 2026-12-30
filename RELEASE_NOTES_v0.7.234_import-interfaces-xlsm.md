# v0.7.234 — Import des interfaces de classeurs XLSM

- Les groupes de formes OOXML transmettent désormais leur ancrage aux éléments enfants et exposent le texte combiné du groupe.
- Les imports desktop et navigateur matérialisent les libellés des formes et groupes de dessin dans les interfaces BERKIOS générées, au lieu de seulement les inventorier dans `excelPackage`.
- Le chemin navigateur demande à SheetJS les parties ZIP brutes (`bookFiles`) et résout les relations OOXML des feuilles vers leurs dessins.
- Les libellés correspondant au nom d'une feuille sont convertis en actions de navigation entre interfaces.
- Les macros associées aux dessins ne sont jamais exécutées automatiquement : leur référence est conservée pour vérification.
- Ajout de régressions vérifiant la propagation de l'ancrage aux objets groupés et la lecture des dessins dans l'import navigateur.

Limites : les images, contrôles ActiveX, contrôles de formulaire et designers UserForm VBA restent inventoriés/conservés lorsqu'ils ne sont pas encore reproduits visuellement. Les événements VBA doivent être validés avant activation.
