import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { decodeMsFormsDesigner, decodeUserFormDesigners, buildFrmSource, parseVbFrame, hiMetricToPoints, hiMetricToPx } from '../src/msforms-designer.mjs';
import { parseUserForm } from '../src/userform-parser.mjs';

/**
 * Fixture : flux réels du UserForm1 de FACTURE_AUTOMATISEE.xlsm (produit par Excel).
 * Seule l'image JPEG de fond (943 Ko) est tronquée à son en-tête (dimensions réelles 3000×2000) ;
 * le champ de taille de l'image est corrigé, tous les autres octets sont ceux d'Excel.
 */
const dir = fileURLToPath(new URL('./fixtures/facture-userform1/', import.meta.url));
const read = name => new Uint8Array(fs.readFileSync(dir + name));
const streams = () => ({ f: read('UserForm1.f.bin'), o: read('UserForm1.o.bin'), vbFrame: read('UserForm1.VBFrame.bin') });

const CODE_BEHIND = `Attribute VB_Name = "UserForm1"
Private Sub CommandButton1_Click()
Dim Tableau As ListObject
Set Tableau = Sheets("PARAMETRE").ListObjects("UTILISATEUR")
If Utilisateur Is Nothing Then
MsgBox "Nom incorect !", vbCritical
Exit Sub
End If
Unload Me
End Sub

Private Sub UserForm_QueryClose(Cancel As Integer, CloseMode As Integer)
If CloseMode = 0 Then Application.Quit
End Sub`;

test('décode le formulaire réel sans erreur ni avertissement', () => {
  const result = decodeMsFormsDesigner(streams());
  assert.equal(result.ok, true);
  assert.equal(result.formName, 'UserForm1');
  assert.deepEqual(result.diagnostics.filter(d => d.severity !== 'info'), []);
  assert.equal(result.formHeader.version, '4.0');
});

test('lit la légende, la taille et la position de démarrage depuis VBFrame', () => {
  const { form } = decodeMsFormsDesigner(streams());
  assert.equal(form.guid, '{C62A69F0-16DC-11CE-9E98-00AA00574A4F}');
  assert.equal(form.caption, "      CONNEXION D'UTILISATEUR"); // espaces de tête conservés
  assert.equal(form.clientWidthTwips, 7785);
  assert.equal(form.clientHeightTwips, 5850);
  assert.equal(form.props.StartUpPosition, 1);
});

test('retrouve les 5 contrôles, leurs noms, types et ordre de tabulation', () => {
  const { controls } = decodeMsFormsDesigner(streams());
  assert.deepEqual(controls.map(c => [c.name, c.type, c.tabIndex, c.id]), [
    ['Label1', 'Label', 0, 1], ['Label2', 'Label', 1, 2], ['NOM', 'TextBox', 2, 3], ['MOTDEPASSE', 'TextBox', 3, 4], ['CommandButton1', 'CommandButton', 4, 5],
  ]);
  // Les noms de champs sont ceux utilisés par le code-behind (NOM.Value, MOTDEPASSE.Value).
  assert.ok(controls.every(c => c.depth === 0 && c.decoded));
});

test('légendes décodées exactement (espace de tête de Label1 compris)', () => {
  const byName = Object.fromEntries(decodeMsFormsDesigner(streams()).controls.map(c => [c.name, c]));
  assert.equal(byName.Label1.caption, " NOM D'UTILISATEUR");
  assert.equal(byName.Label2.caption, 'MOT DE PASSE');
  assert.equal(byName.CommandButton1.caption, 'SE CONNECTER');
  assert.equal(byName.NOM.caption, null);
});

test('positions et tailles en HiMetric, converties en points entiers (cohérence de mise en page)', () => {
  const byName = Object.fromEntries(decodeMsFormsDesigner(streams()).controls.map(c => [c.name, c]));
  assert.deepEqual([byName.Label1.left, byName.Label1.top, byName.Label1.width, byName.Label1.height], [635, 1905, 5715, 847]);
  assert.deepEqual([byName.NOM.left, byName.NOM.top, byName.NOM.width, byName.NOM.height], [7408, 1905, 5080, 847]);
  assert.deepEqual([byName.CommandButton1.left, byName.CommandButton1.top, byName.CommandButton1.width, byName.CommandButton1.height], [3387, 6985, 6350, 1058]);
  assert.equal(Math.round(hiMetricToPoints(635)), 18);
  assert.equal(Math.round(hiMetricToPoints(5715)), 162);
  assert.equal(hiMetricToPx(5715), 216);
  // Tous les contrôles tiennent dans la fenêtre : 7785 twips = 389,25 pt ; 5850 twips = 292,5 pt.
  for (const c of Object.values(byName)) {
    assert.ok(hiMetricToPoints(c.left + c.width) <= 7785 / 20, `${c.name} déborde en largeur`);
    assert.ok(hiMetricToPoints(c.top + c.height) <= 5850 / 20, `${c.name} déborde en hauteur`);
  }
  // Aucun chevauchement entre Label1 et NOM (même rangée).
  assert.ok(byName.Label1.left + byName.Label1.width <= byName.NOM.left);
});

