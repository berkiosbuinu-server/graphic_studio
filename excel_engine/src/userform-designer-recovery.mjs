/**
 * Récupération conservatrice d'indices des designers MSForms stockés dans vbaProject.bin.
 * Ce module ne prétend pas décoder le format binaire MS-OFORMS : il inventorie les chaînes
 * et signatures vérifiables pour guider la reconstruction sans inventer de contrôles.
 */
const CONTROL_TYPES = [
  'UserForm', 'Label', 'TextBox', 'ComboBox', 'ListBox', 'CommandButton', 'CheckBox',
  'OptionButton', 'ToggleButton', 'Frame', 'MultiPage', 'Page', 'ScrollBar', 'SpinButton',
  'Image', 'TabStrip', 'RefEdit'
];
const PROPERTY_NAMES = [
  'Caption', 'Name', 'Left', 'Top', 'Width', 'Height', 'Visible', 'Enabled', 'TabIndex',
  'Text', 'Value', 'List', 'RowSource', 'ColumnCount', 'BoundColumn', 'ControlSource',
  'BackColor', 'ForeColor', 'Font', 'Picture', 'PicturePosition', 'MultiSelect'
];
function printableStrings(bytes, encoding) {
  const out = [];
  let current = '';
  const flush = () => { if (current.length >= 3) out.push(current); current = ''; };
  if (encoding === 'utf16le') {
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const n = bytes[i] | (bytes[i + 1] << 8);
      if (n >= 32 && n <= 126 || n >= 160 && n <= 255) current += String.fromCharCode(n);
      else flush();
    }
  } else {
    for (const n of bytes) {
      if (n >= 32 && n <= 126 || n >= 160 && n <= 255) current += String.fromCharCode(n);
      else flush();
    }
  }
  flush();
  return out;
}
function unique(values) { return [...new Set(values)]; }

/** @param {Array<{formName:string,path:string,content:Uint8Array|string}>} designers */
export function inspectUserFormDesigners(designers = [], modules = []) {
  const moduleByName = new Map(modules.filter(m => m.kind === 'form').map(m => [m.name.toLowerCase(), m]));
  const forms = new Map();
  for (const item of designers) {
    const formName = String(item.formName || 'Formulaire inconnu');
    const bytes = typeof item.content === 'string' ? Uint8Array.from(Buffer.from(item.content, 'base64')) : Uint8Array.from(item.content || []);
    const strings = unique([...printableStrings(bytes, 'utf16le'), ...printableStrings(bytes, 'latin1')]);
    const lower = strings.join('\n').toLowerCase();
    const controlHints = CONTROL_TYPES.filter(type => new RegExp(`(^|[^a-z])${type.toLowerCase()}([^a-z]|$)`).test(lower));
    const propertyHints = PROPERTY_NAMES.filter(prop => new RegExp(`(^|[^a-z])${prop.toLowerCase()}([^a-z]|$)`).test(lower));
    const usefulStrings = strings.filter(s => /[a-z]/i.test(s) && s.length <= 160).slice(0, 250);
    if (!forms.has(formName)) forms.set(formName, { name: formName, streams: [], controlTypeHints: [], propertyHints: [], stringCandidates: [], codeBehindPresent: Boolean(moduleByName.get(formName.toLowerCase())?.hasCode), reconstructionStatus: 'binary-designer-not-decoded' });
    const form = forms.get(formName);
    form.streams.push({ path: item.path, bytes: bytes.length, sha256: null });
    form.controlTypeHints = unique([...form.controlTypeHints, ...controlHints]);
    form.propertyHints = unique([...form.propertyHints, ...propertyHints]);
    form.stringCandidates = unique([...form.stringCandidates, ...usefulStrings]).slice(0, 300);
  }
  return {
    status: designers.length ? 'evidence-extracted-controls-unverified' : 'no-binary-designers',
    forms: [...forms.values()],
    note: designers.length
      ? 'Les chaînes et signatures sont des indices de récupération, pas un décodage fiable du designer MSForms. Les positions, dimensions, valeurs de listes et liens de ressources ne sont pas certifiés ; ne pas générer de contrôles à partir de ces indices seuls.'
      : 'Aucun flux de designer binaire fourni. Rechercher des fichiers .frm/.frx exportés ou vérifier le projet VBA.',
  };
}
