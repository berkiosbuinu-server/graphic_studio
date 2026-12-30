# Décodeur du designer MSForms (UserForm) — `src/msforms-designer.mjs`

## Objectif
Transformer les flux binaires du designer d'un UserForm (`f`, `o`, `\x03VBFrame` de `vbaProject.bin`) en contrôles, positions, légendes et polices, sans exécuter de code et sans Excel. Résout la limite « le designer MSForms n'est pas décodé » des notes v0.7.199 / v0.7.236 / v0.7.240.

## API
- `decodeMsFormsDesigner({ f, o, vbFrame }, opts)` → formulaire, police, image de fond, contrôles, diagnostics.
- `decodeUserFormDesigners(designers)` → accepte directement `readVbaProject(...).designers` (Map nom → résultat).
- `buildFrmSource(decoded, { codeBehind })` → texte `.frm` lisible par `parseUserForm` : la chaîne d'import existante (interface-generator, événements) est réutilisée telle quelle.
- `hiMetricToPoints`, `hiMetricToPx`, `parseVbFrame`.
- Aucune dépendance (ni `cfb`, ni `node:*`) : utilisable par l'import navigateur.

## Raccordement (appliqué en v0.7.243 par `src/userform-binary-import.mjs`, voir RELEASE_NOTES_v0.7.243)
Exemple initial proposé (conservé pour mémoire) :
Dans `converter.mjs`, à l'endroit où `inspectUserFormDesigners(...)` est appelé :
```js
import { decodeUserFormDesigners, buildFrmSource } from './msforms-designer.mjs';
const decodedForms = decodeUserFormDesigners(vbaExtraction.designers || []);
for (const module of vbaExtraction.modules.filter(m => m.kind === 'form')) {
  const decoded = decodedForms.get(module.name);
  if (decoded?.ok) { const { source } = buildFrmSource(decoded, { codeBehind: module.source }); /* → même chemin que les .frm fournis */ }
}
```
Les diagnostics `decoded.diagnostics` doivent être ajoutés à ceux de l'import ; la famille de couverture `vba` ne passe à `imported` que si aucun diagnostic `warning`/`error` ne subsiste.

## Vérifié sur un classeur réel (FACTURE_AUTOMATISEE.xlsm, produit par Excel)
- En-tête FormControl, objets StdFont / StdPicture repérés par GUID, image JPEG (3000×2000).
- Table des sites : profondeurs/types compressés, 5 enregistrements dont la somme égale exactement `CbSites` (220).
- Site : Name, ID, BitFlags, ObjectStreamSize, TabIndex, ClsidCacheIndex, Position.
- Classes : CommandButton (17), Label (21), TextBox (23).
- Flux `o` : légende, taille (stockée APRÈS la légende), police ; la somme des `ObjectStreamSize` égale la longueur de `o` (316).
- Cohérence géométrique : positions HiMetric → points entiers (18, 54, 162, 210 pt), tous les contrôles dans la fenêtre.

## Non vérifié — conservé en brut et signalé (jamais deviné)
- Autres classes (CheckBox, ComboBox, ListBox, Frame, MultiPage, Image…) : type `Unknown` + `OFORMS_CLASS_UNVERIFIED`.
- Propriétés de site au-delà du jeu vérifié (Tag, aide, groupe, ControlSource, RowSource) : site gardé en base64, `OFORMS_SITE_PROPERTY_UNSUPPORTED`.
- Propriétés de Label/CommandButton au-delà de Caption/Size : `OFORMS_CONTROL_PROPERTY_UNSUPPORTED` (ForeColor, BackColor, VariousPropertyBits, PicturePosition sont lus mais marqués `unverified`).
- TextBox : seule la combinaison observée (masque 0x80000101) est reconnue ; la taille vient des 8 derniers octets (heuristique cohérente avec la mise en page) ; Text, MaxLength, PasswordChar, etc. restent bruts (`dataBlockHex`).
- Taille de police en points : indicative (`sizeVerified: false`).
- Contrôles imbriqués (Frame/MultiPage), classes personnalisées (`SiteClassInfo`), DesignExData : signalés/conservés, non interprétés.
- Propriétés du formulaire lui-même (couleurs, bordure…) : seules celles du texte `VBFrame` sont exposées.
- Le `.frx` n'est pas produit : l'image de fond est disponible dans `decoded.picture.bytes`.

## Tests
`node --test tests/msforms-designer.test.mjs` : 20 tests. Fixture : flux réels de `UserForm1` (`tests/fixtures/facture-userform1/`) ; seule l'image JPEG (943 Ko) est tronquée à son en-tête et son champ de taille corrigé, tous les autres octets sont ceux d'Excel.
Éprouvés par mutation (ordre légende/taille, alignements, bit de compression, conversion d'unité, lecture JPEG, classe inconnue, bits non vérifiés) : 8 des 9 mutations font échouer au moins un test. Seul l'alignement sur 4 octets AVANT le nom d'un site n'est pas couvert (le bloc fixe est déjà aligné dans la fixture).

## À faire pour élargir la couverture
Ajouter des fixtures produites par Excel contenant : CheckBox/OptionButton, ComboBox/ListBox (RowSource), Frame/MultiPage, TextBox avec PasswordChar/MultiLine, couleurs personnalisées. Chaque nouvelle combinaison doit être validée contre l'export `.frm` obtenu par `tools/excel-vba/export-vba-project.ps1` avant d'être déclarée vérifiée.