test('polices : formulaire (StdFont) et contrôles', () => {
  const result = decodeMsFormsDesigner(streams());
  assert.deepEqual({ name: result.font.name, sizePt: result.font.sizePt, weight: result.font.weight }, { name: 'Tahoma', sizePt: 8.25, weight: 400 });
  for (const c of result.controls) { assert.equal(c.font.name, 'Tahoma'); assert.equal(c.font.weight, 700); assert.equal(c.font.bold, true); }
  const button = result.controls.find(c => c.name === 'CommandButton1');
  assert.equal(button.font.paragraphAlign, 3);
  assert.equal(button.font.sizeVerified, false); // la taille en points reste indicative
});

test('image de fond : format et dimensions réelles, octets exposés', () => {
  const { picture } = decodeMsFormsDesigner(streams());
  assert.equal(picture.format, 'jpeg');
  assert.deepEqual([picture.width, picture.height], [3000, 2000]);
  assert.equal(picture.bytes.length, picture.byteLength);
  assert.deepEqual([...picture.bytes.subarray(0, 3)], [0xff, 0xd8, 0xff]);
  assert.equal(decodeMsFormsDesigner(streams(), { includePictureBytes: false }).picture.bytes, null);
});

test('TextBox décodée selon MorphDataControl : VariousPropertyBits par défaut + taille, sans repli heuristique', () => {
  const { controls, diagnostics } = decodeMsFormsDesigner(streams());
  const nom = controls.find(c => c.name === 'NOM');
  assert.equal(nom.properties.variousPropertyBits, 0x2c80481b);
  assert.equal(nom.properties.sizeSource, undefined);
  assert.equal(diagnostics.filter(d => d.code === 'OFORMS_TEXTBOX_PARTIAL').length, 0);
  assert.ok(diagnostics.some(d => d.code === 'OFORMS_DESIGNER_EXTRA_PRESERVED'));
});

test('les octets bruts de chaque site et de chaque contrôle sont conservés (reconstruction ultérieure possible)', () => {
  const { controls } = decodeMsFormsDesigner(streams());
  const o = streams().o; let total = 0;
  for (const c of controls) {
    assert.equal(Buffer.from(c.rawObjectBase64, 'base64').length, c.objectStreamSize);
    total += c.objectStreamSize;
  }
  assert.equal(total, o.length); // 72 + 64 + 56 + 56 + 68
  // 4 octets d'en-tête + cb de chaque site : 44, 44, 36, 44, 48 (+ 4 octets de profondeurs = CbSites 220).
  assert.deepEqual(controls.map(c => Buffer.from(c.rawSiteBase64, 'base64').length), [44, 44, 36, 44, 48]);
});

test('l’entrée n’est jamais modifiée', () => {
  const s = streams(); const copy = { f: s.f.slice(), o: s.o.slice(), vbFrame: s.vbFrame.slice() };
  decodeMsFormsDesigner(s);
  assert.deepEqual(s.f, copy.f); assert.deepEqual(s.o, copy.o); assert.deepEqual(s.vbFrame, copy.vbFrame);
});

test('aller-retour : le .frm reconstruit est lu par parseUserForm de l’import existant', () => {
  const decoded = decodeMsFormsDesigner(streams());
  const { source, emitted, skipped } = buildFrmSource(decoded, { codeBehind: CODE_BEHIND });
  assert.deepEqual(emitted, ['Label1', 'Label2', 'NOM', 'MOTDEPASSE', 'CommandButton1']);
  assert.deepEqual(skipped, []);
  const parsed = parseUserForm(source, 'UserForm1.frm');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.name, 'UserForm1');
  assert.equal(parsed.caption, "      CONNEXION D'UTILISATEUR");
  assert.deepEqual([parsed.width, parsed.height], [519, 390]); // 7785 / 15, 5850 / 15
  assert.deepEqual(parsed.controls.map(c => [c.type, c.name, c.x, c.y, c.width, c.height, c.tabIndex]), [
    ['Label', 'Label1', 24, 72, 216, 32, 0],
    ['Label', 'Label2', 24, 144, 216, 32, 1],
    ['TextBox', 'NOM', 280, 72, 192, 32, 2],
    ['TextBox', 'MOTDEPASSE', 280, 144, 192, 32, 3],
    ['CommandButton', 'CommandButton1', 128, 264, 240, 40, 4],
  ]);
  assert.equal(parsed.controls.find(c => c.name === 'CommandButton1').caption, 'SE CONNECTER');
  assert.ok(Object.keys(parsed.handlers).includes('commandbutton1_click'));
  assert.ok(Object.keys(parsed.handlers).includes('userform_queryclose'));
  assert.equal(parsed.diagnostics.length, 0);
});

