import test from "node:test";
import assert from "node:assert/strict";
import { makeInnoScript, getInnoCompilerCandidates, getInnoTimeoutMs } from "../installer.mjs";

test("génère un script Inno Setup avec fichiers récursifs, désinstallation et raccourcis", () => {
  const script = makeInnoScript({
    appName: "Gestion de stock",
    version: "1.2.3",
    sourceDir: "C:\\Berkios\\\\output\\\\gestion_de_stock\\\\build\\\\windows\\\\x64\\\\runner\\\\Release",
    outputDir: "C:\\Berkios\\\\output\\\\gestion_de_stock\\\\build\\\\installer",
    executableName: "gestion_de_stock.exe",
    iconPath: "C:\\Berkios\\app_icon.ico",
  });
  assert.match(script, /AppId=\{\{[0-9a-f-]{36}\}\}/);
  assert.match(script, /AppVersion=\{#MyAppVersion\}/);
  assert.match(script, /recursesubdirs createallsubdirs/);
  assert.match(script, /UninstallDisplayIcon/);
  assert.match(script, /autodesktop/);
  assert.match(script, /gestion_de_stock\.exe/);
  assert.match(script, /SetupIconFile=/);
});


test("recherche ISCC.exe dans le PATH et privilégie Inno Setup 7", () => {
  const candidates = getInnoCompilerCandidates({
    ProgramFiles: "C:\\Program Files",
    "ProgramFiles(x86)": "C:\\Program Files (x86)",
    PATH: "C:\\Tools;C:\\Program Files\\Inno Setup 7",
    BERKIOS_ISCC_PATH: "D:\\Custom Inno\\ISCC.exe",
  });
  assert.equal(candidates[0], "D:\\Custom Inno\\ISCC.exe");
  assert.ok(candidates.includes("C:\\Tools\\ISCC.exe"));
  assert.ok(candidates.includes("C:\\Program Files\\Inno Setup 7\\ISCC.exe"));
  assert.ok(candidates.indexOf("C:\\Program Files\\Inno Setup 7\\ISCC.exe") <
    candidates.indexOf("C:\\Program Files\\Inno Setup 6\\ISCC.exe"));
});

test("délai ISCC : 20 min par défaut, surchargeable par BERKIOS_INNO_TIMEOUT_MS", () => {
  assert.equal(getInnoTimeoutMs({}), 20 * 60 * 1000);
  assert.equal(getInnoTimeoutMs({ BERKIOS_INNO_TIMEOUT_MS: "1800000" }), 1800000);
  assert.equal(getInnoTimeoutMs({ BERKIOS_INNO_TIMEOUT_MS: "abc" }), 20 * 60 * 1000);
});
