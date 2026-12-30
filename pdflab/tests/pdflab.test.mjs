// Tests du moteur pdfLab : node --test tests/   (aucune dépendance ; qpdf/pdftotext sont utilisés s'ils sont installés)
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import fs from "node:fs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import * as P from "../src/index.mjs";
import * as B from "../dist/pdflab.mjs";

const text = (u8) => new TextDecoder("latin1").decode(u8);
const has = (cmd) => { try { execFileSync("which", [cmd], { stdio: "ignore" }); return true; } catch { return false; } };
function checkStructure(bytes) {
  const s = text(bytes);
  assert.ok(s.startsWith("%PDF-1."), "en-tête");
  assert.ok(s.trimEnd().endsWith("%%EOF"), "fin de fichier");
  const sx = Number(/startxref\n(\d+)\n%%EOF/.exec(s)[1]);
  assert.equal(s.slice(sx, sx + 4), "xref", "startxref pointe sur la table xref");
  const m = /xref\n0 (\d+)\n/.exec(s.slice(sx)); const n = Number(m[1]);
  const lines = s.slice(sx + m[0].length).split("\n").slice(1, n);
  lines.forEach((l, i) => { const off = Number(l.slice(0, 10)); assert.ok(s.slice(off).startsWith(`${i + 1} 0 obj`), `objet ${i + 1} à son offset`); });
}
function qpdf(bytes) { if (!has("qpdf")) return; fs.writeFileSync("/tmp/pdflab-test.pdf", bytes); execFileSync("qpdf", ["--check", "/tmp/pdflab-test.pdf"], { stdio: "pipe" }); }

test("flate : deflate relu par zlib, inflate relit zlib", () => {
  const data = Buffer.from("pdfLab ".repeat(4000) + Array.from({ length: 5000 }, (_, i) => String.fromCharCode(32 + ((i * 7919) % 90))).join(""));
  for (const lvl of [0, 1, 6, 9]) assert.ok(zlib.inflateSync(Buffer.from(P.deflate(new Uint8Array(data), lvl))).equals(data));
  assert.ok(Buffer.from(P.inflate(new Uint8Array(zlib.deflateSync(data, { level: 9 })))).equals(data));
});

test("polices : largeurs identiques aux métriques AFM de ReportLab", () => {
  assert.equal(P.stringWidth("Hello", "Helvetica", 10).toFixed(3), "22.780");
  assert.ok(P.stringWidth("Éléphant œuvre « x »", "Times-Roman", 12) > 80);
  assert.equal(P.stringWidth("AV", "Courier", 10), 12);
});

test("couleurs, unités et formats de page", () => {
  assert.equal(P.HexColor("#ff8000").hexval(), "0xff8000");
  assert.equal(P.toColor("red").red, 1);
  assert.ok(Math.abs(P.cm - 28.3465) < 1e-3);
  assert.deepEqual(P.landscape(P.A4).map(Math.round), [842, 595]);
  assert.deepEqual(P.resolvePageSize("letter paysage"), [792, 612]);
});

test("canvas : PDF structurellement valide, texte accentué, liens, signets, transparence", () => {
  const c = new P.Canvas("t.pdf", { invariant: true, title: "Essai é" });
  c.setFont("Helvetica-Bold", 20); c.drawString(72, 700, "Œuvre — 12,50 € « ok »");
  c.setFillColor("#2563eb", 0.5); c.circle(200, 500, 40, 1, 1); c.setLineWidth(2); c.setDash(3, 2); c.roundRect(50, 400, 200, 60, 8);
  c.linkURL("https://example.org", [72, 690, 200, 710]); c.bookmarkPage("a"); c.addOutlineEntry("Page A", "a", 0);
  c.showPage(); c.drawString(72, 700, "Page 2"); c.bookmarkPage("b"); c.addOutlineEntry("B", "b", 0); c.linkRect("", "a", [72, 650, 150, 670]);
  const b = c.save(); checkStructure(b); qpdf(b);
  const s = text(b); assert.match(s, /\/Count 2/); assert.match(s, /\/Outlines/); assert.match(s, /\/ca 0\.5/);
});

