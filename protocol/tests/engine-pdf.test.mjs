import test from "node:test";
import assert from "node:assert/strict";
import { BrpEngine } from "../engine.mjs";

const script = (...l) => ({ language: "berkios", source: l.join("\n") + "\n" });
const project = () => ({ name: "T", mainInterfaceId: "main", interfaces: [{ id: "main", name: "Accueil", kind: "page", widgets: [
  { id: "go", name: "go", type: "button", text: "Go", x: 0, y: 0, width: 80, height: 30, script: script("quand clic", '  pdf nouveau "Facture"', '  pdf titre "Facture 1"', '  pdf tableau "A;B|1;2"', '  pdf qr "https://exemple.org"', '  pdf apercu') },
  { id: "dl", name: "dl", type: "button", text: "DL", x: 0, y: 40, width: 80, height: 30, script: script("quand clic", '  pdf texte "Bonjour"', '  pdf proteger "pw" "" "copie"', '  pdf telecharger "mon.pdf"') },
] }] });
const wait = () => new Promise((r) => setTimeout(r, 5));

test("commande pdf : le moteur construit le PDF et l'envoie au client via pdf.apercu", async () => {
  const out = []; const e = new BrpEngine(project(), (m) => out.push(m), {}); e.receive({ t: "hello", v: 1, client: "t" }); await wait();
  e.receive({ t: "event", iface: "main", id: "go", name: "click" }); await wait(); await wait();
  const svc = out.find((m) => m.t === "service" && m.name === "pdf.apercu"); assert.ok(svc, "service pdf.apercu émis");
  assert.equal(svc.args.pages, 1); const bytes = Buffer.from(svc.args.base64, "base64"); assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  e.receive({ t: "result", id: svc.id, ok: true, value: true });
});

test("commande pdf : téléchargement protégé par mot de passe", async () => {
  const out = []; const e = new BrpEngine(project(), (m) => out.push(m), {}); e.receive({ t: "hello", v: 1, client: "t" }); await wait();
  e.receive({ t: "event", iface: "main", id: "dl", name: "click" }); await wait(); await wait();
  const svc = out.find((m) => m.name === "pdf.telecharger"); assert.ok(svc); assert.equal(svc.args.filename, "mon.pdf");
  assert.match(Buffer.from(svc.args.base64, "base64").toString("latin1"), /\/Encrypt \d+ 0 R/);
  e.receive({ t: "result", id: svc.id, ok: false, error: { message: "service non disponible" } }); await wait();
  assert.ok(out.some((m) => m.t === "cmd" && m.name === "toast" && /non disponible/.test(m.args.text)));
});

import { readFileSync } from "node:fs";
test("exemple pdflab-facture.berkios.json : aperçu et version protégée produisent de vrais PDF", async () => {
  const proj = JSON.parse(readFileSync(new URL("../../examples/application/pdf/pdflab-facture.berkios.json", import.meta.url), "utf8"));
  for (const [btn, svcName, encrypted] of [["b_apercu", "pdf.apercu", false], ["b_protege", "pdf.telecharger", true]]) {
    const out = []; const e = new BrpEngine(structuredClone(proj), (m) => out.push(m), {}); e.receive({ t: "hello", v: 1, client: "t" }); await wait();
    for (const [id, v] of [["client", "Amina"], ["objet", "Matériel"], ["d1", "Clavier"], ["q1", "2"], ["p1", "40"]]) e.receive({ t: "event", iface: "main", id, name: "change", value: v });
    await wait(); e.receive({ t: "event", iface: "main", id: btn, name: "click" }); await wait(); await wait();
    const svc = out.find((m) => m.name === svcName); assert.ok(svc, `${btn} → ${svcName} (${JSON.stringify(out.filter((m) => m.name === "toast").map((m) => m.args.text))})`);
    const s = Buffer.from(svc.args.base64, "base64").toString("latin1"); assert.ok(s.startsWith("%PDF-")); assert.equal(/\/Encrypt \d+ 0 R/.test(s), encrypted);
    e.receive({ t: "result", id: svc.id, ok: true, value: true });
  }
});
