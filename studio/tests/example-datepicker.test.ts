// Exemple examples/berkios-code/1.3/dates/reservations-datepicker.berkios.json : projet valide, scripts sans diagnostic, 5 sélecteurs vivants pilotés par le code.
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProject } from "../src/model/project.ts";
import { parseComponentScript, runComponentScriptSource, runInterfaceScript, type ScriptHost } from "../src/model/component-script.ts";
import { DatePicker, DatePickerError, datePickerFromProps, renderDatePicker, runDatePickerOp } from "../src/model/datepicker.ts";

const raw = readFileSync(new URL("../../examples/berkios-code/1.3/dates/reservations-datepicker.berkios.json", import.meta.url), "utf8");
const parsed: any = parseProject(JSON.parse(raw));
const project = parsed.project;
const iface = project.interfaces[0];
const code: string = iface.script.source;
const widgetById = (id: string) => iface.widgets.find((w: any) => w.id === id);
const TODAY = "2026-11-18"; // mercredi : l'horloge est figée pour des résultats reproductibles (la commande aujourdhui lit Date)
test.beforeEach(() => { mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 18, 10, 0, 0) }); });
test.afterEach(() => { mock.timers.reset(); });

function makeApp() {
  const state = new Map<string, any>(iface.widgets.map((w: any) => [w.id, { text: w.text ?? "", visible: w.visible !== false }]));
  state.get("chambre").text = "Standard";
  const vars = new Map<string, string>(); const errors: string[] = []; const messages: string[] = [];
  const pickers = new Map<string, DatePicker>();
  for (const w of iface.widgets) if (w.type === "datepicker") pickers.set(w.id, datePickerFromProps(w, () => TODAY));
  const need = (r: string) => { const s = state.get(r); if (!s) throw new Error(`Composant introuvable : « ${r} »`); return s; };
  const host = {
    has: (r: string) => r.startsWith("$") || state.has(r),
    get: (r: string) => (r.startsWith("$") ? vars.get(r) ?? "" : pickers.has(r) ? pickers.get(r)!.valueText() : String(need(r).text)),
    set: (r: string, v: string) => { if (r.startsWith("$")) vars.set(r, v); else need(r).text = v; },
    visibility: () => {}, open: () => {}, beep: () => {}, style: () => {},
    notify: (m: string, k?: string) => { if (k === "error") errors.push(m); else messages.push(m); },
    datepicker: (t: string, op: string, args: string[]) => { const p = pickers.get(t); if (!p) throw new DatePickerError(`« ${t} » n'est pas un sélecteur de date.`); return runDatePickerOp(p, op, args); },
  } as unknown as ScriptHost;
  const run = (src: string, ev: "click" | "load" | "change" = "click") => { const r = runComponentScriptSource(src, ev, host, code); if (!r.ok) errors.push(r.error ?? "erreur"); return r; };
  const clickButton = (id: string) => run(widgetById(id).script.source);
  /** L'utilisateur choisit un jour dans le composant (même chemin que l'interface), puis l'événement « changement » est déclenché si la sélection est complète. */
  const pick = (id: string, iso: string) => { const r = pickers.get(id)!.act("day", iso); if (r.changed) run(widgetById(id).script.source, "change"); return r; };
  const init = () => { const r = runInterfaceScript(code, host); assert.ok(r.ok, r.error); run(widgetById("sejour").script.source, "load"); };
  return { state, vars, errors, messages, pickers, host, run, clickButton, pick, init };
}
const text = (app: ReturnType<typeof makeApp>, id: string) => String(app.state.get(id).text);

test("le projet est valide : 5 sélecteurs, un par style, avec leurs réglages", () => {
  assert.ok(project, JSON.stringify(parsed.errors));
  const dps = iface.widgets.filter((w: any) => w.type === "datepicker");
  assert.deepEqual(dps.map((w: any) => [w.id, w.dpStyle]), [["sejour", "inline"], ["commande", "popup"], ["livraison", "popup"], ["rdv", "strip"], ["naissance", "fields"], ["demo", "wheel"]]);
  assert.equal(widgetById("sejour").dpMode, "range"); assert.equal(widgetById("rdv").dpDisabledDays, "weekend"); assert.equal(widgetById("rdv").dpStripDays, 5);
  assert.equal(new Set(dps.map((w: any) => w.dpStyle)).size, 5);
});

test("tous les scripts (composants et code de l'interface) s'analysent sans diagnostic", () => {
  assert.deepEqual(parseComponentScript(code, { scope: "interface" }).diagnostics, []);
  for (const w of iface.widgets) if (w.script?.source) assert.deepEqual(parseComponentScript(w.script.source, { interfaceSource: code }).diagnostics, [], w.id);
});