test('accepte la forme renvoyée par readVbaProject (chemins variés, flux \\x03VBFrame)', () => {
  const s = streams();
  const designers = [
    { formName: 'UserForm1', path: 'UserForm1/\u0001CompObj', content: new Uint8Array(97) },
    { formName: 'UserForm1', path: 'VBA/UserForm1/f', content: s.f },
    { formName: 'UserForm1', path: '/UserForm1/o', content: s.o },
    { formName: 'UserForm1', path: 'UserForm1\\\u0003VBFrame', content: s.vbFrame },
    { formName: 'AutreForm', path: 'AutreForm/o', content: s.o },
  ];
  const map = decodeUserFormDesigners(designers);
  assert.deepEqual([...map.keys()], ['UserForm1', 'AutreForm']);
  assert.equal(map.get('UserForm1').controls.length, 5);
  assert.equal(map.get('UserForm1').ok, true);
  assert.equal(map.get('AutreForm').ok, false); // pas de flux f
  assert.ok(map.get('AutreForm').diagnostics.some(d => d.code === 'OFORMS_STREAM_F_MISSING'));
  // contenu en base64 (manifeste de conversion)
  const b64 = designers.map(d => ({ ...d, content: Buffer.from(d.content).toString('base64') }));
  assert.equal(decodeUserFormDesigners(b64).get('UserForm1').controls.length, 5);
});

test('VBFrame : apostrophe dans une chaîne distincte d’un commentaire', () => {
  const frame = parseVbFrame("VERSION 5.00\r\nBegin {C62A69F0-16DC-11CE-9E98-00AA00574A4F} F1 \r\n   Caption = \"L'ami\"\r\n   StartUpPosition = 1  'CenterOwner\r\nEnd\r\n");
  assert.equal(frame.props.Caption, "L'ami");
  assert.equal(frame.props.StartUpPosition, 1);
  assert.equal(parseVbFrame(null).name, null);
});

// ---------------------------------------------------------------------------------------------
// Robustesse : jamais d'exception, diagnostics explicites, rien d'inventé
// ---------------------------------------------------------------------------------------------
test('entrées absentes, vides ou aléatoires : pas d’exception, ok = false', () => {
  for (const input of [undefined, {}, { f: new Uint8Array(0) }, { f: new Uint8Array(7) }, { f: Uint8Array.from({ length: 300 }, (_, i) => (i * 37 + 11) & 0xff) }]) {
    const result = decodeMsFormsDesigner(input);
    assert.equal(typeof result.ok, 'boolean');
    assert.ok(Array.isArray(result.controls));
    if (!result.ok) assert.ok(result.diagnostics.some(d => d.severity === 'error'));
  }
});

test('flux f tronqué à toutes les longueurs : jamais d’exception', () => {
  const s = streams();
  for (let n = 0; n < s.f.length; n += 7) {
    const result = decodeMsFormsDesigner({ ...s, f: s.f.subarray(0, n) });
    assert.ok(result.diagnostics.length >= 0 && Array.isArray(result.controls));
  }
});

test('flux o tronqué ou manquant : contrôles listés, données absentes signalées', () => {
  const s = streams();
  const missing = decodeMsFormsDesigner({ f: s.f, vbFrame: s.vbFrame });
  assert.equal(missing.controls.length, 5);
  assert.ok(missing.diagnostics.some(d => d.code === 'OFORMS_STREAM_O_MISSING'));
  assert.ok(missing.controls.every(c => c.caption === null && c.width === null));
  const short = decodeMsFormsDesigner({ ...s, o: s.o.subarray(0, 150) });
  assert.ok(short.diagnostics.some(d => d.code === 'OFORMS_STREAM_O_SHORT'));
  assert.ok(short.diagnostics.some(d => d.code === 'OFORMS_STREAM_O_SIZE_MISMATCH'));
  assert.equal(short.controls[0].caption, " NOM D'UTILISATEUR");
});

