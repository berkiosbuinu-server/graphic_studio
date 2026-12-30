# BERKIOS GRAPHIC v0.7.152 — Première couche du traducteur VBA vers BERKIOS

## Changements
- Le traducteur statique VBA produit maintenant une représentation source BERKIOS structurée, avec le nom du module, le dialecte, le nombre de procédures, les événements reconnus, une mesure de couverture et des diagnostics par instruction.
- Prise en charge étendue des déclarations typées, affectations, références simples à Range/Cells, conditions, Select Case/Case, boucles For, While/Wend, Do Until, MsgBox, InputBox et fonctions de conversion courantes.
- Les modules `.bas`, `.cls` et `.vba` sélectionnés lors de l'import navigateur reçoivent une traduction intégrée dans `excelTranslation.macros[].translation` ; le code source original reste conservé.
- Les cellules Excel conservent des métadonnées supplémentaires : formats numériques, styles de base (police, remplissage, alignement, bordures), hyperliens, commentaires. Les feuilles conservent les cellules fusionnées, visibilité, dimensions des lignes/colonnes et filtres automatiques lorsque disponibles.
- Métadonnées d'import ajoutées pour l'option de calendrier 1904 et la liste des propriétés conservées.
- Les diagnostics restent attachés au projet pour que le développeur puisse corriger les éléments non traduits avant compilation.

## Limites importantes
- Cette version est une étape du traducteur, pas une compatibilité VBA complète. Les API Excel/COM, ActiveX, événements complexes, accès fichiers, erreurs VBA, références de bibliothèques, UserForms avancés et certaines constructions restent à adapter manuellement.
- Le code traduit est de la source BERKIOS candidate et n'est pas déclaré exécutable automatiquement. L'activation runtime nécessite une validation sémantique et le raccordement aux actions autorisées du moteur BERKIOS.
- La préservation des propriétés est best-effort et dépend des métadonnées réellement exposées par SheetJS et du format du classeur.
