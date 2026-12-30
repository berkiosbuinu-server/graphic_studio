import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const root = resolve(import.meta.dirname, "..");
test("le menu Excel ouvre le sélecteur web lorsque le pont desktop est absent", () => {
  const source = readFileSync(resolve(root, "src/main.ts"), "utf8");
  assert.match(source, /if \(bridge\?\.importExcel\)/);
  assert.match(source, /\$\("#excel-file-browser"\)\.click\(\)/);
  assert.match(source, /convertExcelFileInBrowser\(file, relatedFiles, \{ navigation \}\)/);
});
test("le Studio web accepte les trois extensions Excel et charge SheetJS", () => {
  const source = readFileSync(resolve(root, "index.html"), "utf8");
  assert.match(source, /xlsx\.full\.min\.js/);
  const main = readFileSync(resolve(root, "src/main.ts"), "utf8");
  assert.match(main, /accept="\.xlsx,\.xlsm,\.xls/);
});

test("l’import Excel accepte plusieurs fichiers et sépare le classeur des dépendances VBA", () => {
  const main = readFileSync(resolve(root, "src/main.ts"), "utf8");
  assert.match(main, /id="excel-file-browser" type="file" multiple/);
  assert.match(main, /selected\.find\(isWorkbook\)/);
  assert.match(main, /convertExcelFileInBrowser\(file, relatedFiles, \{ navigation \}\)/);
  const importer = readFileSync(resolve(root, "src/excel-import-browser.ts"), "utf8");
  assert.match(importer, /associatedFiles: associated/);
  assert.match(importer, /vbaSourceAvailable: macroFiles\.length > 0/);
  assert.match(importer, /preserved-needs-translation/);
});
test("RunApp : les sources VBA importées sont conservées telles quelles, jamais traduites", () => {
  const importer = readFileSync(resolve(root, "src/excel-import-browser.ts"), "utf8");
  assert.match(importer, /function translateVbaBrowser/);
  assert.match(importer, /status: "preserved-runapp"/);
  assert.match(importer, /berkios: ""/);
  assert.match(importer, /engine: "berkios-excel-runtime"/);
  assert.doesNotMatch(importer, /VBA_UNSUPPORTED/);
});

test("l’import Excel analyse les fichiers .frm et les fournit au générateur d’interfaces", () => {
  const importer = readFileSync(resolve(root, "src/excel-import-browser.ts"), "utf8");
  assert.match(importer, /parseUserForm/);
  assert.match(importer, /parsedUserForm/);
  assert.match(importer, /generateInterfaces\(\{ sheets, userForms, navigation, layouts \}\)/);
  assert.match(importer, /windows-1252/);
});

test("l’import navigateur lit les parties OOXML de dessin des classeurs XLSM", () => {
  const importer = readFileSync(resolve(root, "src/excel-import-browser.ts"), "utf8");
  assert.match(importer, /bookFiles:\s*true/);
  assert.match(importer, /importDrawingLabelsInBrowser\(wb, generated, diagnostics, layouts, navigation, procedureBodies\)/);
  assert.match(importer, /EXCEL_DRAWING_LABELS_IMPORTED/);
});

test("l’import navigateur incorpore les images des dessins Excel aux interfaces", () => {
  const importer = readFileSync(resolve(root, "src/excel-import-browser.ts"), "utf8");
  assert.match(importer, /\["sp", "grpSp", "pic"\]/);
  assert.match(importer, /drawingRels\.get\(embedId\)/);
  assert.match(importer, /imageData = `data:\$\{mime\};base64,/);
  assert.match(importer, /const composite:/);
  assert.match(importer, /walkGroup/);
  assert.match(importer, /excelMediaRegistry/);
  const project = readFileSync(resolve(root, "src/model/project.ts"), "utf8");
  assert.match(project, /excelDrawing\?: \{\s*kind: string/);
});

test("le rendu Studio affiche les images Excel incorporées au projet", () => {
  const main = readFileSync(resolve(root, "src/main.ts"), "utf8");
  assert.match(main, /w\.excelDrawing\?\.imageData/);
  assert.match(main, /w\.excelDrawing\?\.composite/);
  assert.match(main, /renderExcelLayer/);
  assert.match(main, /w-excel-picture/);
});

test("l’import navigateur lie les événements VBA et les macros de dessins au runtime RunApp, sans traduction", () => {
  const importer = readFileSync(resolve(root, "src/excel-import-browser.ts"), "utf8");
  assert.match(importer, /import \{ bindRuntimeMacros \} from .*runtime-macro-binding\.mjs/);
  assert.match(importer, /macros: macroFiles\.map\(\(macro\) => \(\{ \.\.\.macro, source: macro\.content \}\)\)/);
  assert.match(importer, /const binding = bindRuntimeMacros\(project\)/);
  assert.match(importer, /original: await embedOriginal\(/);
  assert.doesNotMatch(importer, /bindVbaMacros/);
});

test("une interface principale UserForm est une interface de lancement : ouverte seule, jamais en modale d’une page (v0.7.261)", () => {
  const main = readFileSync(resolve(root, "src/main.ts"), "utf8");
  const openApp = main.slice(main.indexOf("function openApp()"), main.indexOf("function closeApp()"));
  // Plus aucune page empilée sous le formulaire de démarrage.
  assert.doesNotMatch(openApp, /underlay|modalStartupId|runtimeStack\.push/);
  assert.match(openApp, /switchInterface\(project, startId\)/);
  // Quitter le lancement (Unload Me, Sheets("ACCUEIL").Activate) mène à l’accueil sans fermer l’application ni empiler la connexion.
  assert.match(main, /function launcherInterfaceId\(\)/);
  assert.match(main, /function leaveLauncherTo\(targetId: string\)/);
  assert.match(main, /if \(home && launcherIsActive\(\)\) \{ leaveLauncherTo\(home\); return; \}/);
  for (const fn of ["navigateRuntimeToInterface", "openInterfaceFromAction", "goToInterfaceFromScript"]) {
    const body = main.slice(main.indexOf(`function ${fn}(`));
    assert.match(body.slice(0, 900), /leaveLauncherTo\(/, fn);
  }
});