test("démarrage : jours complets repérés et désactivés par le code, textes d'attente", () => {
  const app = makeApp(); app.init();
  assert.deepEqual(app.errors, []);
  const rdv = app.pickers.get("rdv")!;
  assert.equal(rdv.marks.size, 2); assert.deepEqual([...rdv.marks.keys()].sort(), ["2026-11-20", "2026-11-22"]); // aujourd'hui + 2 et + 4 jours
  assert.equal(rdv.disabledDates.size, 2);
  assert.equal(text(app, "r_periode"), "Choisissez vos dates d'arrivée et de départ."); assert.equal(text(app, "r_total"), "—");
  assert.match(text(app, "l_info"), /Livraison possible dès le 21\/11\/2026/);
  assert.equal(text(app, "age_info"), "Choisissez le jour, le mois et l'année."); assert.equal(text(app, "demo_valeur"), "Aucune date choisie.");
  assert.equal(app.pickers.get("commande")!.valueText(), TODAY);
});

test("séjour : arrivée puis départ, nuits, tarif selon la chambre, total en euros", () => {
  const app = makeApp(); app.init();
  app.pick("sejour", "2026-11-24");
  assert.equal(app.pickers.get("sejour")!.state(), "debut");
  assert.equal(text(app, "r_periode"), "Arrivée le mardi 24 novembre : choisissez maintenant le départ.");
  app.pick("sejour", "2026-11-27");
  assert.deepEqual(app.errors, []);
  assert.equal(text(app, "r_periode"), "Du mar. 24 nov. au ven. 27 nov. 2026"); assert.equal(text(app, "r_nuits"), "3 nuit(s) × 85 €"); assert.match(text(app, "r_total"), /^255,00\s€$/);
  app.state.get("chambre").text = "Suite"; app.run(widgetById("chambre").script.source, "change");
  assert.equal(text(app, "r_nuits"), "3 nuit(s) × 140 €"); assert.match(text(app, "r_total"), /^420,00\s€$/);
});

test("séjour : même jour deux fois, jour fermé, départ avant l'arrivée, réservation et remise à zéro", () => {
  const app = makeApp(); app.init();
  app.pick("sejour", "2026-11-30"); app.pick("sejour", "2026-11-30");
  assert.equal(text(app, "r_periode"), "Choisissez deux jours différents : une nuit minimum."); assert.equal(text(app, "r_total"), "—");
  app.clickButton("b_reserver"); assert.match(app.errors.join(" "), /au moins une nuit/); app.errors.length = 0;
  // 25 décembre : fermé (désactivé), la sélection ne change pas
  const sejour = app.pickers.get("sejour")!; const before = sejour.valueText();
  assert.equal(app.pick("sejour", "2026-12-25").changed, false); assert.equal(sejour.valueText(), before); assert.match(sejour.notice, /non disponible/);
  // un départ avant l'arrivée relance la sélection depuis ce jour
  app.pick("sejour", "2026-12-02"); app.pick("sejour", "2026-11-28");
  assert.equal(sejour.state(), "debut"); assert.equal(sejour.start, "2026-11-28");
  app.pick("sejour", "2026-12-01");
  app.clickButton("b_reserver");
  assert.deepEqual(app.errors, []);
  assert.match(app.messages.at(-1) ?? "", /^Séjour réservé : 28 novembre 2026 \/ 1 décembre 2026 \(3 nuits\)\.$/);
  assert.equal(sejour.state(), "vide"); assert.equal(text(app, "r_periode"), "Choisissez vos dates d'arrivée et de départ.");
});

