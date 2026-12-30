import test from "node:test";
import assert from "node:assert/strict";
import { validateContracts } from "../src/model/interface-contracts.ts";
import { addInterface } from "../src/model/interfaces.ts";
import { assembleProject, splitProject } from "../src/model/project-folder.ts";
import { createStarterProject, parseProject, serializeProject, type BerkiosWidget } from "../src/model/project.ts";

const button = (name: string, action: Record<string, unknown>): BerkiosWidget => ({ id: name, type: "button", name, text: name, x: 0, y: 0, width: 80, height: 30, visible: true, locked: false, style: {}, buttonAction: action } as never);

function sample() {
  const p = createStarterProject("standalone");
  const fiche = addInterface(p, "Fiche client", "modal");
  fiche.contract = { params: [{ name: "clientId", type: "number", required: true }, { name: "mode", type: "text", default: "lecture" }], returns: [{ name: "saved", type: "boolean" }], events: ["enregistre"] };
  return { p, fiche };
}

test("le contrat et les arguments survivent à serialize → parse", () => {
  const { p, fiche } = sample();
  p.interfaces[0].widgets.push(button("ouvrir", { type: "open-interface", targetInterfaceId: fiche.id, args: { clientId: "42" } }));
  const back = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(back.ok);
  if (!back.ok) return;
  assert.deepEqual(back.project.interfaces[1].contract, fiche.contract);
  assert.deepEqual(back.project.interfaces[0].widgets.at(-1)?.buttonAction?.args, { clientId: "42" });
});

test("appel conforme : aucun problème", () => {
  const { p, fiche } = sample();
  p.interfaces[0].widgets.push(button("ouvrir", { type: "open-interface", targetInterfaceId: fiche.id, args: { clientId: "42" } }));
  assert.deepEqual(validateContracts(p), []);
});

test("paramètre obligatoire manquant, inconnu, valeur non numérique", () => {
  const { p, fiche } = sample();
  p.interfaces[0].widgets.push(button("a", { type: "open-interface", targetInterfaceId: fiche.id }));
  p.interfaces[0].widgets.push(button("b", { type: "open-interface", targetInterfaceId: fiche.id, args: { clientId: "1", zzz: "x" } }));
  p.interfaces[0].widgets.push(button("c", { type: "open-interface", targetInterfaceId: fiche.id, args: { clientId: "abc" } }));
  const issues = validateContracts(p);
  assert.ok(issues.some((i) => i.widgetName === "a" && i.level === "error" && i.message.includes("clientId")));
  assert.ok(issues.some((i) => i.widgetName === "b" && i.message.includes("zzz")));
  assert.ok(issues.some((i) => i.widgetName === "c" && i.level === "warning"));
  assert.ok(!issues.some((i) => i.message.includes("mode")), "mode a une valeur par défaut");
});

test("paramètre dupliqué et cible inexistante", () => {
  const { p, fiche } = sample();
  fiche.contract!.params!.push({ name: "clientId", type: "text" });
  p.interfaces[0].widgets.push(button("x", { type: "open-interface", targetInterfaceId: "fantome" }));
  const msgs = validateContracts(p).map((i) => i.message).join("\n");
  assert.match(msgs, /deux fois/);
  assert.match(msgs, /inexistant/);
});

test("les arguments des événements sont aussi vérifiés ; le contrat apparaît dans le manifeste", () => {
  const { p, fiche } = sample();
  const w = button("ev", { type: "none" }); (w as { events?: unknown }).events = [{ event: "click", actions: [{ type: "open-interface", targetInterfaceId: fiche.id }] }];
  p.interfaces[0].widgets.push(w);
  assert.ok(validateContracts(p).some((i) => i.widgetName === "ev"));
  const files = splitProject(p);
  const manifest = JSON.parse(files["manifest.json"]);
  assert.deepEqual(manifest.interfaces[1].contract.events, ["enregistre"]);
  const back = assembleProject(files);
  assert.ok(back.ok && back.project.interfaces[1].contract?.params?.length === 2);
});

test("nom de paramètre invalide ignoré à la lecture", () => {
  const { p } = sample();
  const raw = JSON.parse(serializeProject(p)); raw.interfaces[1].contract.params.push({ name: "1 mauvais!", type: "text" });
  const back = parseProject(raw); assert.ok(back.ok);
  if (back.ok) assert.equal(back.project.interfaces[1].contract?.params?.length, 2);
});
