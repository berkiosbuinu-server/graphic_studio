// Exemple examples/berkios-code/1.3/education/alphabetisation-syllabique.berkios.json :
// projet valide, scripts sans diagnostic, navigation cohérente, puis parcours simulés (hôte en mémoire) de chaque interface.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProject } from "../src/model/project.ts";
import { parseComponentScript, runComponentScriptSource, runInterfaceScript, type ScriptHost } from "../src/model/component-script.ts";

const raw = readFileSync(new URL("../../examples/berkios-code/1.3/education/alphabetisation-syllabique.berkios.json", import.meta.url), "utf8");
const parsed: any = parseProject(JSON.parse(raw));
const project = parsed.project;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Hôte en mémoire : une interface affichée, variables, mémoire (stocker/lire), voix et sons enregistrés. */
function makeApp(ifaceId: string, memory = new Map<string, string>()) {
  const iface = project.interfaces.find((i: any) => i.id === ifaceId);
  const state = new Map<string, any>(iface.widgets.map((w: any) => [w.id, { text: w.text ?? "", visible: w.visible !== false, x: w.x, y: w.y }]));
  const vars = new Map<string, string>();
  const spoken: string[] = [], sounds: [string, string[]][] = [], errors: string[] = [], colors: Record<string, string> = {}, gotos: string[] = [];
  const find = (ref: string): string | undefined => {
    if (state.has(ref)) return ref;
    const byName = iface.widgets.find((w: any) => w.name === ref); if (byName) return byName.id;
    const low = ref.toLowerCase();
    return [...state.entries()].find(([, s]) => String(s.text).toLowerCase() === low)?.[0];
  };
  const need = (ref: string) => { const id = find(ref); if (!id) throw new Error(`Composant introuvable : « ${ref} »`); return state.get(id); };
  const host: ScriptHost = {
    has: (r) => r.startsWith("$") || find(r) !== undefined,
    get: (r) => (r.startsWith("$") ? vars.get(r) ?? "" : String(need(r).text)),
    set: (r, v) => { if (r.startsWith("$")) vars.set(r, v); else need(r).text = v; },
    visibility: (r, how) => { const s = need(r); s.visible = how === "show" ? true : how === "hide" ? false : !s.visible; },
    notify: (m, kind) => { if (kind === "error") errors.push(m); },
    open: () => {}, goto: (t) => { gotos.push(t); },
    place: (r, x, y) => { const s = need(r); s.x = x; s.y = y; },
    store: (k, v) => { memory.set(k, v); }, recall: (k) => memory.get(k) ?? null, forget: (k) => { memory.delete(k); },
    style: (r, prop, v) => { colors[`${find(r)}:${prop}`] = v; }, focus: () => {}, beep: () => {}, confirm: async () => true,
    sound: (action, args) => { sounds.push([action, args]); if (action === "speak") spoken.push(args[0]); },
  } as ScriptHost;
  const code: string = iface.script?.source ?? "";
  const run = (source: string, event: "click" | "load" = "click") => {
    const r = runComponentScriptSource(source, event, host, code);
    if (!r.ok) errors.push(r.error ?? "erreur");
    return r;
  };
  const app = {
    iface, state, vars, spoken, sounds, errors, colors, gotos, memory, host,
    text: (id: string) => String(state.get(id).text), visible: (id: string) => state.get(id).visible as boolean,
    click: (id: string) => run(iface.widgets.find((w: any) => w.id === id).script.source),
    call: (name: string) => run(`quand clic\n  ${name}`),
    load: () => { if (code) { const r = runInterfaceScript(code, host); if (!r.ok) errors.push(r.error ?? "erreur"); } const init = iface.widgets.find((w: any) => w.id.endsWith("_init")); if (init) run(init.script.source, "load"); return app; },
  };
  return app;
}

test("alphabétisation : projet valide, 8 interfaces, accueil principal", () => {
  assert.equal(parsed.ok, true, JSON.stringify(parsed.error));
  assert.deepEqual(project.interfaces.map((i: any) => i.id), ["accueil", "alphabet", "syllabes", "mots", "ecrire", "dictee", "jeu_syllabe", "jeu_ordre"]);
  assert.equal(project.mainInterfaceId, "accueil");
  const pad = project.interfaces.find((i: any) => i.id === "ecrire").widgets.find((w: any) => w.id === "e_pad");
  assert.equal(pad.componentId, "input.signaturepad");
});