test("séjour : réserver sans plage est refusé ; « 3 nuits dès demain » règle la plage par le code", () => {
  const app = makeApp(); app.init();
  app.clickButton("b_reserver"); assert.match(app.errors.join(" "), /Choisissez d'abord vos dates/); app.errors.length = 0;
  app.clickButton("b_3nuits");
  assert.deepEqual(app.errors, []); assert.equal(app.pickers.get("sejour")!.valueText(), "2026-11-19 / 2026-11-22"); assert.equal(text(app, "r_nuits"), "3 nuit(s) × 85 €");
});

test("livraison : la date de livraison ne peut pas précéder commande + 3 jours, ni tomber un dimanche", () => {
  const app = makeApp(); app.init();
  const liv = app.pickers.get("livraison")!;
  assert.equal(liv.options.min, "2026-11-21"); // commande aujourd'hui (18) + 3
  assert.equal(app.pick("livraison", "2026-11-20").changed, false); // trop tôt
  assert.equal(app.pick("livraison", "2026-11-22").changed, false); // dimanche
  assert.equal(app.pick("livraison", "2026-11-24").changed, true);
  assert.equal(text(app, "l_info"), "Livraison prévue : mardi 24 novembre 2026");
  // changer la commande déplace la limite et efface une livraison devenue impossible
  app.pick("commande", "2026-11-28");
  assert.equal(liv.options.min, "2026-12-01"); assert.equal(liv.valueText(), ""); assert.match(text(app, "l_info"), /dès le 01\/12\/2026/);
});

test("rendez-vous : bande de semaine, week-ends et jours complets refusés, boutons Demain / +1 semaine / Effacer", () => {
  const app = makeApp(); app.init();
  assert.equal(text(app, "rdv_info"), "Choisissez un jour ouvré (les jours oranges sont complets).");
  assert.equal(app.pick("rdv", "2026-11-21").changed, false); // samedi
  assert.equal(app.pick("rdv", "2026-11-20").changed, false); // complet (aujourd'hui + 2)
  assert.equal(app.pick("rdv", "2026-11-19").changed, true); assert.equal(text(app, "rdv_info"), "Rendez-vous : jeudi 19 novembre 2026");
  app.clickButton("b_rdv2"); assert.equal(app.pickers.get("rdv")!.valueText(), "2026-11-25"); assert.equal(text(app, "rdv_info"), "Rendez-vous : mercredi 25 novembre 2026");
  app.clickButton("b_rdv3"); assert.equal(app.pickers.get("rdv")!.valueText(), ""); assert.match(text(app, "rdv_info"), /Choisissez un jour ouvré/);
  app.clickButton("b_rdv1"); assert.equal(app.pickers.get("rdv")!.valueText(), "2026-11-19");
  assert.deepEqual(app.errors, []);
});

test("naissance : l'événement n'a lieu qu'avec les trois listes remplies ; âge et message pour un mineur", () => {
  const app = makeApp(); app.init();
  const nai = app.pickers.get("naissance")!;
  const part = (k: "day" | "month" | "year", n: number) => { const r = nai.act("part", `${k}:${n}`); if (r.changed) app.run(widgetById("naissance").script.source, "change"); return r; };
  assert.equal(part("year", 2000).changed, false); assert.equal(part("month", 5).changed, false);
  assert.equal(part("day", 10).changed, true);
  assert.equal(nai.valueText(), "2000-05-10"); assert.equal(text(app, "age_info"), "Vous avez 26 ans.");
  part("year", 2015); assert.match(text(app, "age_info"), /^Mineur : 11 ans/);
  assert.ok(!renderDatePicker(nai, { id: "naissance" }).includes('<option value="2027"'), "les années futures sont exclues (dpMax = aujourd'hui)");
  assert.deepEqual(app.errors, []);
});

test("boîte à outils : le même composant change de style, de jours désactivés, de langue, de mode et d'accent par le code", () => {
  const app = makeApp(); app.init();
  const demo = app.pickers.get("demo")!;
  assert.equal(demo.options.style, "wheel");
  app.clickButton("s_inline"); assert.equal(demo.options.style, "inline"); assert.equal(text(app, "demo_style"), "Style : Calendrier intégré");
  app.clickButton("o_range"); assert.equal(demo.isRange, true); app.clickButton("o_single"); assert.equal(demo.isRange, false);
  app.clickButton("o_we"); assert.deepEqual(demo.options.disabledWeekdays, [0, 6]); app.clickButton("o_all"); assert.deepEqual(demo.options.disabledWeekdays, []);
  app.clickButton("o_sem"); assert.equal(demo.options.weekNumbers, true); app.clickButton("o_nosem"); assert.equal(demo.options.weekNumbers, false);
  app.clickButton("o_en"); assert.equal(demo.options.locale, "en-US"); assert.match(renderDatePicker(demo, { id: "demo" }), />Su<\/span>/); app.clickButton("o_fr"); assert.equal(demo.options.locale, "fr-FR");
  app.clickButton("a_violet"); assert.equal(demo.options.accent, "#7c3aed");
  app.clickButton("s_strip"); app.clickButton("s_wheel"); app.clickButton("s_fields"); app.clickButton("s_popup"); assert.equal(demo.options.style, "popup");
  assert.deepEqual(app.errors, []);
  // Les modes plage n'existent pas pour les molettes : message d'erreur clair, rien ne casse
  app.clickButton("s_wheel"); app.clickButton("o_range");
  assert.match(app.errors.join(" "), /mode plage n'existe pas pour les styles molette et listes/); assert.equal(demo.options.mode, "single");
  // choisir une date met à jour l'affichage de la valeur
  app.errors.length = 0; app.clickButton("s_inline"); app.pick("demo", "2026-12-09");
  assert.equal(text(app, "demo_valeur"), "mercredi 9 décembre 2026");
});

test("les 6 composants se dessinent sans message d'erreur (état initial du projet)", () => {
  const app = makeApp(); app.init();
  for (const [id, p] of app.pickers) { const html = renderDatePicker(p, { id, title: String(widgetById(id).text ?? "") }); assert.match(html, /^<div class="dp2 dp2--/, id); assert.doesNotMatch(html, /dp2-notice/, `${id} : ${p.notice}`); }
});