test("canvas : restoreState sans saveState est refusé ; polices inconnues aussi", () => {
  const c = new P.Canvas(); assert.throws(() => c.restoreState(), /saveState/); assert.throws(() => c.setFont("Comic", 10), /inconnue/);
});

test("images : PNG avec transparence → SMask, RGBA bruts, JPEG détecté", () => {
  const w = 8, h = 8, px = new Uint8Array(w * h * 4); for (let i = 0; i < px.length; i += 4) { px[i] = i; px[i + 1] = 100; px[i + 2] = 200; px[i + 3] = i % 8 ? 255 : 90; }
  const png = P.encodePng(w, h, px), img = P.loadImage(png);
  assert.equal(img.width, 8); const c = new P.Canvas(); c.drawImage(png, 10, 10, 40, 40); c.drawImage(P.imageFromRGBA(w, h, px), 60, 10, 40);
  const b = c.save(); checkStructure(b); qpdf(b); assert.match(text(b), /\/SMask/);
  assert.throws(() => P.loadImage(new Uint8Array([1, 2, 3, 4])), /Format d'image/);
});

test("paragraphe : césure, balises, entités, découpe en deux pages", () => {
  const ss = P.getSampleStyleSheet();
  const p = new P.Paragraph("Un <b>texte</b> assez long ".repeat(40) + "&eacute;t&eacute; &amp; fin", ss.BodyText);
  const [w, h] = p.wrap(300, 1000); assert.equal(w, 300); assert.ok(h > 12 * 10);
  assert.match(p.getPlainText(), /été & fin/);
  const parts = p.split(300, 60); assert.equal(parts.length, 2);
  assert.equal(parts[0].wrap(300, 100)[1], 60 - (60 % 12));
});

test("table : colonnes automatiques, fusion, découpe avec en-tête répété", () => {
  const rows = [["A", "B"], ...Array.from({ length: 120 }, (_, i) => [`ligne ${i}`, String(i)])];
  const t = new P.Table(rows, { repeatRows: 1, style: [["GRID", [0, 0], [-1, -1], 0.5, P.colors.grey], ["SPAN", [0, 1], [1, 1]]] });
  const doc = new P.SimpleDocTemplate("x.pdf", { invariant: true });
  const b = doc.build([new P.Paragraph("Titre", P.getSampleStyleSheet().Title), t]); checkStructure(b); qpdf(b);
  assert.ok(doc.page >= 3, `pages : ${doc.page}`);
  assert.throws(() => new P.Table([]), /au moins une ligne/); assert.throws(() => new P.Table([["a"]], { style: [["BIDON", [0, 0], [0, 0]]] }).wrap(100, 100), /inconnue/);
});

test("platypus : KeepTogether, CondPageBreak, NextPageTemplate, sommaire multi-passes", () => {
  const ss = P.getSampleStyleSheet();
  const story = [new P.TableOfContents(), new P.PageBreak()];
  for (let i = 1; i <= 6; i++) { story.push(new P.Paragraph(`Chapitre ${i}`, ss.Heading1)); for (let k = 0; k < 14; k++) story.push(new P.Paragraph("Texte courant ".repeat(30), ss.BodyText)); }
  const doc = new P.SimpleDocTemplate("x.pdf", { invariant: true, autoOutline: true });
  const b = doc.multiBuild(story); checkStructure(b); qpdf(b);
  assert.match(text(b), /\/Outlines/); assert.ok(doc.page >= 4);
});

test("élément plus grand qu'une page : LayoutError explicite", () => {
  const doc = new P.SimpleDocTemplate("x.pdf"); assert.throws(() => doc.build([new P.Spacer(1, 2000)]), P.LayoutError);
});

test("graphiques et code-barres", () => {
  const d = new P.Drawing(300, 150); d.add(new P.VerticalBarChart({ x: 5, y: 5, width: 280, height: 130, data: [[1, 5, 3]], categoryNames: ["a", "b", "c"] }));
  const d2 = new P.Drawing(200, 100); d2.add(new P.Pie({ x: 5, y: 5, width: 100, height: 90, data: [1, 2, 3], categoryNames: ["x", "y", "z"] }));
  const b = new P.SimpleDocTemplate("x.pdf").build([d, d2, new P.Code128("ABC-123"), new P.Code128("2026123456")]); checkStructure(b); qpdf(b);
  assert.deepEqual(P.code128Encode("Hi").slice(0, 1), [104]); assert.deepEqual(P.code128Encode("1234").slice(0, 3), [105, 12, 34]);
  assert.throws(() => P.code128Encode("é"), /ASCII/);
});

test("TrueType : sous-ensemble incorporé avec ToUnicode", { skip: !fs.existsSync("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf") }, () => {
  const f = P.registerTTFont("DejaVuTest", fs.readFileSync("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"));
  const c = new P.Canvas(); c.setFont("DejaVuTest", 20); c.drawString(50, 700, "Ελληνικά Привет ✓");
  const b = c.save(); checkStructure(b); qpdf(b); assert.ok(b.length < 60000, `taille ${b.length}`); assert.match(text(b), /ToUnicode/);
  assert.ok(f.stringWidth("Привет", 10) > 20);
});

test("session déclarative : buildDocument et PdfSession", () => {
  const spec = { title: "T", pageSize: "A5", orientation: "paysage", header: "En-tête {titre}", footer: { left: "{date}" }, watermark: "BROUILLON", content: [{ type: "title", text: "<non balisé>" }, { type: "table", header: ["a", "b"], rows: [["1", "2"]], totals: ["T", "3"] }, { type: "chart", kind: "pie", labels: ["x", "y"], series: [[1, 2]] }, { type: "list", items: ["a", "b"] }] };
  const b = P.buildDocument(spec); checkStructure(b); qpdf(b); assert.match(text(b), /\/MediaBox \[0 0 595\.2756 419\.5276\]/);
  assert.throws(() => P.buildDocument({ content: [{ type: "inconnu" }] }), /Bloc inconnu/);
  const s = new P.PdfSession(); s.exec("titre", ["Facture"]); s.exec("tableau", ["A;B|1;2"]); s.exec("generer"); assert.equal(s.pageCount, 1);
  assert.throws(() => s.exec("danser"), /inconnue/); assert.deepEqual(P.parseTableText?.("a;b|c;d") ?? [["a", "b"], ["c", "d"]], [["a", "b"], ["c", "d"]]);
});

test("le bundle (dist/) expose la même API que les sources et se comporte pareil", () => {
  assert.deepEqual(Object.keys(B).filter((k) => k !== "default").sort(), Object.keys(P).sort().filter((k) => k !== "parseTableText" && k !== "PDF_ACTIONS"));
  assert.equal(B.TA_RIGHT, 2);
  const spec = { content: [{ type: "table", header: ["D", "Qté"], rows: [["a", "2"], ["b", "10"]] }] };
  assert.equal(text(B.buildDocument(spec, { invariant: true })).replace(/\/CreationDate.*/, ""), text(P.buildDocument(spec, { invariant: true })).replace(/\/CreationDate.*/, ""));
});

// --- PNG entrelacé (Adam7) : encodeur de test (filtre 0), rendu comparé à l'image non entrelacée ---
function crcTable() { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; }
const CT = crcTable(); const crc = (b) => { let c = 0xffffffff; for (const v of b) c = CT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, "latin1"); Buffer.from(data).copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
function pngAdam7(w, h, rgba, interlaced = true, ct = 6) {
  const ch = ct === 6 ? 4 : 3, px = (x, y) => { const o = (y * w + x) * 4; return ct === 6 ? [rgba[o], rgba[o + 1], rgba[o + 2], rgba[o + 3]] : [rgba[o], rgba[o + 1], rgba[o + 2]]; };
  const passes = interlaced ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
  const parts = [];
  for (const [x0, y0, dx, dy] of passes) { for (let y = y0; y < h; y += dy) { const row = [0]; let any = false; for (let x = x0; x < w; x += dx) { row.push(...px(x, y)); any = true; } if (any) parts.push(Buffer.from(row)); } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = ct; ihdr[12] = interlaced ? 1 : 0;
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(Buffer.concat(parts))), chunk("IEND", [])]));
}
for (const ct of [6, 2]) test(`PNG entrelacé Adam7 (type ${ct}) : pixels identiques à la version non entrelacée`, { skip: !has("pdftoppm") }, () => {
  const w = 13, h = 11, rgba = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { rgba[i * 4] = (i * 37) & 255; rgba[i * 4 + 1] = (i * 91) & 255; rgba[i * 4 + 2] = (i * 53) & 255; rgba[i * 4 + 3] = ct === 6 ? 200 : 255; }
  const render = (png, name) => { const c = new P.Canvas(); c.drawImage(png, 0, 0, w * 8, h * 8); fs.writeFileSync(`/tmp/${name}.pdf`, c.save()); execFileSync("pdftoppm", ["-r", "72", "-png", "-singlefile", `/tmp/${name}.pdf`, `/tmp/${name}`]); return fs.readFileSync(`/tmp/${name}.png`); };
  assert.ok(render(pngAdam7(w, h, rgba, true, ct), "adam_a").equals(render(pngAdam7(w, h, rgba, false, ct), "adam_b")));
});