test("alphabétisation : tous les scripts (composants et interfaces) s'analysent sans diagnostic", () => {
  let n = 0;
  for (const it of project.interfaces) {
    const code = it.script?.source ?? "";
    if (code) { n++; assert.deepEqual(parseComponentScript(code, { scope: "interface" }).diagnostics, [], `interface ${it.id}`); }
    for (const w of it.widgets) if (w.script?.source) { n++; assert.deepEqual(parseComponentScript(w.script.source, { interfaceSource: code }).diagnostics, [], `${it.id}/${w.id}`); }
  }
  assert.ok(n >= 100, `scripts : ${n}`);
});

test("alphabétisation : chaque « aller » vise une interface existante et chaque interface a un bouton Accueil", () => {
  const ids = new Set(project.interfaces.map((i: any) => i.id));
  for (const it of project.interfaces) {
    for (const w of it.widgets) for (const m of (w.script?.source ?? "").matchAll(/aller "([^"]+)"/g)) assert.ok(ids.has(m[1]), `${it.id}/${w.id} → ${m[1]}`);
    if (it.id !== "accueil") assert.ok(it.widgets.some((w: any) => /aller "accueil"/.test(w.script?.source ?? "")), `${it.id} sans retour`);
  }
  const accueil = project.interfaces[0];
  for (const target of ids) if (target !== "accueil") assert.ok(accueil.widgets.some((w: any) => w.script?.source?.includes(`aller "${target}"`)), `accueil ne mène pas à ${target}`);
});

test("alphabétisation : chaque composant à script s'exécute sans erreur (clic ou chargement) et la voix passe par « dire »", async () => {
  let clicks = 0, speeches = 0;
  for (const it of project.interfaces) {
    for (const w of it.widgets) {
      if (!w.script?.source || w.type === "input") continue;
      const app = makeApp(it.id).load();
      app.errors.length = 0;
      const r = app.click(w.id);
      assert.equal(r.ok, true, `${it.id}/${w.id} : ${r.error}`);
      clicks++; speeches += app.spoken.length;
      await wait(0);
      assert.deepEqual(app.errors, [], `${it.id}/${w.id}`);
    }
  }
  assert.ok(clicks > 90 && speeches > 40, `clics ${clicks}, lectures ${speeches}`);
});

test("alphabet : une lettre s'affiche, se colore et se prononce ; la récitation lit tout", () => {
  const a = makeApp("alphabet").load();
  a.click("l_b");
  assert.equal(a.text("l_grande"), "B b"); assert.match(a.text("l_legende"), /bé/);
  assert.equal(a.colors["l_grande:color"], "#1d4ed8");
  assert.deepEqual(a.spoken, ["bé"]);
  a.click("l_a"); assert.equal(a.colors["l_grande:color"], "#b91c1c");
  a.click("l_w"); assert.equal(a.spoken.at(-1), "double vé");
  a.click("l_reciter"); assert.match(a.spoken.at(-1)!, /^a, bé, cé.*i grec, zède$/);
  assert.equal(a.sounds.find(([act]) => act === "speak")![1][1], "fr-FR");
  assert.deepEqual(a.errors, []);
});

test("syllabes : la consonne choisie remplit les cinq lignes, la syllabe s'affiche en deux couleurs et se lit", () => {
  const a = makeApp("syllabes").load();
  assert.deepEqual([1, 2, 3, 4, 5].map((i) => a.text(`s_l${i}`)), ["ba", "bé", "bi", "bo", "bu"]);
  a.click("t_m");
  assert.deepEqual([1, 2, 3, 4, 5].map((i) => a.text(`s_l${i}`)), ["ma", "mé", "mi", "mo", "mu"]);
  assert.equal(a.colors["t_m:background"], "#fbbf24"); assert.equal(a.colors["t_b:background"], "#dbeafe");
  a.click("s_l2");
  assert.equal(a.text("s_gc"), "m"); assert.equal(a.text("s_gv"), "é"); assert.equal(a.spoken.at(-1), "mé");
  a.click("t_ch"); assert.equal(a.text("s_l1"), "cha"); a.click("s_l5"); assert.equal(a.spoken.at(-1), "chu");
  a.click("s_ligne"); assert.equal(a.spoken.at(-1), "cha, ché, chi, cho, chu");
  for (let i = 0; i < 30; i++) { a.click("s_hasard"); assert.ok(["a", "é", "i", "o", "u"].includes(a.text("s_gv"))); assert.equal(a.text("s_gc"), "ch"); }
  assert.deepEqual(a.errors, []);
});

