import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildSiteArchive, zipFiles, crc32 } from "../site-archive.mjs";

const st = (o = {}) => ({ color: "#111111", background: "transparent", fontSize: 14, fontWeight: "normal", align: "left", radius: 0, borderColor: "#000000", borderWidth: 0, ...o });
const w = (o) => ({ id: o.id || `w${Math.random()}`, name: "w", text: "", x: 0, y: 0, width: 200, height: 40, visible: true, locked: false, style: st(), ...o });
const project = () => ({
  name: "Ma Boutique", description: "Vente de pagnes.", author: "Berkios", primaryLanguage: "fr", mainInterfaceId: "home", targets: ["web"],
  interfaces: [
    { id: "home", name: "Accueil", kind: "page", canvas: { width: 900, height: 600, background: "#ffffff" }, widgets: [w({ type: "label", text: "Bienvenue é", x: 40, y: 20, width: 600 })] },
    { id: "contact", name: "Contact", kind: "page", canvas: { width: 900, height: 400 }, widgets: [w({ type: "label", text: "Écrivez-nous", x: 40, y: 20 })] },
  ],
});
const python = (script, ...args) => execFileSync("python3", ["-I", "-c", script, ...args]).toString();
let hasPython = true; try { python("pass"); } catch { hasPython = false; }

test("crc32 : valeur de référence", () => { assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926); });

test("archive du site : fichiers attendus, index.html à la racine, adresse publique dans le sitemap", () => {
  const r = buildSiteArchive({ project: project(), siteUrl: "https://ma-boutique.sites.berkios.online" });
  assert.ok(r.ok, r.message); assert.ok(r.bytes > 100 && r.zip.length === r.bytes);
  assert.ok(r.pages.some((p) => p.path === "index.html")); assert.ok(r.fileCount >= 5);
  if (!hasPython) return;
  const dir = mkdtempSync(path.join(os.tmpdir(), "sa-")), file = path.join(dir, "s.zip"); writeFileSync(file, r.zip);
  const out = python("import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;n=z.namelist();print('index.html' in n, 'sitemap.xml' in n, '404.html' in n);print(z.read('sitemap.xml').decode())", file);
  assert.match(out, /^True True True/); assert.match(out, /ma-boutique\.sites\.berkios\.online/);
});

test("projet sans page : refus clair, aucune archive", () => {
  const p = project(); p.interfaces = [{ id: "d", name: "Fenêtre", kind: "modal", canvas: { width: 300, height: 200 }, widgets: [] }];
  const r = buildSiteArchive({ project: p, siteUrl: "" });
  assert.equal(r.ok, false); assert.equal(r.status, 422); assert.match(r.message, /page/);
});

test("zipFiles : contenus binaires et chemins UTF-8 conservés", () => {
  if (!hasPython) return;
  const bin = Buffer.from(Array.from({ length: 300 }, (_, i) => i % 251));
  const zip = zipFiles(new Map([["a/é.txt", "bonjour ".repeat(40)], ["img.bin", bin]]));
  const dir = mkdtempSync(path.join(os.tmpdir(), "sa-")), file = path.join(dir, "t.zip"); writeFileSync(file, zip);
  const out = python("import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(sorted(z.namelist()));print(len(z.read('img.bin')), z.read('a/é.txt').decode()[:7])", file);
  assert.match(out, /a\/é\.txt/); assert.match(out, /300 bonjour/);
});
