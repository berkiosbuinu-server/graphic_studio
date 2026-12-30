import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { analyzeProject, generateFlutterProject } from "../generator.mjs";
import { generateSiteFiles, buildWithSiteEngine, createAssetCollector } from "../engines/site/index.mjs";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const JPG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
const st = { color: "#111111", background: "transparent", fontSize: 14, fontWeight: "normal", align: "left", radius: 0, borderColor: "#000000", borderWidth: 0 };
const w = (o) => ({ id: o.id || `w${Math.random()}`, name: "w", text: "", x: 0, y: 0, width: 200, height: 40, visible: true, locked: false, style: { ...st }, ...o });

function project() {
  return {
    schemaVersion: "1.3", name: "Galerie", mode: "standalone", targets: ["windows", "web"], canvas: { width: 900, height: 600, background: "#ffffff" },
    mainInterfaceId: "home",
    interfaces: [
      { id: "home", name: "Accueil", kind: "page", canvas: { width: 900, height: 600, background: "#ffffff" }, widgets: [
        w({ type: "label", text: "Notre galerie", x: 20, y: 10, width: 400, style: { ...st, fontSize: 30, fontWeight: "bold" } }),
        w({ id: "logo", type: "image", x: 20, y: 70, width: 320, height: 200, imageSrc: PNG, imageAlt: "Logo de la boutique", imageFit: "cover" }),
        w({ id: "logo2", type: "image", x: 360, y: 70, width: 160, height: 100, imageSrc: PNG, imageAlt: "Même logo, réduit" }),
        w({ id: "photo", type: "image", x: 540, y: 70, width: 200, height: 200, imageSrc: JPG, imageAlt: "Photo \"produit\" <b>", buttonAction: { type: "open-interface", targetInterfaceId: "contact" } }),
        w({ id: "vide", type: "image", x: 20, y: 300, width: 200, height: 100 }),
        w({ id: "svg", type: "image", x: 240, y: 300, width: 200, height: 100, imageSrc: "data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Lz48L3N2Zz4=", imageAlt: "piégé" }),
      ] },
      { id: "contact", name: "Contact", kind: "page", canvas: { width: 900, height: 400, background: "#ffffff" }, widgets: [
        w({ type: "label", text: "Contact", x: 20, y: 10, style: { ...st, fontSize: 28 } }),
        w({ id: "banner", type: "image", x: 20, y: 70, width: 600, height: 150, imageSrc: JPG, imageAlt: "Bannière" }),
      ] },
    ],
  };
}

test("Flutter : le Bridge accepte le composant image et génère son rendu Dart", async () => {
  const p = project();
  p.widgets = p.interfaces[0].widgets; p.activeInterfaceId = "home";
  const analysis = analyzeProject(p);
  assert.equal(analysis.ok, true, JSON.stringify(analysis.errors));
  assert.equal(analysis.warnings.some((x) => x.includes("Type de composant")), false);
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-img-"));
  try {
    await generateFlutterProject(p, dir);
    const dart = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(dart, /case 'image':/);
    assert.match(dart, /Image\.memory\(imgBytes/);
    assert.match(dart, /Uint8List\? _decodeWidgetImage/);
    assert.match(dart, /BoxFit\.cover/);
    // les octets de l'image doivent voyager avec le projet généré (assets ou source), et le SVG piégé jamais
    const all = []; const walk = async (d) => { for (const e of await readdir(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== ".dart_tool" && e.name !== "build") await walk(f); } else if (/\.(dart|json|yaml)$/.test(e.name)) all.push(await readFile(f, "utf8")); } };
    await walk(dir);
    const text = all.join("\n");
    assert.ok(text.includes(PNG.split(",")[1]), "l'image doit être dans le projet Flutter");
    assert.equal(text.includes("PHN2Zz48c2NyaXB0Lz48L3N2Zz4="), false, "le SVG ne doit pas être embarqué");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("Site : <img> avec texte alternatif, dimensions, chargement différé et fichiers dans assets/", () => {
  const g = generateSiteFiles({ project: project() });
  assert.equal(g.ok, true);
  const home = String(g.files.get("index.html"));
  assert.match(home, /<img src="assets\/img-1\.png" alt="Logo de la boutique" width="320" height="200" loading="lazy" decoding="async" style="object-fit:cover">/);
  assert.match(home, /alt="Même logo, réduit"[^>]*style="object-fit:contain"/);
  assert.equal([...g.files.keys()].filter((k) => k.startsWith("assets/")).length, 2); // PNG dédupliqué + JPEG
  assert.ok(Buffer.isBuffer(g.files.get("assets/img-1.png")));
  assert.equal(g.files.get("assets/img-1.png").subarray(1, 4).toString(), "PNG");
  assert.match(String(g.files.get("contact/index.html")), /<img src="\.\.\/assets\/img-2\.jpg" alt="Bannière"/); // chemin relatif depuis une sous-page
});

test("Site : texte alternatif échappé, image-lien, image vide et SVG ignorés avec avertissement", () => {
  const g = generateSiteFiles({ project: project() });
  const home = String(g.files.get("index.html"));
  assert.match(home, /<a href="contact\/"><img src="assets\/img-2\.jpg" alt="Photo &quot;produit&quot; &lt;b&gt;"/);
  assert.doesNotMatch(home, /piégé|<script>|PHN2Zz48/); // (la balise JSON-LD de la page d’accueil est attendue, d’où <script> nu)
  assert.match(g.warnings.join(" | "), /image sans fichier choisi/);
});

test("Site : image de partage Open Graph seulement si l'adresse publique est connue", () => {
  const withUrl = String(generateSiteFiles({ project: project(), siteUrl: "https://galerie.cd" }).files.get("index.html"));
  assert.match(withUrl, /<meta property="og:image" content="https:\/\/galerie\.cd\/assets\/img-1\.png">/);
  assert.match(withUrl, /twitter:card" content="summary_large_image"/);
  assert.doesNotMatch(String(generateSiteFiles({ project: project() }).files.get("index.html")), /og:image/);
});

test("collecteur d'images : refuse tout ce qui n'est pas une image raster en base64", () => {
  const c = createAssetCollector();
  assert.equal(c.add(PNG), "assets/img-1.png"); assert.equal(c.add(PNG), "assets/img-1.png");
  for (const bad of ["", null, undefined, "https://x/y.png", "data:image/svg+xml;base64,AAAA", "data:image/png;base64,AA\"AA", 42]) assert.equal(c.add(bad), "");
  assert.equal(c.files.size, 1);
});

test("Site : les images sont écrites sur disque et le site reste servi sans erreur", async () => {
  const out = await mkdtemp(path.join(os.tmpdir(), "berkios-site-img-"));
  try {
    const r = await buildWithSiteEngine({ project: project(), envelope: { fake: true }, outputDir: out, target: "web" });
    assert.equal(r.ok, true);
    for (const f of ["assets/img-1.png", "assets/img-2.jpg", "index.html"]) assert.ok((await stat(path.join(r.webDirectory, f))).size > 0);
  } finally { await rm(out, { recursive: true, force: true }); }
});
