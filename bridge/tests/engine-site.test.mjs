import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { readFileSync, readdirSync } from "node:fs";
import { generateSiteFiles, buildWithSiteEngine, planPages, safeLink, slugify } from "../engines/site/index.mjs";
import { serveWebFolder, stopWebPreviews } from "../engines/common/preview.mjs";

const st = (o = {}) => ({ color: "#111111", background: "transparent", fontSize: 14, fontWeight: "normal", align: "left", radius: 0, borderColor: "#000000", borderWidth: 0, ...o });
const w = (o) => ({ id: o.id || `w${Math.random()}`, name: "w", text: "", x: 0, y: 0, width: 200, height: 40, visible: true, locked: false, style: st(), ...o });
const project = () => ({
  name: "Ma Boutique", description: "Vente de pagnes et accessoires à Kinshasa.", author: "Berkios SARL", primaryLanguage: "fr",
  mainInterfaceId: "home", targets: ["web"],
  interfaces: [
    { id: "home", name: "Accueil", kind: "page", canvas: { width: 900, height: 600, background: "#ffffff" }, widgets: [
      w({ id: "t", type: "label", text: "Bienvenue chez Ma Boutique", x: 40, y: 20, width: 600, style: st({ fontSize: 32, fontWeight: "bold" }) }),
      w({ type: "label", text: "Des pagnes de qualité, livrés partout en RDC. Découvrez notre sélection de la saison.", x: 40, y: 80, width: 700 }),
      w({ type: "button", text: "Nous contacter", x: 40, y: 140, width: 160, buttonAction: { type: "open-interface", targetInterfaceId: "contact" } }),
      w({ type: "button", text: "Facebook", x: 220, y: 140, width: 160, buttonAction: { type: "open-link", linkUrl: "https://facebook.com/maboutique" } }),
      w({ type: "button", text: "Piégé", x: 400, y: 140, width: 160, buttonAction: { type: "open-link", linkUrl: "javascript:alert(1)" } }),
      w({ type: "button", text: "Mort", x: 580, y: 140, width: 100, buttonAction: { type: "message" } }),
      w({ id: "p", type: "panel", text: "Nos offres", x: 40, y: 210, width: 500, height: 200, style: st({ background: "#eef2ff" }) }),
      w({ type: "label", text: "Pagne wax", x: 60, y: 260, width: 150, style: st({ fontSize: 20 }) }),
      w({ type: "label", text: "Pagne bogolan", x: 230, y: 262, width: 150, style: st({ fontSize: 20 }) }),
      w({ type: "label", text: "Caché", x: 0, y: 500, visible: false }),
      w({ type: "camera", x: 40, y: 450 }),
    ] },
    { id: "contact", name: "Contact & Équipe", kind: "page", canvas: { width: 900, height: 400 }, widgets: [
      w({ type: "label", text: "<script>alert('x')</script> Écrivez-nous", x: 40, y: 20, style: st({ fontSize: 28, color: "red;background:url(x)" }) }),
      w({ type: "button", text: "Retour", x: 40, y: 80, buttonAction: { type: "open-interface", targetInterfaceId: "home" } }),
      w({ type: "table", text: "Horaires", x: 40, y: 140, width: 500, height: 120, tableRowsText: "Jour;Heures\nLundi;8h-17h\nSamedi;9h-13h" }),
      w({ type: "input", text: "Votre e-mail", x: 40, y: 280 }),
    ] },
    { id: "dlg", name: "Fenêtre", kind: "modal", canvas: { width: 300, height: 200 }, widgets: [w({ type: "label", text: "ne pas publier" })] },
  ],
});
const read = (gen, f) => String(gen.files.get(f));

test("pages : accueil → index.html, autres → <slug>/index.html, fenêtres exclues", () => {
  const plan = planPages(project());
  assert.deepEqual(plan.map((p) => p.file), ["index.html", "contact-equipe/index.html"]);
  assert.equal(slugify("Contact & Équipe"), "contact-equipe");
});

