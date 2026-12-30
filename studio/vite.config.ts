import { defineConfig } from "vite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berkiosEmulatorPlugin } from "./emulateur/core/emulator-server.ts";
import { berkiosEditorPlugin } from "./editor-plugin.ts";

// Mode complément Excel : BERKIOS_HTTPS=1 (positionné par start-addin.bat).
// Sans cette variable, le Studio démarre comme avant en HTTP.
const useHttps = process.env.BERKIOS_HTTPS === "1";
const certDir = path.join(os.homedir(), ".office-addin-dev-certs");

// `cfb` est importé par ../excel_engine/src/vba-project-reader.mjs (import direct du projet VBA).
// Vite résout un import depuis le dossier du fichier importeur : sans cet alias il cherche
// excel_engine/node_modules, absent du build du Studio. On force la copie installée dans studio/.
const studioDir = path.dirname(fileURLToPath(import.meta.url));
const cfbDir = path.join(studioDir, "node_modules", "cfb");
const cfbAlias = fs.existsSync(cfbDir) ? { cfb: cfbDir } : {};

export default defineConfig({
  plugins: [berkiosEmulatorPlugin(), berkiosEditorPlugin()],
  resolve: { alias: cfbAlias },
  optimizeDeps: { include: ["cfb"] },
  build: {
    rollupOptions: {
      // Le runtime mobile doit rester un fichier autonome (assets/mobile-runtime-*.js),
      // sinon Vite le fusionne dans le bundle principal et prepare.mjs ne le trouve pas.
      input: {
        main: path.join(studioDir, "index.html"),
        "mobile-runtime": path.join(studioDir, "emulateur", "mobile", "mobile-runtime.ts")
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "mobile-runtime" ? "assets/mobile-runtime-[hash].js" : "assets/[name]-[hash].js"
      },
      preserveEntrySignatures: "strict"
    }
  },
  server: useHttps
    ? {
        host: "0.0.0.0",
        port: 5173,
        strictPort: true,
        https: {
          key: fs.readFileSync(path.join(certDir, "localhost.key")),
          cert: fs.readFileSync(path.join(certDir, "localhost.crt")),
          ca: fs.readFileSync(path.join(certDir, "ca.crt"))
        }
      }
    : { host: "0.0.0.0" }
});
