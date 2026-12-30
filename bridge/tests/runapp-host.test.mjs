import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startRunAppHost, findRunnerBinary } from '../runapp-host.mjs';
import { buildRunAppPackage } from '../../excel_engine/src/runapp-package.mjs';

const binary = findRunnerBinary();
const fixture = process.env.BERKIOS_RUNAPP_FIXTURE_XLSX; // classeur .xlsx de test (optionnel)
const skip = !binary || !fixture ? 'excelpro-runner ou BERKIOS_RUNAPP_FIXTURE_XLSX absent' : false;

test('RunApp : le VBA importé s’exécute tel quel et l’état survit au redémarrage', { skip }, async () => {
  const vba = 'Attribute VB_Name = "Mod1"\nSub Ecrire()\n    Worksheets("Calc").Range("D10").Value = 42\n    MsgBox "ecrit"\nEnd Sub\n';
  const project = { name: 'T', excelImport: { original: { fileName: 'a.xlsx', storage: 'embedded-base64', contentBase64: fs.readFileSync(fixture).toString('base64') } },
    excelTranslation: { macros: [{ sourceFile: 'Mod1.bas', source: vba }] }, interfaces: [] };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runapp-'));
  const pkg = path.join(dir, 'app.runapp'); fs.writeFileSync(pkg, buildRunAppPackage(project).buffer);
  const state = path.join(dir, 'state.json');
  let host = await startRunAppHost(pkg, { statePath: state });
  try {
    const r = await host.client.executeMacro('Mod1.Ecrire');
    assert.equal(r.status, 'ok'); assert.deepEqual(r.messages, ['ecrit']);
    assert.ok(r.changes.some(c => c.cell === 'D10'));
  } finally { await host.stop(); }
  host = await startRunAppHost(pkg, { statePath: state });
  try {
    const st = await host.client.state();
    const sheet = st.workbook.sheets.find(s => s.name === 'Calc');
    assert.ok(JSON.stringify(sheet).includes('42'));
    await host.client.sessionReset();
  } finally { await host.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('RunApp : le convertisseur refuse la traduction du VBA', async (t) => {
  let convertWorkbook;
  try { ({ convertWorkbook } = await import('../../excel_engine/src/converter.mjs')); }
  catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND') return t.skip('dépendances (cfb/xlsx) non installées'); throw e; }
  assert.throws(() => convertWorkbook('x.xlsx', { executionMode: 'legacy-translated', xlsx: {} }), /Traduction du VBA supprimée/);
});
