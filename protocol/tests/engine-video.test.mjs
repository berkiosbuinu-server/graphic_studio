// Moteur BRP : commande « video » → cmd video vers le client, état suivi par le moteur, état réel remonté par l'événement « media ».
import test from "node:test";
import assert from "node:assert/strict";
import { BrpEngine } from "../engine.mjs";
import { validateMessage } from "../berkios-protocol.mjs";

const TINY = "data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC";
const script = (...lines) => ({ language: "berkios", source: lines.join("\n") + "\n" });
const btn = (id, ...lines) => ({ id, name: id, type: "button", text: id, x: 0, y: 0, width: 80, height: 30, visible: true, script: script("quand clic", ...lines) });
const project = () => ({
  name: "Vidéo", mainInterfaceId: "main",
  interfaces: [{ id: "main", name: "Accueil", kind: "page", widgets: [
    { id: "lecteur", name: "lecteur", type: "video", text: "Lecteur", x: 0, y: 0, width: 320, height: 180, visible: true, videoSrc: TINY },
    { id: "vide", name: "vide", type: "video", text: "Sans vidéo", x: 0, y: 200, width: 320, height: 180, visible: true },
    { id: "info", name: "info", type: "label", text: "", x: 0, y: 400, width: 200, height: 20, visible: true },
    { id: "adresse", name: "adresse", type: "input", text: "Adresse", x: 0, y: 430, width: 200, height: 30, visible: true },
    btn("ouvrir", 'video source "lecteur"', "video jouer"),
    btn("ouvrir_vide", 'video source "vide"'),
    btn("volume", "video volume 40", 'video vitesse +0.5', "video muet oui"),
    btn("url", 'video source "https://exemple.org/films/demo.mp4"'),
    btn("piege", 'video source "javascript:alert(1)"'),
    btn("jouer_seul", "video jouer"),
    btn("lire", 'set "info" "{video.etat}|{video.temps}/{video.duree}|{video.volume}|{video.vitesse}|{video.titre}"'),
    btn("adr", 'video source "adresse"'),
  ] }],
});

function start() {
  const out = [];
  const engine = new BrpEngine(project(), (m) => { validateMessage(m); out.push(m); });
  engine.receive({ t: "hello", v: 1 });
  const click = async (id) => { engine.receive({ t: "event", iface: "main", id, name: "click" }); await engine.idle(); };
  const cmds = () => out.filter((m) => m.t === "cmd" && m.name === "video").map((m) => m.args);
  const texts = () => out.filter((m) => m.t === "patch").flatMap((m) => m.ops).filter((o) => o.id === "info" && o.path === "text").map((o) => o.value);
  const toasts = () => out.filter((m) => m.t === "cmd" && m.name === "toast").map((m) => m.args);
  return { engine, out, click, cmds, texts, toasts };
}

test("video source d'un composant vidéo : la source reste chez le client, puis jouer", async () => {
  const { click, cmds } = start();
  await click("ouvrir");
  assert.deepEqual(cmds(), [
    { action: "source", value: "", interface: "main", id: "lecteur" },
    { action: "play", value: "", interface: "main", id: "lecteur" },
  ]);
});

test("l'état est suivi par le moteur et lisible par {video.*}", async () => {
  const { click, texts, cmds } = start();
  await click("ouvrir");
  await click("volume");
  await click("lire");
  assert.deepEqual(cmds().slice(2).map((c) => [c.action, c.value]), [["volume", "40"], ["speed", "+0.5"], ["mute", "oui"]]);
  assert.equal(texts().at(-1), "En lecture|0:00/0:00|0|1.5|lecteur"); // muet : volume affiché 0
});

test("l'état réel remonté par le client (événement media) alimente temps, durée et état", async () => {
  const { engine, click, texts } = start();
  await click("ouvrir");
  engine.receive({ t: "event", iface: "main", id: "lecteur", name: "media", state: { time: 65.4, duration: 200, status: "paused", volume: 70, speed: 2, width: 320, height: 180 } });
  await click("lire");
  assert.equal(texts().at(-1), "En pause|1:05/3:20|70|2|lecteur");
  // valeurs hors bornes ou d'un autre composant : ignorées / bornées
  engine.receive({ t: "event", iface: "main", id: "vide", name: "media", state: { time: 999, status: "ended" } });
  engine.receive({ t: "event", iface: "main", id: "lecteur", name: "media", state: { time: -5, volume: 900, speed: 99, status: "<script>", error: "x".repeat(500) } });
  await click("lire");
  assert.equal(texts().at(-1), "En pause|0:00/3:20|100|4|lecteur");
  assert.equal(engine.video.error.length, 200);
});

test("sans vidéo choisie, l'écho du client est ignoré et « jouer » est refusé clairement", async () => {
  const { engine, click, cmds, toasts, texts } = start();
  engine.receive({ t: "event", iface: "main", id: "lecteur", name: "media", state: { time: 50, status: "playing" } });
  await click("lire");
  assert.equal(texts().at(-1), "Aucune vidéo|0:00/0:00|80|1|");
  await click("jouer_seul");
  assert.deepEqual(cmds(), []);
  assert.match(toasts().at(-1).text, /Aucune vidéo/);
});

test("sources : une adresse https est transmise, javascript: et un lecteur sans vidéo sont refusés", async () => {
  const { click, cmds, toasts } = start();
  await click("url");
  assert.deepEqual(cmds(), [{ action: "source", value: "https://exemple.org/films/demo.mp4", interface: "main", id: "lecteur" }]);
  await click("piege");
  await click("ouvrir_vide");
  assert.equal(cmds().length, 1);
  assert.match(toasts()[0].text, /refusée/);
  assert.match(toasts()[1].text, /pas encore de vidéo/);
});

test("une saisie de champ sert d'adresse vidéo", async () => {
  const { engine, click, cmds } = start();
  engine.receive({ t: "event", iface: "main", id: "adresse", name: "change", value: "https://exemple.org/a.webm" });
  await click("adr");
  assert.equal(cmds()[0].value, "https://exemple.org/a.webm");
});

test("une nouvelle session (hello) remet le lecteur à zéro", async () => {
  const { engine, click } = start();
  await click("ouvrir");
  engine.receive({ t: "hello", v: 1 });
  assert.equal(engine.video.status, "none");
  assert.equal(engine.video.source, "");
});