test("mots : navigation circulaire, découpage en syllabes, deux ou trois syllabes", () => {
  const a = makeApp("mots").load();
  assert.equal(a.text("m_mot"), "papa"); assert.equal(a.text("m_y1"), "pa"); assert.equal(a.text("m_y2"), "pa");
  assert.equal(a.visible("m_y3"), false); assert.equal(a.text("m_compteur"), "Mot 1 sur 18");
  for (let i = 0; i < 14; i++) a.click("m_suiv");
  assert.equal(a.text("m_mot"), "vidéo"); assert.deepEqual([1, 2, 3].map((i) => a.text(`m_y${i}`)), ["vi", "dé", "o"]);
  assert.equal(a.visible("m_y3"), true); assert.equal(a.state.get("m_y1").x, 180);
  for (let i = 0; i < 3; i++) a.click("m_suiv");
  assert.equal(a.text("m_mot"), "karaté"); a.click("m_suiv"); assert.equal(a.text("m_mot"), "papa");
  a.click("m_prec"); assert.equal(a.text("m_mot"), "karaté"); assert.equal(a.text("m_compteur"), "Mot 18 sur 18");
  a.click("m_y2"); assert.equal(a.spoken.at(-1), "ra");
  a.spoken.length = 0; a.click("m_pas"); assert.deepEqual(a.spoken, ["ka", "ra", "té", "karaté"]);
  const stops = a.sounds.filter(([act]) => act === "speak.stop").length; assert.ok(stops >= 1);
  assert.deepEqual(a.errors, []);
});

test("écrire : les 35 modèles défilent en boucle et se lisent", () => {
  const a = makeApp("ecrire").load();
  assert.equal(a.text("e_modele"), "a"); a.click("e_suiv"); assert.equal(a.text("e_modele"), "e");
  a.click("e_prec"); a.click("e_prec"); assert.equal(a.text("e_modele"), "lama"); assert.equal(a.text("e_compteur"), "Modèle 35 sur 35");
  a.click("e_ok"); assert.equal(a.text("e_modele"), "a");
  a.click("e_ecouter"); assert.equal(a.spoken.at(-1), "a");
  assert.deepEqual(a.errors, []);
});

test("dictée : une bonne réponse (même en majuscules) donne une étoile mémorisée, une mauvaise non", async () => {
  const memory = new Map<string, string>();
  const a = makeApp("dictee", memory).load();
  const attendu = a.vars.get("$attendu")!;
  assert.ok(attendu.length > 0); assert.equal(a.spoken.at(-1), attendu);
  a.state.get("d_reponse").text = "zzz"; a.click("d_verifier");
  assert.match(a.text("d_retour"), /Essaie encore/); assert.equal(memory.get("etoiles"), undefined);
  a.click("d_voir"); assert.equal(a.text("d_retour"), attendu);
  a.state.get("d_reponse").text = `  ${attendu.toUpperCase()} `; a.click("d_verifier");
  assert.equal(a.text("d_retour"), "✅ Bravo !"); assert.equal(memory.get("etoiles"), "1"); assert.equal(a.text("d_etoiles"), "⭐ 1");
  await wait(1400); assert.equal(a.text("d_retour"), ""); assert.ok(a.vars.get("$attendu")!.length > 0);
  assert.deepEqual(a.errors, []);
});

