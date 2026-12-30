// Plugin Vite : met BERKIOS Editor (../editor) à disposition du Studio, à l'adresse /editor/.
//   - serveur de développement : sert ../editor/dist (construit avec « npm run build » dans editor/) ;
//   - build du Studio : copie ../editor/dist dans dist/editor/ (le dossier est ignoré avec un avertissement s'il n'existe pas).
// Aucune dépendance : seulement node:fs / node:path et les crochets standard de Vite.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const editorDist = path.resolve(here, "..", "editor", "dist");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml" };

export function berkiosEditorPlugin(): Plugin {
  let outDir = "dist";
  let root = here;
  return {
    name: "berkios-editor",
    configResolved(config) { outDir = config.build.outDir; root = config.root; },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (!url.pathname.startsWith("/editor/") && url.pathname !== "/editor") return next();
        if (url.pathname === "/editor") { res.statusCode = 302; res.setHeader("location", "/editor/index.html"); return res.end(); }
        const rel = decodeURIComponent(url.pathname.slice("/editor/".length)) || "index.html";
        const file = path.resolve(editorDist, rel);
        if (file !== editorDist && !file.startsWith(editorDist + path.sep)) { res.statusCode = 403; return res.end("Forbidden"); }
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
          res.statusCode = 404;
          res.setHeader("content-type", "text/plain; charset=utf-8");
          return res.end("BERKIOS Editor n'est pas construit : exécutez « npm run build » dans le dossier editor/.");
        }
        res.setHeader("content-type", TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream");
        res.setHeader("cache-control", "no-store");
        fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      if (!fs.existsSync(path.join(editorDist, "index.html"))) { console.warn("[berkios-editor] editor/dist est absent : BERKIOS Editor ne sera pas inclus dans ce build (lancez « npm run build » dans editor/)."); return; }
      fs.cpSync(editorDist, path.resolve(root, outDir, "editor"), { recursive: true });
    },
  };
}