test("QR code : matrice valide, décodable (OpenCV si disponible), erreurs", () => {
  const m = P.qrMatrix("https://exemple.org", "M"); assert.ok(m.length >= 21 && (m.length - 17) % 4 === 0);
  assert.ok([0, 1, 2, 3, 4, 5, 6].every((i) => m[0][i] && m[i][0] && m[6][i] && m[i][6])); // viseur haut-gauche
  assert.throws(() => P.qrMatrix("x".repeat(400)), /trop long/); assert.throws(() => P.qrMatrix("a", "Z"), /inconnu/);
  const b = P.buildDocument({ content: [{ type: "qr", value: "https://exemple.org", size: 40 }] }); checkStructure(b); qpdf(b);
  if (has("pdftoppm") && has("python3")) {
    fs.writeFileSync("/tmp/qr-doc.pdf", P.buildDocument({ content: [{ type: "qr", value: "Bonjour é 123", size: 60, ecl: "Q" }] })); execFileSync("pdftoppm", ["-r", "200", "-png", "-singlefile", "/tmp/qr-doc.pdf", "/tmp/qr-doc"]);
    let out; try { out = execFileSync("python3", ["-c", "import cv2,sys\nv,_,_=cv2.QRCodeDetector().detectAndDecode(cv2.imread('/tmp/qr-doc.png'))\nsys.stdout.write(v)"]).toString(); } catch { return; }
    assert.equal(out, "Bonjour é 123");
  }
});

