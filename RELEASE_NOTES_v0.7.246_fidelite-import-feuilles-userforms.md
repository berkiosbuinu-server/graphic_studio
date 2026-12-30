# BERKIOS GRAPHIC v0.7.246 — Import fidèle des feuilles et des UserForms

## Feuilles (mode de navigation « manuelle »)
- **Champs de saisie** : une cellule *déverrouillée* (`locked="0"`), sans formule, avec cadre (ou, dans une feuille protégée, renseignée/colorée) devient un composant `input` lié à sa cellule (`excelBinding`). Type déduit du format (date, nombre). Nom et libellé repris du texte voisin (gauche, sinon au-dessus). FACTURE : N° facture, Date, Téléphone, Nom du client + 5 cases Code.
- **Bordures** lues dans `xl/styles.xml` (fines, épaisses, pointillés `dashed`/`mediumDashed`, doubles) et rendues par côté ; les filets pointillés sont fusionnés en un seul composant.
- Police, souligné, italique, alignement vertical (bas par défaut comme Excel) et retrait de la cellule.
- **Zones de texte / formes** : taille, gras, italique, couleur (RVB ou thème) et police d'origine (ex. « ANNULER » en rouge).
- Cellules vides à bordures ou déverrouillées (absentes de SheetJS) lues dans le paquet : `sheet.blankCells`, `sheet.protected`.

## UserForms
- Décodage spec-conforme (MS-OFORMS) du FormControl : couleur de fond, image de fond (mode étiré/zoom/taille réelle, alignement, mosaïque), bordure.
- Label / CommandButton : ForeColor, BackColor, VariousPropertyBits (transparence), bordure, effet, accélérateur. TextBox (MorphData) : couleurs, MaxLength, PasswordChar, bordure.
- Police des contrôles : taille en vingtièmes de point (285 → 14,25 pt).
- L'interface modale reprend le fond, l'image, les couleurs, polices et bordures ; champ mot de passe (`inputKind: password`).

## Studio
`WidgetStyle` : `borderStyle`, `borderSides`, `fontFamily`, `fontStyle`, `textDecoration`, `verticalAlign`, `paddingLeft` ; `CanvasSettings` : `backgroundImage/Size/Position/Repeat`. Le générateur du Studio reste identique à celui du moteur.

## Limites
- Non vérifié sur le classeur réel de bout en bout : `cfb`/`xlsx` indisponibles dans l'environnement de préparation (rejoué avec le vrai XML de FACTURE, les vrais flux du UserForm1 et un lecteur de cellules de substitution). À valider en important FACTURE_AUTOMATISEE.xlsm.
- Taille de police des contrôles UserForm : unité déduite de la mise en page réelle, non confirmée par la spécification.
- Compilateurs web/Flutter : bordures par côté, pointillés et image de fond non encore reproduits.
- Mode « automatique » : inchangé (contenu généré).
- Tests moteur : 377 (369 réussis) ; les 8 échecs sont ceux de la v0.7.244 (paquets `cfb`/`xlsx`, COUNTIF, VLOOKUP). Studio non exécuté (dépendances absentes).
