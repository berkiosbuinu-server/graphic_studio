import test from "node:test";
import assert from "node:assert/strict";
import { addAppModule, ensureApplication } from "../src/model/app-modules.ts";
import { startProjectApplication, callModuleFromInterface, parseModuleCall } from "../src/model/app-runtime.ts";

const host = () => ({}) as { appModules?: never; application?: never };

test("sans module ni CetteApplication, rien ne démarre", async () => {
  assert.equal(await startProjectApplication(host() as never), null);
});

test("un module démarre, partage son état et répond aux appels d'une interface", async () => {
  const p = host() as any;
  addAppModule(p, "Compteur", `module "Compteur"

fonction demarrer() -> Vide
  etat_notifier("compteur.pret", vrai)

publique fonction double(n: Entier) -> Entier
  retourner n * 2

fonction secrete() -> Entier
  retourner 1
`);
  ensureApplication(p);
  const app = await startProjectApplication(p);
  assert.ok(app);
  assert.equal((app!.getState("compteur.pret")), true);
  assert.equal(await callModuleFromInterface(app, "compteur.double", [21]), 42);
  await assert.rejects(() => callModuleFromInterface(app, "compteur.secrete"), /pas publique/);
  await assert.rejects(() => callModuleFromInterface(app, "inconnu.f"), /inconnu/);
  await app!.stop();
});

test("appel invalide et hôte absent", async () => {
  assert.equal(parseModuleCall("sans_point"), null);
  assert.deepEqual(parseModuleCall("sync_manager.enregistrerEcriture"), { module: "sync_manager", function: "enregistrerEcriture" });
  await assert.rejects(() => callModuleFromInterface(null, "a.b"), /Aucun module/);
  await assert.rejects(() => callModuleFromInterface({} as never, "mauvais"), /invalide/);
});

test("une commande de plateforme asynchrone est attendue", async () => {
  const p = host() as any;
  addAppModule(p, "Reseau", `module "Reseau"

publique fonction connecte() -> Bool
  soit r = reseau_connecte()
  retourner r.value == vrai
`);
  const app = await startProjectApplication(p, { commands: async () => { await new Promise((r) => setTimeout(r, 5)); return { value: true }; } });
  assert.equal(await callModuleFromInterface(app, "reseau.connecte"), true);
});