test("jeu « quelle syllabe » : trois choix distincts dont la bonne ; niveau difficile = même consonne ; série et étoiles", async () => {
  const memory = new Map<string, string>([["etoiles", "4"]]);
  const a = makeApp("jeu_syllabe", memory).load();
  assert.equal(a.text("j_etoiles"), "⭐ 4");
  for (let i = 0; i < 60; i++) {
    a.call("nouvelle");
    const o = ["j_c1", "j_c2", "j_c3"].map((id) => a.text(id));
    assert.equal(new Set(o).size, 3, o.join()); assert.ok(o.includes(a.vars.get("$cible")!));
  }
  a.click("j_niveau"); assert.equal(a.text("j_niveau"), "🎯 Niveau : difficile");
  for (let i = 0; i < 60; i++) { a.call("nouvelle"); const o = ["j_c1", "j_c2", "j_c3"].map((id) => a.text(id)); assert.equal(new Set(o.map((s) => s.slice(0, -1))).size, 1, o.join()); assert.equal(new Set(o).size, 3); }
  const cible = a.vars.get("$cible")!;
  const faux = ["j_c1", "j_c2", "j_c3"].find((id) => a.text(id) !== cible)!;
  a.click(faux); assert.equal(a.text("j_serie"), "Série : 0"); assert.match(a.text("j_retour"), /Écoute encore/); assert.equal(memory.get("etoiles"), "4");
  const bon = ["j_c1", "j_c2", "j_c3"].find((id) => a.text(id) === a.vars.get("$cible"))!;
  a.click(bon); assert.equal(a.text("j_retour"), "✅ Bravo !"); assert.equal(a.text("j_serie"), "Série : 1"); assert.equal(memory.get("etoiles"), "5");
  await wait(1400); assert.equal(a.text("j_retour"), "");
  assert.deepEqual(a.errors, []);
});

test("jeu « dans l'ordre » : le bon ordre gagne, un mauvais ordre recommence, étoile mémorisée", async () => {
  for (let essai = 0; essai < 12; essai++) {
    const memory = new Map<string, string>();
    const a = makeApp("jeu_ordre", memory).load();
    const mot = a.vars.get("$mot")!;
    const syl = (project.interfaces.find((i: any) => i.id === "jeu_ordre").script.source as string).match(/\$decoupe = "([^"]+)"/)![1].split(",")[
      (project.interfaces.find((i: any) => i.id === "jeu_ordre").script.source as string).match(/\$mots = "([^"]+)"/)![1].split(",").indexOf(mot)].split("-");
    const tiles = ["o_t1", "o_t2", "o_t3"].filter((id) => a.visible(id));
    assert.equal(tiles.length, syl.length, mot);
    assert.deepEqual(tiles.map((id) => a.text(id)).sort(), [...syl].sort());
    const used = new Set<string>(); const tap = (order: string[]) => order.forEach((s) => { const id = tiles.find((t) => !used.has(t) && a.text(t) === s)!; used.add(id); a.click(id); });
    if (essai % 2 === 0) { tap(syl); assert.equal(a.text("o_retour"), "✅ Bravo !", mot); assert.equal(memory.get("etoiles"), "1"); assert.equal(a.text("o_serie"), "Série : 1"); }
    else {
      const reversed = [...syl].reverse(); tap(reversed);
      if (reversed.join("") === mot) assert.equal(a.text("o_retour"), "✅ Bravo !");
      else { assert.match(a.text("o_retour"), /Presque/); assert.equal(memory.get("etoiles"), undefined); await wait(1000); assert.equal(a.text("o_construction"), ""); assert.equal(tiles.every((id) => a.visible(id)), true); }
    }
    await wait(0);
    assert.deepEqual(a.errors, [], mot);
  }
});

test("accueil : les étoiles mémorisées s'affichent et la remise à zéro les oublie", async () => {
  const memory = new Map<string, string>([["etoiles", "7"]]);
  const a = makeApp("accueil", memory).load();
  assert.equal(a.text("a_etoiles"), "⭐ 7");
  a.click("a_alphabet"); assert.deepEqual(a.gotos, ["alphabet"]);
  a.click("a_raz"); await wait(10);
  assert.equal(memory.has("etoiles"), false); assert.equal(a.text("a_etoiles"), "⭐ 0");
  assert.deepEqual(a.errors, []);
});
