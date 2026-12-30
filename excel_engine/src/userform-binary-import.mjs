/**
 * Import direct des UserForms depuis les flux binaires du designer (vbaProject.bin).
 *
 * Remplace l'étape « exporter les .frm/.frx avec Excel » : le décodeur MS-OFORMS
 * (`msforms-designer.mjs`) lit les flux `f` / `o` / `VBFrame`, `buildFrmSource` les remet
 * sous forme de texte .frm, et `parseUserForm` (chaîne d'import existante) en tire les contrôles.
 * Aucun Excel, aucune macro exécutée : le même code tourne dans le Studio, le navigateur et la CLI.
 *
 * Règle de prudence : un formulaire n'est « complet » que si tous ses contrôles sont décodés et
 * qu'aucun diagnostic `warning`/`error` ne subsiste. Sinon l'import le signale et conserve les flux bruts.
 */
import { decodeUserFormDesigners, buildFrmSource } from './msforms-designer.mjs';
import { parseUserForm } from './userform-parser.mjs';
import { formTheme, controlTheme } from './userform-theme.mjs';

function withForm(diagnostic, formName) {
  return { form: formName, ...diagnostic };
}

/**
 * @param {{ designers?: Array<{formName:string, path:string, content:Uint8Array}>, modules?: Array<any>, project?: {codepage?: number} }} vbaExtraction
 * @returns {{ forms: Map<string, any>, diagnostics: Array<any>, summary: Array<any> }}
 *   forms : nom (minuscules) → { parsed, decoded, complete, emitted, skipped, diagnostics }
 */
export function decodeBinaryUserForms(vbaExtraction) {
  const forms = new Map();
  const diagnostics = [];
  const summary = [];
  const designers = vbaExtraction?.designers || [];
  if (!designers.length) return { forms, diagnostics, summary };

  let decodedByForm;
  try {
    decodedByForm = decodeUserFormDesigners(designers, { codepage: vbaExtraction.project?.codepage });
  } catch (error) {
    diagnostics.push({ severity: 'warning', code: 'OFORMS_DECODE_FAILED', message: `Décodage des designers UserForm impossible (${error.message}) ; les flux binaires sont conservés.` });
    return { forms, diagnostics, summary };
  }

  const modulesByName = new Map((vbaExtraction.modules || []).map(m => [String(m.name).toLowerCase(), m]));
  for (const [formName, decoded] of decodedByForm) {
    const module = modulesByName.get(String(formName).toLowerCase());
    const formDiagnostics = (decoded.diagnostics || []).map(d => withForm(d, formName));
    let parsed = null; let emitted = []; let skipped = [];
    if (decoded.ok) {
      try {
        const built = buildFrmSource(decoded, { codeBehind: module?.source || '' });
        emitted = built.emitted; skipped = built.skipped;
        parsed = parseUserForm(built.source, `${formName}.frm`);
        formDiagnostics.push(...(parsed.diagnostics || []).map(d => withForm(d, formName)));
        if (!parsed.ok) parsed = null;
      } catch (error) {
        formDiagnostics.push({ severity: 'warning', code: 'OFORMS_FRM_REBUILD_FAILED', form: formName, message: `UserForm « ${formName} » : reconstruction impossible (${error.message}).` });
      }
    } else {
      formDiagnostics.push({ severity: 'warning', code: 'OFORMS_FORM_NOT_DECODED', form: formName, message: `UserForm « ${formName} » : designer binaire non décodé.` });
    }
    const blocking = formDiagnostics.some(d => d.severity === 'warning' || d.severity === 'error');
    const complete = Boolean(parsed) && skipped.length === 0 && !blocking;
    if (parsed) {
      parsed.origin = 'vbaProject.bin';
      parsed.designerPresent = true;
      parsed.designerDecoded = true;
      parsed.designerComplete = complete;
      // L'image de fond (.frx) n'est pas produite en .frx : elle reste exploitable ici.
      // Thème : fond (couleur + image) du formulaire, couleurs/police/bordures de chaque contrôle.
      parsed.theme = formTheme(decoded);
      const designByName = new Map(decoded.controls.filter(c => c.name).map(c => [c.name.toLowerCase(), controlTheme(c)]));
      for (const control of parsed.controls) { const design = designByName.get(String(control.name).toLowerCase()); if (design) control.design = design; }
      if (decoded.picture?.bytes) parsed.backgroundPicture = { format: decoded.picture.format, width: decoded.picture.width, height: decoded.picture.height, byteLength: decoded.picture.byteLength };
    }
    if (skipped.length) formDiagnostics.push({ severity: 'warning', code: 'OFORMS_CONTROLS_NOT_RECONSTRUCTED', form: formName, message: `UserForm « ${formName} » : ${skipped.length} contrôle(s) non reconstruit(s) (${skipped.map(c => `${c.type}${c.name ? ` ${c.name}` : ''}`).join(', ')}) ; voir les diagnostics du décodeur.` });
    forms.set(String(formName).toLowerCase(), { parsed, decoded, complete, emitted, skipped, diagnostics: formDiagnostics });
    diagnostics.push(...formDiagnostics.filter(d => d.severity !== 'info'));
    summary.push({ name: formName, decoded: Boolean(parsed), complete, controlsRebuilt: emitted.length, controlsSkipped: skipped.length });
  }
  return { forms, diagnostics, summary };
}