test('classe de contrôle inconnue : type Unknown, avertissement, non reconstruit dans le .frm', () => {
  const s = streams(); const f = s.f.slice();
  // CommandButton1 : ClsidCacheIndex 17 -> 99 (octet 0x11 du dernier site).
  const sites = [...f].map((b, i) => (b === 0x11 && f[i + 1] === 0x00 && f[i + 2] === 0x43 && f[i + 3] === 0x6f) ? i : -1).filter(i => i >= 0);
  assert.equal(sites.length, 1, 'site CommandButton1 introuvable dans la fixture');
  f[sites[0]] = 99;
  const result = decodeMsFormsDesigner({ ...s, f });
  const button = result.controls.find(c => c.name === 'CommandButton1');
  assert.equal(button.type, 'Unknown');
  assert.equal(button.caption, null);
  assert.ok(result.diagnostics.some(d => d.code === 'OFORMS_CLASS_UNVERIFIED' && d.classIndex === 99));
  const frm = buildFrmSource(result);
  assert.deepEqual(frm.skipped.map(c => c.name), ['CommandButton1']);
  assert.ok(!/CommandButton1 \n/.test(frm.source.replace(/'.*\n/g, '')));
});

test('propriété de site non vérifiée : site conservé en brut, signalé, sans nom deviné', () => {
  const s = streams(); const f = s.f.slice();
  // Premier site : SitePropMask 0x1f5 -> 0x3f5 (ajoute le bit 9, GroupID, non vérifié).
  const pos = [...f].findIndex((b, i) => b === 0xf5 && f[i + 1] === 0x01 && f[i + 2] === 0 && f[i + 3] === 0 && f[i + 4] === 0x06);
  assert.ok(pos > 0);
  f[pos + 1] = 0x03;
  const result = decodeMsFormsDesigner({ ...s, f });
  const first = result.controls[0];
  assert.equal(first.decoded, false);
  assert.equal(first.name, null);
  assert.ok(first.rawSiteBase64.length > 0);
  assert.ok(result.diagnostics.some(d => d.code === 'OFORMS_SITE_PROPERTY_UNSUPPORTED' && d.bits.includes(9)));
  assert.equal(result.controls.length, 5);
});

test('taille de bloc de sites incohérente : avertissement explicite', () => {
  const s = streams(); const f = s.f.slice();
  const pos = [...f].findIndex((b, i) => b === 0x05 && f[i + 1] === 0 && f[i + 2] === 0 && f[i + 3] === 0 && f[i + 4] === 0xdc && f[i + 5] === 0);
  assert.ok(pos > 0);
  f[pos + 4] = 0xd0; // CbSites 220 -> 208
  const result = decodeMsFormsDesigner({ ...s, f });
  assert.ok(result.diagnostics.some(d => d.code === 'OFORMS_SITE_BLOCK_SIZE_MISMATCH'));
});

test('propriété de contrôle non prise en charge (Label avec image, bit 10) : légende non devinée', () => {
  const s = streams(); const o = s.o.slice();
  o[4] = 0x28; o[5] = 0x04; // masque du premier Label 0x28 -> 0x428 (image)
  const result = decodeMsFormsDesigner({ ...s, o });
  const label = result.controls[0];
  assert.equal(label.caption, null);
  assert.equal(label.decoded, false);
  assert.ok(result.diagnostics.some(d => d.code === 'OFORMS_CONTROL_PROPERTY_UNSUPPORTED' && d.control === 'Label1'));
});

test('formulaire : propriétés du FormControl décodées (image étirée, couleurs par défaut, taille affichée)', async () => {
  const { oleColorToHex } = await import('../src/msforms-designer.mjs');
  const decoded = decodeMsFormsDesigner(streams());
  assert.equal(decoded.formProps.nextAvailableId, 5);
  assert.equal(decoded.formProps.pictureSizeMode, 1); // étirer
  assert.equal(decoded.formProps.backColor, undefined); // défaut : 0x8000000F
  assert.equal(oleColorToHex(0x8000000f), '#f0f0f0');
  assert.equal(oleColorToHex(0x00ff8000), '#0080ff'); // 0x00BBGGRR
});

test('police des contrôles : FontHeight en vingtièmes de point', () => {
  const { controls } = decodeMsFormsDesigner(streams());
  assert.equal(controls[0].font.sizePt, 14.25);
  assert.equal(controls[0].font.bold, true);
});
