import fs from 'node:fs';
import path from 'node:path';
import { convertWorkbook } from './converter.mjs';
import { mergeBerkiosProject, readBerkiosProject } from './project-merger.mjs';

const ALLOWED_ROLES = new Set(['workbook', 'vba-module', 'vba-workbook-events', 'vba-worksheet-events', 'vba-class', 'userform', 'berkios-project', 'linked-workbook']);

function resolveInside(root, relativePath) {
  if (typeof relativePath !== 'string' || !relativePath.trim()) throw new Error('Chemin de fichier absent dans le manifeste.');
  if (path.isAbsolute(relativePath)) throw new Error(`Chemin absolu interdit dans le manifeste : ${relativePath}`);
  const full = path.resolve(root, relativePath);
  const rel = path.relative(path.resolve(root), full);
  if (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) throw new Error(`Chemin sortant du dossier du bundle interdit : ${relativePath}`);
  return full;
}

/** Validate and import a bundle manifest. VBA is analyzed statically and never executed. */
export function inspectExcelBundle(manifestPath) {
  const absoluteManifest = path.resolve(manifestPath);
  const root = path.dirname(absoluteManifest);
  const manifest = JSON.parse(fs.readFileSync(absoluteManifest, 'utf8'));
  if (manifest.format !== 'berkios-excel-bundle' || manifest.version !== 1) {
    throw new Error('Format de manifeste non pris en charge (attendu : berkios-excel-bundle, version 1).');
  }
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) throw new Error('Le manifeste doit contenir une liste files non vide.');
  const diagnostics = [];
  const files = manifest.files.map((entry, index) => {
    if (!entry || !ALLOWED_ROLES.has(entry.role)) throw new Error(`Rôle inconnu à files[${index}] : ${entry?.role ?? '(absent)'}`);
    const fullPath = resolveInside(root, entry.path);
    const exists = fs.existsSync(fullPath) && fs.statSync(fullPath).isFile();
    if (!exists) {
      const message = `Fichier ${entry.required ? 'obligatoire' : 'facultatif'} absent : ${entry.path}`;
      diagnostics.push({ severity: entry.required ? 'error' : 'warning', code: entry.required ? 'BUNDLE_REQUIRED_FILE_MISSING' : 'BUNDLE_OPTIONAL_FILE_MISSING', path: entry.path, message });
      if (entry.required) throw new Error(message);
    }
    return { role: entry.role, path: entry.path, fullPath, required: Boolean(entry.required), exists };
  });
  const workbooks = files.filter(f => f.role === 'workbook' && f.exists);
  if (workbooks.length !== 1) throw new Error(`Le bundle doit référencer exactement un classeur existant (trouvé : ${workbooks.length}).`);
  return { manifest, root, files, workbook: workbooks[0], diagnostics };
}

export function importExcelBundle(manifestPath, options = {}) {
  const bundle = inspectExcelBundle(manifestPath);
  const present = bundle.files.filter(f => f.exists);
  const vbaSources = present.filter(f => f.role.startsWith('vba-')).map(f => f.fullPath);
  const userFormSources = present.filter(f => f.role === 'userform').map(f => f.fullPath);
  const linkedWorkbooks = present.filter(f => f.role === 'linked-workbook').map(f => f.fullPath);
  const projectFile = present.find(f => f.role === 'berkios-project');
  const output = options.output || path.join(bundle.root, `${path.basename(bundle.workbook.path, path.extname(bundle.workbook.path))}.imported.berkios.json`);
  const converted = convertWorkbook(bundle.workbook.fullPath, {
    output,
    name: options.name || bundle.manifest.name,
    vbaSources,
    userFormSources,
    linkedWorkbooks,
  });
  if (projectFile) {
    const associatedProject = readBerkiosProject(projectFile.fullPath);
    converted.project = mergeBerkiosProject(converted.project, associatedProject, projectFile.fullPath);
  }
  converted.project.excelImport.bundle = {
    manifest: path.basename(manifestPath),
    format: bundle.manifest.format,
    files: present.map(f => ({ role: f.role, path: f.path })),
    associatedBerkiosProject: projectFile?.path ?? null,
    diagnostics: bundle.diagnostics,
  };
  converted.project.updatedAt = new Date().toISOString();
  fs.writeFileSync(converted.outputPath, JSON.stringify(converted.project, null, 2) + '\n', 'utf8');
  return { ...converted, bundle: { manifest: bundle.manifest.name, files: present.length, vbaModules: vbaSources.length, userForms: userFormSources.length, linkedWorkbooks: linkedWorkbooks.length, diagnostics: bundle.diagnostics } };
}
