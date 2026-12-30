/**
 * Analyse statique d'un UserForm VBA exporté (.frm, texte). Ne compile ni n'exécute rien.
 *
 * Le fichier .frm décrit la mise en page (blocs « Begin … End » imbriqués) puis le code-behind.
 * Unités du format : positions/tailles des contrôles en points ; ClientWidth/ClientHeight du formulaire en twips.
 * Les ressources binaires (.frx : images, listes) ne sont pas lues.
 */

const PT_TO_PX = 4 / 3;
const TWIP_TO_PX = 1 / 15;

function unquote(raw) {
  const v = raw.replace(/\s+'.*$/, '').trim();
  const q = /^"(.*)"$/s.exec(v);
  if (q) return q[1].replace(/""/g, '"');
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
}

function flatten(node, offsetX, offsetY, out, unitScale = PT_TO_PX) {
  for (const child of node.children) {
    const x = offsetX + (Number(child.props.Left) || 0) * unitScale;
    const y = offsetY + (Number(child.props.Top) || 0) * unitScale;
    out.push({
      type: child.type, name: child.name,
      caption: typeof child.props.Caption === 'string' ? child.props.Caption : (typeof child.props.Text === 'string' ? child.props.Text : ''),
      x: Math.round(x), y: Math.round(y),
      width: Math.round((Number(child.props.Width) || 0) * unitScale), height: Math.round((Number(child.props.Height) || 0) * unitScale),
      tabIndex: Number(child.props.TabIndex) || 0,
      // Propriétés fonctionnelles MSForms utiles à la fidélité d'import (connexion incluse).
      ...(child.props.PasswordChar != null && String(child.props.PasswordChar) !== '' ? { design: { passwordChar: String(child.props.PasswordChar) } } : {}),
      ...(child.props.MaxLength != null ? { maxLength: Number(child.props.MaxLength) || 0 } : {}),
      ...(child.props.MultiLine != null ? { multiLine: Boolean(child.props.MultiLine) } : {}),
      ...(child.props.Enabled != null ? { enabled: !/^(false|0)$/i.test(String(child.props.Enabled)) } : {}),
      ...(child.props.Visible != null ? { visible: !/^(false|0)$/i.test(String(child.props.Visible)) } : {}),
      ...(child.props.Value != null ? { value: child.props.Value } : {}),
    });
    if (child.children.length) flatten(child, x, y, out, unitScale);
  }
}

/** Extrait le corps des procédures `Private Sub nom_Evenement()` du code-behind, indexées par `nom_evenement` (minuscules). */
function extractHandlers(code) {
  const handlers = {};
  const lines = code.split('\n');
  let current = null; let body = [];
  for (const line of lines) {
    const start = /^\s*(?:Public\s+|Private\s+|Friend\s+)?Sub\s+(\w+)\s*\(/i.exec(line);
    if (start && !current) { current = start[1].toLowerCase(); body = []; continue; }
    if (current && /^\s*End\s+Sub\b/i.test(line)) { handlers[current] = body.join('\n'); current = null; continue; }
    if (current) body.push(line);
  }
  return handlers;
}

/**
 * @param {string} source contenu texte du fichier .frm
 * @param {string} [fileName]
 */
export function parseUserForm(source, fileName = '') {
  const lines = String(source ?? '').replace(/\r\n?/g, '\n').split('\n');
  const diagnostics = [];
  let form = null; const stack = []; let codeFrom = -1; let skipProperty = 0;
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (!s) continue;
    if (/^BeginProperty\b/i.test(s)) { skipProperty++; continue; }
    if (/^EndProperty\b/i.test(s)) { skipProperty = Math.max(0, skipProperty - 1); continue; }
    if (skipProperty) continue;
    let m;
    if (!form && (m = /^Begin\s+(?:\{[0-9A-Fa-f-]+\}\s+(\w+)|VB\.UserForm\s+(\w+))/i.exec(s))) {
      form = { type: 'UserForm', name: m[1] || m[2], props: {}, children: [], unitScale: m[2] ? TWIP_TO_PX : PT_TO_PX };
      stack.push(form); continue;
    }
    if (stack.length && (m = /^Begin\s+(?:VB|MSForms|Forms)\.(\w+?)(?:\.\d+)?\s+(\w+)/i.exec(s))) {
      const node = { type: m[1], name: m[2], props: {}, children: [] };
      stack.at(-1).children.push(node); stack.push(node); continue;
    }
    if (stack.length && /^End$/i.test(s)) {
      stack.pop();
      if (!stack.length) { codeFrom = i + 1; break; }
      continue;
    }
    if (stack.length) {
      // Les exports VBA autorisent plusieurs propriétés sur une même ligne, séparées par « : ».
      const parts = s.split(/:(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)/);
      for (const part of parts) { const prop = /^(\w+)\s*=\s*(.*)$/.exec(part.trim()); if (prop) stack.at(-1).props[prop[1]] = unquote(prop[2]); }
    }
  }
  if (!form) return { ok: false, name: fileName.replace(/\.frm$/i, ''), controls: [], handlers: {}, diagnostics: [{ code: 'USERFORM_FORMAT', message: `${fileName || 'Fichier'} : bloc « Begin {GUID} nom » introuvable ; ce n'est pas un UserForm exporté (.frm).` }] };
  const code = codeFrom >= 0 ? lines.slice(codeFrom).join('\n') : '';
  const controls = [];
  flatten(form, 0, 0, controls, form.unitScale);
  const clientW = Number(form.props.ClientWidth); const clientH = Number(form.props.ClientHeight);
  const width = clientW ? Math.round(clientW * TWIP_TO_PX) : Math.round((Number(form.props.Width) || 320) * PT_TO_PX);
  const height = clientH ? Math.round(clientH * TWIP_TO_PX) : Math.round((Number(form.props.Height) || 240) * PT_TO_PX);
  if (/\.frx"/i.test(String(form.props.OleObjectBlob ?? ''))) diagnostics.push({ code: 'USERFORM_FRX_NOT_READ', form: form.name, message: `${form.name} : les ressources binaires (.frx : images, listes) ne sont pas lues.` });
  return {
    ok: true, name: form.name, caption: typeof form.props.Caption === 'string' ? form.props.Caption : form.name,
    width, height, controls, handlers: extractHandlers(code), code, diagnostics,
  };
}