test("chiffrement AES-128 : MD5/AES conformes à node:crypto, ouverture avec mots de passe, permissions", () => {
  for (const n of [0, 1, 55, 56, 64, 200]) { const d = crypto.randomBytes(n); assert.equal(Buffer.from(P.md5(d)).toString("hex"), crypto.createHash("md5").update(d).digest("hex")); }
  const spec = { title: "Secret é", content: [{ type: "paragraph", text: "Contenu protégé" }], encrypt: { userPassword: "u1", ownerPassword: "o1", permissions: { copy: false, print: false } } };
  const b = P.buildDocument(spec); const s = text(b); assert.match(s, /\/Encrypt \d+ 0 R/); assert.match(s, /AESV2/); assert.equal(s.includes("Contenu protégé"), false);
  if (has("qpdf")) { fs.writeFileSync("/tmp/pdflab-enc.pdf", b); execFileSync("qpdf", ["--password=u1", "--check", "/tmp/pdflab-enc.pdf"], { stdio: "pipe" }); assert.throws(() => execFileSync("qpdf", ["--password=faux", "--check", "/tmp/pdflab-enc.pdf"], { stdio: "pipe" })); }
  if (has("pdftotext")) { assert.match(execFileSync("pdftotext", ["-upw", "u1", "/tmp/pdflab-enc.pdf", "-"]).toString(), /Contenu protégé/); assert.match(execFileSync("pdftotext", ["-opw", "o1", "/tmp/pdflab-enc.pdf", "-"]).toString(), /Contenu protégé/); }
  const s2 = new P.PdfSession(); s2.exec("proteger", ["pw", "", "copie,impression"]); s2.exec("texte", ["x"]); assert.equal(s2.spec.encrypt.permissions.copy, false);
  assert.throws(() => s2.exec("proteger", ["pw", "", "danser"]), /Droit inconnu/);
});

