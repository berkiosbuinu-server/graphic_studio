"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { startDesktopEmulator } = require("./emulator.cjs");

const studioDir = process.env.BERKIOS_EMULATOR_STUDIO_DIR;
const apiToken = process.env.BERKIOS_EMULATOR_API_TOKEN;
const apiPort = Number(process.env.BERKIOS_EMULATOR_API_PORT || 0);

if (!studioDir || !fs.existsSync(path.join(studioDir, "index.html"))) {
  process.stderr.write("[emulator] Le lecteur Studio embarqué est introuvable.\n");
  process.exit(2);
}
if (!apiToken || apiToken.length < 32) {
  process.stderr.write("[emulator] Jeton API absent ou invalide.\n");
  process.exit(2);
}

function findMobileRuntime(root) {
  const assets = path.join(root, "assets");
  if (!fs.existsSync(assets)) return null;
  return fs.readdirSync(assets)
    .filter((name) => /mobile-runtime.*\.js$/i.test(name))
    .map((name) => path.join(assets, name))
    .find((file) => fs.statSync(file).isFile()) || null;
}

const mobileRuntimePath = findMobileRuntime(studioDir);
if (!mobileRuntimePath) {
  process.stderr.write("[emulator] Bundle mobile-runtime.js absent. Relancez la préparation après la compilation du Studio.\n");
  process.exit(2);
}

const emulator = startDesktopEmulator({
  studioDir,
  mobileRuntimePath,
  apiPort,
  apiToken,
  onLog: (message) => process.stdout.write(message),
});

(async () => {
  try {
    const port = await emulator.start();
    process.stdout.write(`[emulator] API_READY ${port}\n`);
  } catch (error) {
    process.stderr.write(`[emulator] Démarrage impossible : ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
})();

function shutdown() { emulator.stop(); }
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  if (String(chunk).trim() === "stop") {
    shutdown();
    process.exit(0);
  }
});
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
process.once("beforeExit", shutdown);