test("sémantique SEO : title, description, h1, nav, liens relatifs, canonique absent sans siteUrl", () => {
  const g = generateSiteFiles({ project: project() });
  assert.equal(g.ok, true);
  const home = read(g, "index.html");
  assert.match(home, /<html lang="fr">/); assert.match(home, /<title>Ma Boutique<\/title>/);
  assert.match(home, /<h1[^>]*>Bienvenue chez Ma Boutique<\/h1>/);
  assert.match(home, /<meta name="description" content="Des pagnes de qualité/);
  assert.match(home, /<a class="btn" href="contact-equipe\/"/);
  assert.match(home, /href="https:\/\/facebook.com\/maboutique" target="_blank" rel="noopener noreferrer"/);
  assert.match(home, /<nav class="site-nav"/); assert.match(home, /aria-current="page"/);
  assert.doesNotMatch(home, /canonical/); assert.doesNotMatch(home, /Caché/);
  const contact = read(g, "contact-equipe/index.html");
  assert.match(contact, /<title>Contact &amp; Équipe — Ma Boutique<\/title>/);
  assert.match(contact, /href="\.\.\/site\.css"/); assert.match(contact, /<a class="btn" href="\.\.\/"[^>]*>Retour/);
  assert.equal(g.files.has("sitemap.xml"), false);
  assert.doesNotMatch(read(g, "robots.txt"), /Sitemap/);
});

test("sécurité : texte échappé, styles filtrés, liens javascript: supprimés, boutons morts omis", () => {
  const g = generateSiteFiles({ project: project() });
  const all = [...g.files.values()].filter((v) => typeof v === "string").join("\n");
  assert.doesNotMatch(all, /<script>alert/); assert.match(read(g, "contact-equipe/index.html"), /&lt;script&gt;alert\(&#39;x&#39;\)&lt;\/script&gt;/);
  assert.doesNotMatch(all, /javascript:/i); assert.doesNotMatch(all, /url\(x\)/);
  assert.doesNotMatch(read(g, "index.html"), /Piégé|>Mort</);
  assert.equal(safeLink("mailto:a@b.cd"), "mailto:a@b.cd"); assert.equal(safeLink("data:text/html,x"), "");
});

test("mise en page : composants côte à côte dans une même ligne, contenus dans leur panneau", () => {
  const home = read(generateSiteFiles({ project: project() }), "index.html");
  const panel = home.match(/<section class="panel"[\s\S]*?<\/section>/)[0];
  assert.match(panel, /Nos offres/); assert.match(panel, /Pagne wax/); assert.match(panel, /Pagne bogolan/);
  assert.equal((panel.match(/class="row"/g) || []).length, 1); // wax + bogolan : une seule ligne
});

test("tableau statique, champ de saisie et avertissements honnêtes", () => {
  const g = generateSiteFiles({ project: project() });
  const contact = read(g, "contact-equipe/index.html");
  assert.match(contact, /<th scope="col">Jour<\/th>/); assert.match(contact, /<td>Samedi<\/td><td>9h-13h<\/td>/);
  assert.match(contact, /data-textfield-root/); // le champ de saisie ordinaire est un champ moderne (v0.7.344)
  assert.match(contact, /<label class="tf-float" for="tf-[^"]+-input">Votre e-mail/);
  const text = g.warnings.join(" | ");
  assert.match(text, /boutons sans navigation/); assert.match(text, /caméra/); assert.match(text, /champs de saisie/);
});

test("siteUrl : sitemap.xml, canonique, Open Graph et robots.txt", () => {
  const g = generateSiteFiles({ project: project(), siteUrl: "https://www.maboutique.cd/" });
  assert.match(read(g, "sitemap.xml"), /<loc>https:\/\/www\.maboutique\.cd\/<\/loc>/); assert.match(read(g, "sitemap.xml"), /<loc>https:\/\/www\.maboutique\.cd\/contact-equipe\/<\/loc>/);
  assert.match(read(g, "index.html"), /<link rel="canonical" href="https:\/\/www\.maboutique\.cd\/">/);
  assert.match(read(g, "robots.txt"), /Sitemap: https:\/\/www\.maboutique\.cd\/sitemap\.xml/);
  assert.equal(generateSiteFiles({ project: project(), siteUrl: "javascript:x" }).files.has("sitemap.xml"), false);
});

test("projet sans page : erreur claire", () => {
  const g = generateSiteFiles({ project: { name: "X", interfaces: [{ id: "m", name: "M", kind: "modal", widgets: [] }] } });
  assert.equal(g.ok, false); assert.equal(g.error, "no_page");
});

test("tous les exemples du dépôt se génèrent sans erreur", () => {
  const dir = new URL("../../examples/", import.meta.url);
  let n = 0;
  const all = ["visuel/1.1/", "visuel/1.2/", "visuel/1.3/", "berkios-code/1.3/", "Library/mygame/"].flatMap((d) => readdirSync(new URL(d, dir)).map((x) => d + x));
  for (const f of all.filter((x) => x.endsWith(".berkios.json"))) {
    let p; try { p = JSON.parse(readFileSync(new URL(f, dir), "utf8")); } catch { continue; }
    p = p.project || p;
    const g = generateSiteFiles({ project: p });
    assert.ok(g.ok || g.error === "no_page", f); n++;
  }
  assert.ok(n > 3);
});

test("écriture sur disque + service local : /contact-equipe/ et redirection /contact-equipe, page 404", async () => {
  const out = await mkdtemp(path.join(os.tmpdir(), "berkios-site-"));
  try {
    const r = await buildWithSiteEngine({ project: project(), envelope: { fake: true }, outputDir: out, target: "web" });
    assert.equal(r.ok, true); assert.equal(r.pages.length, 2);
    for (const f of ["index.html", "site.css", "robots.txt", "404.html", "favicon.png", "contact-equipe/index.html"]) await stat(path.join(r.webDirectory, f));
    assert.deepEqual((await readdir(r.outputDirectory)).sort(), ["site", "source.berkios"]);
    const opened = [];
    const s = await serveWebFolder({ dir: r.webDirectory, openUrl: (u) => opened.push(u) });
    assert.match(await (await fetch(s.url)).text(), /Bienvenue chez Ma Boutique/);
    assert.match(await (await fetch(`${s.url}contact-equipe/`)).text(), /Écrivez-nous/);
    assert.match(await (await fetch(`${s.url}contact-equipe`)).text(), /Écrivez-nous/); // 301 suivi
    const nf = await fetch(`${s.url}absent/`); assert.equal(nf.status, 404); assert.match(await nf.text(), /Page introuvable/);
    assert.equal((await buildWithSiteEngine({ project: project(), envelope: {}, outputDir: out, target: "windows" })).error, "engine_target_not_supported");
  } finally { stopWebPreviews(); }
});

test("référencement par page (interface.seo) : titre, description, adresse, noindex", () => {
  const p = project();
  p.interfaces[0].seo = { title: "Pagnes wax à Kinshasa | Ma Boutique", description: "Boutique de pagnes wax et bogolan, livraison en RDC." };
  p.interfaces[1].seo = { slug: "nous-joindre", noindex: true };
  const g = generateSiteFiles({ project: p, siteUrl: "https://www.maboutique.cd" });
  const home = read(g, "index.html");
  assert.match(home, /<title>Pagnes wax à Kinshasa \| Ma Boutique<\/title>/);
  assert.match(home, /<meta name="description" content="Boutique de pagnes wax et bogolan, livraison en RDC\.">/);
  assert.match(home, /<meta property="og:title" content="Pagnes wax à Kinshasa \| Ma Boutique">/);
  assert.match(home, /href="nous-joindre\/"/); // la navigation suit l'adresse choisie
  const contact = read(g, "nous-joindre/index.html");
  assert.match(contact, /<meta name="robots" content="noindex">/);
  assert.equal(g.files.has("contact-equipe/index.html"), false);
  const sitemap = read(g, "sitemap.xml");
  assert.match(sitemap, /<loc>https:\/\/www\.maboutique\.cd\/<\/loc>/); assert.doesNotMatch(sitemap, /nous-joindre/);
});

test("deux pages avec la même adresse reçoivent des adresses distinctes", () => {
  const p = project();
  p.interfaces.push({ id: "c2", name: "Autre", kind: "page", canvas: { width: 600, height: 300 }, seo: { slug: "contact-equipe" }, widgets: [w({ type: "label", text: "Bis", style: st({ fontSize: 26 }) })] });
  const files = [...generateSiteFiles({ project: p }).files.keys()].filter((f) => f.endsWith("index.html")).sort();
  assert.deepEqual(files, ["contact-equipe-2/index.html", "contact-equipe/index.html", "index.html"]);
});

test("image d'arrière-plan de l'interface : calque fixe avec taille, alignement, mosaïque et opacité", () => {
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const p = project();
  p.interfaces[0].canvas = { width: 900, height: 600, background: "#ffffff", backgroundImage: png, backgroundSize: "cover", backgroundPosition: "top right", backgroundRepeat: "no-repeat", backgroundOpacity: 40 };
  const gen = generateSiteFiles({ project: p });
  const html = read(gen, "index.html");
  assert.match(html, /<div class="site-bg" aria-hidden="true" style="background-image:url\(assets\/img-\d+\.png\);background-size:cover;background-position:top right;background-repeat:no-repeat;opacity:0\.4"><\/div>/);
  assert.ok([...gen.files.keys()].some((f) => /^assets\/img-\d+\.png$/.test(f)), "l'image est écrite comme asset");
  assert.match(String(gen.files.get("site.css")), /\.site-bg\{position:fixed/);
  const other = read(gen, "contact/index.html");
  assert.doesNotMatch(other, /site-bg"/, "une autre interface sans image n'a pas de calque");
});

const dtProject = (over = {}) => {
  const p = project();
  p.interfaces[0].widgets.push(w({
    id: "dt1", type: "datatable", name: "stock", text: "Stock <b>", x: 40, y: 300, width: 600, height: 300,
    dtColumns: "produit:Produit, quantite:Quantité:number, actif:Actif:boolean",
    dtData: JSON.stringify([{ produit: "Pagne wax", quantite: 12, actif: true }, { produit: "Bogolan </script><b>x", quantite: 3, actif: false }, { produit: "Kitenge", quantite: 40, actif: true }]),
    dtPageSize: 2, dtSelection: "multiple", ...over,
  }));
  return p;
};

test("DataTable : publié (plus signalé comme non pris en charge), toutes les lignes dans le HTML", () => {
  const gen = generateSiteFiles({ project: dtProject() });
  assert.ok(gen.ok);
  assert.ok(!gen.warnings.some((x) => /DataTable|tableau de données/i.test(x)), `avertissements : ${gen.warnings.join(" | ")}`);
  const html = read(gen, "index.html");
  assert.match(html, /data-dt-site="dt-dt1"/);
  for (const text of ["Pagne wax", "Kitenge", "Produit", "Quantité"]) assert.ok(html.includes(text), text);
  assert.equal((html.match(/<tr class="dt2-tr/g) || []).length, 3, "les 3 lignes malgré une page de 2 (version sans JavaScript)");
  assert.doesNotMatch(html, /Stock <b>/, "le titre est échappé");
});

test("DataTable : le JSON embarqué ne peut pas fermer la balise script", () => {
  const html = read(generateSiteFiles({ project: dtProject() }), "index.html");
  const configs = html.match(/<script type="application\/json" data-dt-config>([\s\S]*?)<\/script>/g) || [];
  assert.equal(configs.length, 1);
  const body = configs[0].replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
  assert.ok(!body.includes("<"), "aucun < brut dans le JSON");
  const cfg = JSON.parse(body);
  assert.equal(cfg.options.pageSize, 2);
  assert.equal(cfg.options.editable, false);
  assert.ok(JSON.parse(cfg.data)[1].produit.includes("</script>"), "la valeur d'origine est conservée");
});

test("DataTable : datatable.js, style et script ajoutés uniquement aux sites qui en ont un", () => {
  const gen = generateSiteFiles({ project: dtProject() });
  assert.ok(gen.files.has("datatable.js"));
  assert.match(read(gen, "index.html"), /<script src="datatable\.js" defer><\/script>/);
  assert.match(read(gen, "contact/index.html"), /^(?![\s\S]*datatable\.js)/, "page sans tableau : pas de script");
  assert.match(String(gen.files.get("site.css")), /\.dt2-table/);
  assert.match(String(gen.files.get("site.css")), /table:not\(\.dt2-table\)/);
  new Function(String(gen.files.get("datatable.js"))); // le script se compile
  const plain = generateSiteFiles({ project: project() });
  assert.ok(!plain.files.has("datatable.js"));
  assert.doesNotMatch(String(plain.files.get("site.css")), /\.dt2-table\s*\{/);
});

test("DataTable : un tableau vide (rempli par code) est signalé, une configuration invalide aussi", () => {
  const empty = generateSiteFiles({ project: dtProject({ dtColumns: "", dtData: "" }) });
  assert.ok(empty.warnings.some((x) => /programmation/.test(x)), empty.warnings.join("|"));
  const bad = generateSiteFiles({ project: dtProject({ dtData: "[{" }) });
  assert.ok(bad.ok);
  assert.ok(bad.warnings.some((x) => /configuration invalide/.test(x)), bad.warnings.join("|"));
});

test("DataTable : datatable.generated.mjs est à jour par rapport à studio/src/model/datatable.ts", async () => {
  const { buildGenerated } = await import("../../scripts/generate-site-datatable.mjs");
  const current = readFileSync(new URL("../engines/site/datatable.generated.mjs", import.meta.url), "utf8");
  assert.equal(current, buildGenerated(), "relancer : node scripts/generate-site-datatable.mjs");
});

// ───────────────────────── PWA ─────────────────────────
const pngSquare = (n) => { const b = Buffer.alloc(33); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(n, 16); b.writeUInt32BE(n, 20); return b; };
const pwaProject = (over = {}) => ({
  ...project(), appVersion: "1.2.0", icon: `data:image/png;base64,${pngSquare(512).toString("base64")}`,
  website: { siteUrl: "https://www.maboutique.cd", pwa: { enabled: true, shortName: "Boutique", display: "standalone", orientation: "portrait", themeColor: "#112233", backgroundColor: "#ffffff", offline: true }, ...over },
});

test("PWA désactivée : aucun fichier ni balise PWA", () => {
  const gen = generateSiteFiles({ project: project() });
  assert.equal(gen.files.has("manifest.webmanifest"), false);
  assert.equal(gen.files.has("sw.js"), false);
  assert.doesNotMatch(gen.files.get("index.html"), /manifest|serviceWorker|pwa-register/);
});

test("PWA activée : manifeste, service worker, balises et script d'enregistrement", () => {
  const gen = generateSiteFiles({ project: pwaProject() });
  const manifest = JSON.parse(gen.files.get("manifest.webmanifest"));
  assert.equal(manifest.short_name, "Boutique");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.orientation, "portrait");
  assert.equal(manifest.theme_color, "#112233");
  assert.equal(manifest.icons[0].sizes, "512x512");
  const sw = gen.files.get("sw.js");
  assert.match(sw, /"\.\/"/); assert.match(sw, /"contact-equipe\/"/); assert.doesNotMatch(sw, /,"",/);
  const home = gen.files.get("index.html");
  assert.match(home, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(home, /<meta name="theme-color" content="#112233">/);
  assert.match(home, /pwa-register\.js" data-sw="sw\.js"/);
  assert.match(gen.files.get("contact-equipe/index.html"), /<link rel="manifest" href="\.\.\/manifest\.webmanifest">/);
  assert.match(gen.files.get("contact-equipe/index.html"), /data-sw="\.\.\/sw\.js"/);
  assert.deepEqual(gen.warnings.filter((x) => x.startsWith("PWA")), []);
});

test("PWA activée sans icône PNG carrée 512 ni adresse : avertissements", () => {
  const p = pwaProject({ siteUrl: "" }); p.icon = `data:image/png;base64,${pngSquare(64).toString("base64")}`;
  const warns = generateSiteFiles({ project: p }).warnings.filter((x) => x.startsWith("PWA"));
  assert.equal(warns.length, 2);
  const none = pwaProject(); delete none.icon;
  assert.ok(generateSiteFiles({ project: none }).warnings.some((x) => /aucune icône PNG/.test(x)));
});

// ───────────────────────── Composants « Site web » ─────────────────────────
import { phoneDigits, whatsappUrl, parseCoords, SITE_COMPONENT_IDS } from "../engines/site/site-components.mjs";

const sc = (componentId, type, text, options, over = {}) => w({ id: `sc-${componentId}`, componentId, type, text, options, x: 40, y: 0, width: 700, height: 100, ...over });
const siteProject = (widgets) => ({ name: "Vitrine", targets: ["web"], mainInterfaceId: "home", primaryLanguage: "fr", interfaces: [
  { id: "home", name: "Accueil", kind: "page", canvas: { width: 900, height: 2000 }, widgets },
  { id: "contact", name: "Contact", kind: "page", canvas: { width: 900, height: 400 }, widgets: [] },
] });

test("utilitaires : numéro WhatsApp, lien et coordonnées", () => {
  assert.equal(phoneDigits("+243 820 586 551"), "243820586551");
  assert.equal(phoneDigits("00243820586551"), "243820586551");
  assert.equal(phoneDigits("12"), "");
  assert.equal(whatsappUrl("+243820586551", "Bonjour & merci"), "https://wa.me/243820586551?text=Bonjour%20%26%20merci");
  assert.equal(whatsappUrl("abc", "x"), "");
  assert.deepEqual(parseCoords("-4.3276, 15.3136"), { lat: -4.3276, lon: 15.3136 });
  assert.equal(parseCoords("95,10"), null);
});

test("composants site : rendu HTML sémantique, liens sûrs, échappement", () => {
  const widgets = [
    sc("site.hero", "panel", "Bienvenue <b>x</b>", ["Sous-titre", "Contact|@Contact"], { y: 0 }),
    sc("site.features", "panel", "Services", ["Conception|Interfaces", "Code|Logique"], { y: 120 }),
    sc("site.stats", "panel", "Chiffres", ["120+|Projets"], { y: 240 }),
    sc("site.testimonial", "panel", "« Super »", ["Awa", "Directrice"], { y: 360 }),
    sc("site.pricing", "panel", "Offres", ["Pro|15 $|A; B|Choisir|https://exemple.com/pro", "Piège|0|x|Go|javascript:alert(1)"], { y: 480 }),
    sc("site.faq", "panel", "FAQ", ["Q1|R1", "Q2|R2"], { y: 600 }),
    sc("site.whatsapp", "button", "Discuter sur WhatsApp", ["243820586551", "Bonjour, je veux un site."], { y: 720, width: 260, height: 50 }),
    sc("site.call", "button", "Appeler", ["+243820586551"], { y: 790, width: 180, height: 50 }),
    sc("site.contact.whatsapp", "panel", "Écrivez-nous", ["243820586551", "Envoyer"], { y: 860 }),
    sc("site.social", "panel", "Suivez-nous", ["Facebook|https://facebook.com/x", "Piège|javascript:1"], { y: 980 }),
    sc("site.map", "panel", "Adresse", ["-4.3276,15.3136", "Kinshasa"], { y: 1100 }),
    sc("site.footer", "panel", "© 2026", ["Accueil|@Accueil", "Contact|@Contact"], { y: 1300 }),
  ];
  const gen = generateSiteFiles({ project: siteProject(widgets) });
  assert.equal(gen.ok, true);
  const html = gen.files.get("index.html");
  assert.match(html, /<h1 class="sc-hero-title">Bienvenue &lt;b&gt;x&lt;\/b&gt;<\/h1>/);
  assert.match(html, /href="contact\/"/);
  assert.match(html, /<details><summary>Q1<\/summary><p>R1<\/p><\/details>/);
  assert.match(html, /href="https:\/\/wa\.me\/243820586551\?text=Bonjour%2C%20je%20veux%20un%20site\."[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
  assert.match(html, /href="tel:\+243820586551"/);
  assert.match(html, /<form class="sc-form" data-wa="243820586551"/);
  assert.match(html, /openstreetmap\.org\/export\/embed\.html\?bbox=/);
  assert.match(html, /<footer class="sc sc-footer"/);
  assert.match(html, /href="https:\/\/exemple\.com\/pro"/);
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /<script src="site\.js" defer>/);
  assert.ok(gen.files.get("site.js").includes("wa.me"));
  assert.match(gen.files.get("site.css"), /\.sc-hero/);
});

test("composants site : numéro ou coordonnées invalides → non publiés avec avertissement", () => {
  const gen = generateSiteFiles({ project: siteProject([
    sc("site.whatsapp", "button", "WA", ["abc"], { y: 0 }), sc("site.map", "panel", "Carte", ["nord"], { y: 120 }), sc("site.call", "button", "Appeler", ["1"], { y: 240 }),
  ]) });
  const html = gen.files.get("index.html");
  assert.doesNotMatch(html, /wa\.me|openstreetmap|tel:/);
  assert.equal(gen.warnings.filter((x) => /invalide/.test(x)).length, 3);
  assert.equal(gen.files.has("site.js"), false);
});

test("composants site : les identifiants du moteur correspondent à ceux du Studio", () => {
  const studio = readFileSync(new URL("../../studio/src/model/site-components.ts", import.meta.url), "utf8");
  const ids = [...studio.matchAll(/\{ id: "(site\.[a-z.]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(ids, [...SITE_COMPONENT_IDS].sort());
});