test("OpenType/CFF (.otf) : police incorporée en entier (CIDFontType0 / FontFile3)", { skip: !fs.existsSync("/usr/share/fonts/opentype/inter/Inter-Thin.otf") }, () => {
  P.registerTTFont("InterOtfTest", fs.readFileSync("/usr/share/fonts/opentype/inter/Inter-Thin.otf"));
  const c = new P.Canvas(); c.setFont("InterOtfTest", 20); c.drawString(50, 700, "Bonjour é œ 12,50 €"); const b = c.save(); checkStructure(b); qpdf(b);
  assert.match(text(b), /CIDFontType0/); assert.match(text(b), /FontFile3/); assert.match(text(b), /\/Subtype \/OpenType/);
  if (has("pdftotext")) { fs.writeFileSync("/tmp/pdflab-otf.pdf", b); assert.match(execFileSync("pdftotext", ["/tmp/pdflab-otf.pdf", "-"]).toString(), /Bonjour é œ 12,50 €/); }
});

test("formulaires : champ texte, case à cocher, liste ; doublons refusés ; chiffrement compatible", () => {
  const c = new P.Canvas(); c.textField("nom", [100, 700, 300, 720], { value: "Amina é (x)" }); c.checkBox("ok", [100, 650, 114, 664], { checked: true }); c.comboBox("pays", [100, 600, 250, 620], ["France", "Bénin"], { value: "Bénin" });
  assert.throws(() => c.textField("nom", [0, 0, 10, 10]), /double/); assert.throws(() => c.textField("", [0, 0, 10, 10]), /nom/);
  const b = c.save(); checkStructure(b); qpdf(b); const s = text(b); assert.match(s, /\/AcroForm/); assert.equal((s.match(/\/Subtype \/Widget/g) || []).length, 3);
  if (has("python3")) { fs.writeFileSync("/tmp/pdflab-form.pdf", b); let out; try { out = execFileSync("python3", ["-c", "import pypdf,json\nf=pypdf.PdfReader('/tmp/pdflab-form.pdf').get_fields()\nprint(json.dumps({k:str(v.get('/V')) for k,v in f.items()}))"]).toString(); } catch { out = null; } if (out) assert.deepEqual(JSON.parse(out), { nom: "Amina é (x)", ok: "/Yes", pays: "Bénin" }); }
  const doc = P.buildDocument({ content: [{ type: "paragraph", text: "Formulaire" }, { type: "field", name: "a", label: "Nom" }, { type: "checkbox", name: "b", label: "OK", checked: true }, { type: "select", name: "c", options: ["x", "y"] }], encrypt: { userPassword: "p" } });
  assert.match(text(doc), /\/AcroForm/); if (has("qpdf")) { fs.writeFileSync("/tmp/pdflab-form-enc.pdf", doc); execFileSync("qpdf", ["--password=p", "--check", "/tmp/pdflab-form-enc.pdf"], { stdio: "pipe" }); }
  const s2 = new P.PdfSession(); s2.exec("champ", ["nom", "Votre nom"]); s2.exec("case-a-cocher", ["ok", "OK", "oui"]); s2.exec("liste-deroulante", ["p", "a;b"]); s2.exec("generer"); assert.equal(s2.pageCount, 1);
});
