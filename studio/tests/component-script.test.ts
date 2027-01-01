import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { componentScriptTokens, evaluateExpression, formatNumber, getScriptKeys, normalizeScriptKey, parseComponentScript, runComponentScriptKey, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";

/** Hôte factice : un « Studio » minimal en mémoire pour exécuter les scripts sans navigateur. */
function makeHost(widgets: any[]) {
  const values = new Map<string, string>();
  const messages: { message: string; kind?: string }[] = [];
  const find = (ref: string) => widgets.find((w) => w.id === ref || w.name === ref || (w.text || "").toLowerCase() === ref.toLowerCase());
  let sidebarToggles = 0;
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || Boolean(find(ref)),
    get: (ref) => ref.startsWith("$") ? (values.get(ref) ?? "") : (values.get(find(ref).id) ?? ""),
    set: (ref, v) => { values.set(ref.startsWith("$") ? ref : find(ref).id, v); },
    visibility: (ref, how) => { const w = find(ref); w.visible = how === "show" ? true : how === "hide" ? false : !w.visible; },
    notify: (message, kind) => { messages.push({ message, kind }); },
    open: () => {},
    toggleSidebar: () => { sidebarToggles++; },
  };
  return { host, values, messages, get sidebarToggles() { return sidebarToggles; } };
}

test("l'évaluateur gère priorités, fonctions en degrés, parenthèses auto-fermées et erreurs", () => {
  assert.equal(evaluateExpression("2+3×4"), 14);
  assert.equal(evaluateExpression("(2+3)×4"), 20);
  assert.equal(evaluateExpression("2^3^2"), 512);
  assert.equal(evaluateExpression("sin(30)"), 0.5);
  assert.equal(evaluateExpression("sqrt(16)+log(100)+ln(e)"), 7);
  assert.equal(evaluateExpression("sin(30"), 0.5);
  assert.equal(evaluateExpression("π"), 3.14159265359); // arrondi à 12 chiffres significatifs
  assert.equal(evaluateExpression("-2^2"), -4);
  assert.throws(() => evaluateExpression("1÷0"), /Division par zéro/);
  assert.throws(() => evaluateExpression("5+"), /incomplète/);
  assert.throws(() => evaluateExpression("process.exit()"), /inconnue|Parenthèse|reconnu/);
  assert.equal(formatNumber(0.1 + 0.2), "0.3");
});

test("le parseur reconnaît les en-têtes d'événements, les alias FR/EN et signale les erreurs", () => {
  const ok = parseComponentScript('# c\nquand clic\n  ajouter "A" "1"\non change\n  clear "A"\n');
  assert.equal(ok.diagnostics.length, 0);
  assert.equal(ok.handlers.click?.[0].command, "append");
  assert.equal(ok.handlers.change?.[0].command, "clear");
  assert.match(parseComponentScript('quand clic\n  detruire "A"').diagnostics[0].message, /Commande inconnue/);
  assert.match(parseComponentScript("quand survol\n").diagnostics[0].message, /Événement inconnu/);
  assert.equal(parseComponentScript("# rien").diagnostics[0].message, "Ajoutez au moins une commande.");
});

test("les commandes historiques (set, increment, calculate, show/hide) s'exécutent", () => {
  const widgets = [{ id: "a", name: "a", text: "Prix", visible: true }, { id: "b", name: "b", text: "Qté", visible: true }, { id: "t", name: "t", text: "Total", visible: true }];
  const { host, values, messages } = makeHost(widgets);
  const r = runComponentScriptSource('quand clic\n  set "Prix" "12,5"\n  set "Qté" "4"\n  increment "Qté" 2\n  calculate "Total" "Prix" * "Qté"\n  hide "Total"\n  message "ok"', "click", host);
  assert.equal(r.ok, true);
  assert.equal(values.get("t"), "75");
  assert.equal(widgets[2].visible, false);
  assert.equal(messages.at(-1)?.message, "ok");
});

test("les boucles pendant-que et pour-chaque s'exécutent dans le code d'un composant", () => {
  const { host, values, messages } = makeHost([]);
  const source = `quand clic
  set "$compteur" "0"
  pendant-que "$compteur" < 4 alors incrementer "$compteur" 1
  pour-chaque "$fruit" dans "pomme,poire,kiwi" alors message "Fruit : {$fruit}"`;
  const parsed = parseComponentScript(source);
  assert.deepEqual(parsed.diagnostics, []);
  const result = runComponentScriptSource(source, "click", host);
  assert.equal(result.ok, true, result.error);
  assert.equal(values.get("$compteur"), "4");
  assert.equal(values.get("$fruit"), "kiwi");
  assert.equal(messages.at(-1)?.message, "Fruit : kiwi");
});

test("une erreur de script est notifiée avec sa ligne et interrompt l'exécution", () => {
  const { host, messages, values } = makeHost([{ id: "a", name: "a", text: "A" }]);
  const r = runComponentScriptSource('quand clic\n  set "A" "1"\n  set "Inconnu" "2"\n  set "A" "3"', "click", host);
  assert.equal(r.ok, false);
  assert.match(messages[0].message, /ligne 3.*Composant introuvable/);
  assert.equal(values.get("a"), "1");
});

test("calculatrice : un seul label « ecran » reçoit la saisie et affiche le résultat après =", () => {
  const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/calculatrice-scientifique.berkios.json", import.meta.url), "utf8"));
  const widgets = project.interfaces[0].widgets;
  assert.deepEqual(widgets.filter((w: any) => w.type === "label" && w.id !== "title" && w.id !== "hint").map((w: any) => w.id), ["ecran"]);
  assert.equal(widgets.filter((w: any) => w.type === "input").length, 0);
  const { host, values, messages } = makeHost(widgets);
  const press = (...keys: string[]) => { for (const key of keys) {
    const button = widgets.find((w: any) => w.type === "button" && w.text === key);
    assert.ok(button, `touche ${key} introuvable`);
    const r = runComponentScriptSource(button.script.source, "click", host);
    assert.equal(r.ok, true, `touche ${key} : ${r.error}`);
  } };
  const screen = () => values.get("ecran");
  press("1", "2", "+", "3", "×", "4");
  assert.equal(screen(), "12+3×4");            // pas de calcul avant « = »
  press("=");
  assert.equal(screen(), "24");
  press("AC"); assert.equal(screen(), "");
  press("sin", "3", "0", ")", "=");  assert.equal(screen(), "0.5");
  press("AC", "√", "8", "1", ")", "+", "π", "−", "π", "="); assert.equal(screen(), "9");
  press("AC", "2", "xʸ", "1", "0", "⌫", "0", "="); assert.equal(screen(), "1024");
  press("AC", "5", "÷", "0");
  runComponentScriptSource(widgets.find((w: any) => w.text === "=").script.source, "click", host);
  assert.match(messages.at(-1)!.message, /Division par zéro/);
  assert.equal(screen(), "5÷0");               // la saisie est conservée en cas d'erreur
});

test("chaque touche de l'exemple compile sans diagnostic", () => {
  const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/calculatrice-scientifique.berkios.json", import.meta.url), "utf8"));
  for (const w of project.interfaces[0].widgets.filter((x: any) => x.type === "button")) {
    assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], `touche ${w.text}`);
  }
});

import { getScriptTimers, runInterfaceScript, runScriptStatements } from "../src/model/component-script.ts";
import { parseProject } from "../src/model/project.ts";

test("minuteries, condition « si … alors … » et texte en circulation", () => {
  const src = 'quand chargement\n  set "barre" "0"\ntoutes les 100 ms\n  increment "barre" 40\n  si "barre" >= 100 alors ouvrir "Bienvenue"\n  si "barre" >= 100 alors arreter\nchaque 2 s\n  circuler "msg"';
  assert.deepEqual(parseComponentScript(src).diagnostics, []);
  const timers = getScriptTimers(src);
  assert.deepEqual(timers.map((t) => t.ms), [100, 2000]);
  const widgets = [{ id: "b", name: "barre", text: "" }, { id: "m", name: "msg", text: "" }];
  const { host, values } = makeHost(widgets);
  const opened: string[] = []; let stopped = 0;
  host.open = (t) => { opened.push(t); }; host.stop = () => { stopped++; };
  values.set("b", "0"); values.set("m", "abc ");
  for (let i = 0; i < 2; i++) runScriptStatements(timers[0].statements, host);
  assert.equal(opened.length, 0);                       // 80 % : pas encore
  runScriptStatements(timers[0].statements, host);      // 120 % ≥ 100
  assert.deepEqual(opened, ["Bienvenue"]); assert.equal(stopped, 1);
  runScriptStatements(timers[1].statements, host);
  assert.equal(values.get("m"), "bc a");
  assert.match(parseComponentScript('quand clic\n  si "a" ~ 3 alors message "x"').diagnostics[0].message, /Syntaxe|Comparateur/);
  assert.match(parseComponentScript("toutes les 5 ms\n  message x").diagnostics[0].message, /période/);
});

test("exemple « chargement-bienvenue » : deux interfaces, barre → interface 2, message en circulation", () => {
  const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/chargement-bienvenue.berkios.json", import.meta.url), "utf8"));
  assert.equal(parseProject(project).ok, true);
  const [first, second] = project.interfaces;
  assert.equal(first.name, "Chargement"); assert.equal(second.name, "Bienvenue");
  const bar = first.widgets.find((w: any) => w.name === "barre");
  assert.equal(bar.componentId, "layout.linearprogress");
  assert.deepEqual(parseComponentScript(bar.script.source).diagnostics, []);
  const [tick] = getScriptTimers(bar.script.source);
  const { host, values } = makeHost(first.widgets);
  const opened: string[] = []; host.open = (t) => { opened.push(t); };
  values.set("barre", "0");
  host.get = (r) => values.get(r === "barre" ? "barre" : r) ?? "";   // ids = noms dans cet exemple
  let ticks = 0;
  while (!opened.length && ticks < 100) { runScriptStatements(tick.statements, host); ticks++; }
  assert.deepEqual(opened, ["Bienvenue"]); assert.equal(ticks, 50);   // 50 × 2 % = 100 %
  const msg = second.widgets.find((w: any) => w.name === "message");
  assert.equal(getScriptTimers(msg.script.source)[0].ms, 120);
  assert.equal(second.widgets.find((w: any) => w.type === "button").buttonAction.type, "close-interface");
});

test("les échappements de texte \\n, \\r et \\t sont décodés sans casser les guillemets", () => {
  assert.deepEqual(componentScriptTokens('message "ligne 1\\nligne 2\\tfin\\r"'), ["message", "ligne 1\nligne 2\tfin\r"]);
});

test("déplacements et touches du clavier : « quand touche espace » + avancer/reculer/monter/descendre/placer", () => {
  assert.equal(normalizeScriptKey("espace"), " ");
  assert.equal(normalizeScriptKey("Space"), " ");
  assert.equal(normalizeScriptKey("droite"), "arrowright");
  assert.equal(normalizeScriptKey("ArrowLeft"), "arrowleft");
  assert.equal(normalizeScriptKey("A"), "a");
  const parsed = parseComponentScript('quand touche espace\n  avancer "b" 40\nquand clic\n  reculer "b"\nquand touche "droite"\n  deplacer "b" 5 -5');
  assert.equal(parsed.diagnostics.length, 0);
  assert.deepEqual(Object.keys(parsed.keys).sort(), [" ", "arrowright"]);
  assert.equal(parsed.handlers.click?.[0].command, "retreat");
  assert.deepEqual(getScriptKeys('quand touche espace\n  avancer "b"'), [" "]);
  assert.ok(parseComponentScript("quand touche\n  avancer").diagnostics.length > 0);

  const pos = { x: 40, y: 220 };
  const brick = { id: "b", name: "b", text: "" };
  const host: ScriptHost = {
    has: (r) => r === "b" || r === "b.x", get: (r) => (r === "b.x" ? String(pos.x) : ""), set: () => {},
    visibility: () => {}, notify: () => {}, open: () => {},
    move: (_t, dx, dy) => { pos.x += dx; pos.y += dy; }, place: (_t, x, y) => { pos.x = x; pos.y = y; },
  };
  void brick;
  const src = 'quand touche espace\n  avancer "b" 40\nquand touche haut\n  monter "b" 10\nquand touche bas\n  descendre "b"\nquand touche gauche\n  reculer "b" 15\nquand touche r\n  placer "b" 40 220';
  assert.equal(runComponentScriptKey(src, " ", host).handled, true);
  assert.equal(pos.x, 80);
  runComponentScriptKey(src, "ArrowUp", host); assert.equal(pos.y, 210);
  runComponentScriptKey(src, "ArrowDown", host); assert.equal(pos.y, 220); // pas par défaut : 10 px
  runComponentScriptKey(src, "ArrowLeft", host); assert.equal(pos.x, 65);
  assert.equal(runComponentScriptKey(src, "z", host).handled, false);
  runComponentScriptKey(src, "r", host); assert.deepEqual(pos, { x: 40, y: 220 });
  assert.equal(runComponentScriptKey('quand touche espace\n  avancer "inconnu"', " ", host).ok, false);
});

test("exemple « brique-qui-avance » : bouton Avancer, barre d'espace et arrivée", () => {
  const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/brique-qui-avance.berkios.json", import.meta.url), "utf8"));
  const widgets: any[] = project.widgets;
  const byName = (n: string) => widgets.find((w) => w.name === n);
  const brick = byName("brique");
  const texts = new Map<string, string>();
  const ref = (r: string) => { const [n, prop] = r.split("."); return { w: byName(n), prop }; };
  const host: ScriptHost = {
    has: (r) => Boolean(ref(r).w), get: (r) => { const { w, prop } = ref(r); return prop ? String(w[prop]) : (texts.get(w.name) ?? w.text); },
    set: (r, v) => { const { w, prop } = ref(r); if (prop) w[prop] = Number(v); else texts.set(w.name, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
    move: (r, dx, dy) => { const { w } = ref(r); w.x += dx; w.y += dy; }, place: (r, x, y) => { const { w } = ref(r); w.x = x; w.y = y; },
  };
  const start = brick.x;
  assert.equal(runComponentScriptSource(byName("btn_avancer").script.source, "click", host).ok, true);
  assert.equal(brick.x, start + 40);
  assert.equal(texts.get("position"), String(start + 40));
  assert.equal(runComponentScriptKey(byName("btn_avancer").script.source, " ", host).handled, true);
  assert.equal(brick.x, start + 80);
  assert.equal(texts.get("etat"), "En route…");
  for (let i = 0; i < 20; i++) runComponentScriptKey(byName("btn_avancer").script.source, " ", host);
  assert.match(texts.get("etat") || "", /Arrivée/);
  runComponentScriptSource(byName("btn_recommencer").script.source, "click", host);
  assert.equal(brick.x, 40);
  runComponentScriptKey(brick.script.source, "ArrowRight", host);
  assert.equal(brick.x, 80);
  for (const w of widgets) assert.deepEqual(w.events, []);
});

test("compte : stocker / lire, variables $x, {composant}, quitter et comparaison texte", () => {
  const vals = new Map<string, string>([["nom", "alice"], ["mdp", "01234"], ["saisie", "1234"]]);
  const mem = new Map<string, string>();
  const gone: string[] = []; const msgs: string[] = [];
  const isVar = (r: string) => r.startsWith("$");
  const host: ScriptHost = {
    has: (r) => isVar(r) || vals.has(r), get: (r) => vals.get(r) ?? "", set: (r, v) => { vals.set(r, v); },
    visibility: () => {}, notify: (m) => { msgs.push(m); }, open: () => {},
    goto: (t) => { gone.push(t); }, store: (k, v) => { mem.set(k, v); }, recall: (k) => mem.get(k) ?? null,
  };
  const create = 'quand clic\n  lire "compte:{nom}" "$e"\n  si "$e" != "" alors quitter\n  stocker "compte:{nom}" "mdp"\n  message "Compte {nom} créé"\n  aller "Connexion"';
  assert.equal(runComponentScriptSource(create, "click", host).ok, true);
  assert.equal(mem.get("compte:alice"), "01234");
  assert.deepEqual(gone, ["Connexion"]);
  assert.equal(msgs.at(-1), "Compte alice créé");
  runComponentScriptSource(create, "click", host); // doublon : « quitter » arrête avant stocker / aller
  assert.equal(gone.length, 1);
  const login = 'quand clic\n  lire "compte:{nom}" "$m"\n  si "saisie" != $m alors quitter\n  aller "Accueil"';
  runComponentScriptSource(login, "click", host); // "1234" ≠ "01234" (comparaison en texte, pas en nombre)
  assert.equal(gone.length, 1);
  vals.set("saisie", "01234");
  runComponentScriptSource(login, "click", host);
  assert.deepEqual(gone, ["Connexion", "Accueil"]);
});

test("exemple « compte-connexion-accueil » : 3 interfaces, mot de passe masqué, menus", () => {
  const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/compte-connexion-accueil.berkios.json", import.meta.url), "utf8"));
  assert.deepEqual(project.interfaces.map((i: any) => i.name), ["Inscription", "Connexion", "Accueil"]);
  for (const i of project.interfaces) for (const w of i.widgets) {
    assert.deepEqual(w.events, []);
    if (w.script) assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], `${w.id}`);
  }
  const acc = project.interfaces[2].widgets;
  const menus = acc.filter((w: any) => w.id.startsWith("menu_"));
  assert.equal(menus.length, 3);
  for (const m of menus) assert.match(m.script.source, /fonctionne/);
  const pwd = project.interfaces.flatMap((i: any) => i.widgets).filter((w: any) => w.componentId === "input.passwordinput");
  assert.equal(pwd.length, 2);
});

test("commande audio : actions, alias FR/EN et exemple « lecteur-audio-mp3 »", () => {
  const calls: string[] = [];
  const host: ScriptHost = {
    has: (r) => r === "morceau", get: () => "data:audio/mpeg;base64,AAA", set: () => {}, visibility: () => {}, notify: () => {}, open: () => {},
    audio: (a, v) => { calls.push(`${a}:${v}`); },
  };
  const run = (src: string) => runComponentScriptSource(`quand clic\n  ${src}`, "click", host);
  assert.equal(run('audio jouer').ok, true);
  run("audio pause"); run("son basculer"); run("audio arreter"); run("audio volume -10"); run("audio avancer 10"); run('audio source "morceau"'); run("audio loop oui");
  assert.deepEqual(calls, ["play:", "pause:", "toggle:", "stop:", "volume:-10", "forward:10", "source:morceau", "loop:oui"]);
  assert.equal(run("audio danser").ok, false);
  const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/lecteur-audio-mp3.berkios.json", import.meta.url), "utf8"));
  const ws: any[] = project.widgets;
  for (const w of ws) { assert.deepEqual(w.events, []); if (w.script) assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], w.id); }
  assert.match(ws.find((w) => w.id === "morceau_demo").text, /^data:audio\/mpeg;base64,/);
  assert.deepEqual(getScriptKeys(ws.find((w) => w.id === "btn_lecture").script.source), [" "]);
  for (const id of ["btn_lecture", "btn_pause", "btn_stop", "btn_recul", "btn_avance", "btn_vol_moins", "btn_vol_plus"]) assert.ok(ws.some((w) => w.id === id), id);
});

test("requete / extraire / associer : exécution asynchrone, JSON, table de codes et exemple météo", async () => {
  const { extractJsonPath, lookupTable } = await import("../src/model/component-script.ts");
  assert.equal(extractJsonPath('{"a":{"b":[10,{"c":"x"}]}}', "a.b.1.c"), "x");
  assert.equal(extractJsonPath('{"a":1.5}', "a"), "1.5");
  assert.equal(extractJsonPath('{"a":1}', "z.y"), "");
  const T = "0:Clair|1,2:Nuageux|51-57:Bruine|*:Autre";
  assert.deepEqual([0, 2, 55, 99].map((c) => lookupTable(String(c), T)), ["Clair", "Nuageux", "Bruine", "Autre"]);

  const vars = new Map<string, string>([["ville", "São Paulo"]]);
  const urls: string[] = [];
  const host: ScriptHost = {
    has: (r) => r.startsWith("$") || vars.has(r), get: (r) => vars.get(r) ?? "", set: (r, v) => { vars.set(r, v); },
    visibility: () => {}, notify: (m) => { vars.set("!msg", m); }, open: () => {},
    request: async (url) => { urls.push(url); return url.includes("fail") ? Promise.reject(new Error("réseau")) : '{"t":21.5,"code":61}'; },
  };
  const src = 'quand clic\n  requete "https://x.test/?q={ville:url}" "$r"\n  extraire "$r" "t" "$t"\n  associer "$r" "$l" "0:Clair"\n  extraire "$r" "code" "$c"\n  associer "$c" "$l" "61:Pluie"\n  set "ville" "{$t} °C {$l}"';
  const res = runComponentScriptSource(src, "click", host) as any;
  assert.equal(vars.has("ville") && vars.get("ville"), "São Paulo"); // la suite attend la réponse
  await res.pending;
  assert.equal(urls[0], "https://x.test/?q=S%C3%A3o%20Paulo");
  assert.equal(vars.get("ville"), "21.5 °C Pluie");
  const bad = runComponentScriptSource('quand clic\n  requete "https://fail" "$r"\n  set "ville" "jamais"', "click", host) as any;
  const out = await bad.pending;
  assert.equal(out.ok, false); assert.equal(vars.get("ville"), "21.5 °C Pluie");

  const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/application-meteo.berkios.json", import.meta.url), "utf8"));
  const ws: any[] = project.widgets;
  for (const w of ws) { assert.deepEqual(w.events, []); if (w.script) assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], w.id); }
  assert.deepEqual(getScriptKeys(ws.find((w) => w.id === "btn_rechercher").script.source), ["enter"]);
});


test("BERKIOS CODE peut replier ou déplier la barre latérale", async () => {
  const fixture = makeHost([]);
  const { host } = fixture;
  const result = runComponentScriptSource('quand clic\n  basculer-barre-laterale', "click", host);
  assert.equal(result.ok, true);
  assert.equal(fixture.sidebarToggles, 1);
  const english = runComponentScriptSource('on click\n  toggle-sidebar', "click", host);
  assert.equal(english.ok, true);
  assert.equal(fixture.sidebarToggles, 2);
});

// ───────────── Fonctions dans le code des composants (v0.7.115) ─────────────
const fnHost = () => makeHost([{ id: "t", name: "t", text: "Total", visible: true }]);

test("une fonction se déclare sans accolades, avec un corps indenté, et s'appelle par son nom", () => {
  const { host, values, messages } = fnHost();
  const src = [
    "fonction total prix quantite",
    '  calculer "$resultat" "$prix" * "$quantite"',
    '  message "Total : {$resultat}"',
    "",
    "quand clic",
    "  total 12 3",
    '  set "Total" "{$resultat}"',
  ].join("\n");
  assert.deepEqual(parseComponentScript(src).diagnostics, []);
  const r = runComponentScriptSource(src, "click", host);
  assert.equal(r.ok, true);
  assert.equal(values.get("t"), "36");
  assert.equal(messages.at(-1)?.message, "Total : 36");
});

test("appeler nom … fonctionne comme l'appel direct, la fonction peut être déclarée après son usage", () => {
  const { host, values } = fnHost();
  const src = 'quand clic\n  appeler doubler 21\n  set "Total" "{$resultat}"\n\nfonction doubler n\n  calculer "$resultat" "$n" + "$n"\n';
  const r = runComponentScriptSource(src, "click", host);
  assert.equal(r.ok, true);
  assert.equal(values.get("t"), "42");
});

test("renvoyer place la valeur dans $resultat et termine seulement la fonction", () => {
  const { host, values, messages } = fnHost();
  const src = [
    "fonction signe nombre",
    '  si "$nombre" < 0 alors renvoyer "négatif"',
    '  renvoyer "positif"',
    '  message "jamais atteint"',
    "quand clic",
    '  signe -4',
    '  set "Total" "{$resultat}"',
    '  message "fin"',
  ].join("\n");
  assert.equal(runComponentScriptSource(src, "click", host).ok, true);
  assert.equal(values.get("t"), "négatif");
  assert.deepEqual(messages.map((m) => m.message), ["fin"]);
});

test("les fonctions s'utilisent après si … alors, dans pour-chaque et depuis une autre fonction", () => {
  const { host, values } = fnHost();
  const src = [
    "fonction ajouter-ligne montant",
    '  calculer "$somme" "$somme" + "$montant"',
    "fonction deux-lignes a b",
    "  ajouter-ligne $a",
    "  ajouter-ligne $b",
    "quand clic",
    '  set "$somme" "0"',
    '  pour-chaque "$x" dans "1,2,3" alors ajouter-ligne $x',
    '  si "$somme" = 6 alors deux-lignes 10 20',
    '  set "Total" "{$somme}"',
  ].join("\n");
  assert.deepEqual(parseComponentScript(src).diagnostics, []);
  assert.equal(runComponentScriptSource(src, "click", host).ok, true);
  assert.equal(values.get("t"), "36");
});

test("les paramètres lus dans un composant ou une variable sont évalués avant l'appel", () => {
  const { host, values } = fnHost();
  const src = 'fonction croiser a b\n  set "$premier" "{$a}"\n  set "$second" "{$b}"\nquand clic\n  set "$x" "1"\n  set "$y" "2"\n  croiser $y $x\n  set "Total" "{$premier}{$second}"';
  assert.equal(runComponentScriptSource(src, "click", host).ok, true);
  assert.equal(values.get("t"), "21");
});

test("erreurs de fonctions : inconnue, mauvais nombre de valeurs, nom réservé, doublon, vide", () => {
  assert.match(parseComponentScript('quand clic\n  appeler absente 1').diagnostics[0].message, /Fonction inconnue/);
  assert.match(parseComponentScript('fonction message x\n  message "a"\nquand clic\n  message "b"').diagnostics[0].message, /déjà le nom d'une commande/);
  assert.match(parseComponentScript('fonction f\n  message "a"\nfonction f\n  message "b"\nquand clic\n  f').diagnostics[0].message, /deux fois/);
  assert.equal(parseComponentScript('fonction a\n  b\nfonction b\n  a\nquand clic\n  a').diagnostics.length, 0, "récursion acceptée depuis la v0.7.304 (garde-fou à l'exécution)");
  assert.match(parseComponentScript('fonction vide\nquand clic\n  vide').diagnostics[0].message, /est vide/);
  assert.match(parseComponentScript('fonction f x\n  message "{$x}"').diagnostics[0].message, /Aucun événement/);
  const { host, messages } = fnHost();
  assert.equal(runComponentScriptSource('fonction f x y\n  message "{$x}"\nquand clic\n  f 1', "click", host).ok, false);
  assert.match(messages.at(-1)!.message, /attend 2 valeur\(s\) \(x y\) : 1 reçue\(s\)/);
});

test("une erreur dans le corps d'une fonction est notifiée une seule fois, avec la bonne ligne", () => {
  const { host, messages } = fnHost();
  const src = 'fonction boum\n  masquer "Inconnu"\nquand clic\n  boum\n  message "après"';
  const r = runComponentScriptSource(src, "click", host);
  assert.equal(r.ok, false);
  assert.equal(messages.filter((m) => m.kind === "error").length, 1);
  assert.match(messages[0].message, /ligne 2/);
  assert.ok(!messages.some((m) => m.message === "après"));
});

test("une fonction reste utilisable dans une minuterie et après une commande asynchrone", async () => {
  const widgets = [{ id: "t", name: "t", text: "Total", visible: true }];
  const { host, values } = makeHost(widgets);
  host.request = async () => '{"v":7}';
  const src = 'fonction noter v\n  set "Total" "valeur {$v}"\nquand clic\n  requete "https://x" "$rep"\n  extraire "$rep" "v" "$n"\n  noter $n';
  const r = runComponentScriptSource(src, "click", host);
  await r.pending;
  assert.equal(values.get("t"), "valeur 7");
  const timer = parseComponentScript('fonction tic\n  increment "Total" 1\ntoutes les 1 s\n  tic').timers[0];
  assert.ok(timer.statements[0].functions?.byName.has("tic"));
});

test("l'exemple 13 (facture avec fonctions) s'exécute dans le Studio", () => {
  const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/code-composants/13-fonctions-facture.berkios.json", import.meta.url), "utf8"));
  const widgets = project.interfaces[0].widgets;
  const { host, values } = makeHost(widgets);
  values.set("price", "12,5"); values.set("qty", "4");
  const compute = widgets.find((w: any) => w.id === "compute");
  assert.deepEqual(parseComponentScript(compute.script.source).diagnostics, []);
  assert.equal(runComponentScriptSource(compute.script.source, "click", host).ok, true);
  assert.equal(values.get("total"), "50");
});

// ───────────── Variables locales, affectation, code d'interface (v0.7.121) ─────────────
test("les paramètres et « local » sont locaux : les valeurs de l'appelant sont restaurées", () => {
  const { host, values } = fnHost();
  const src = [
    "fonction calcul n",
    "  local temp",
    '  set "$temp" "{$n}{$n}"',
    '  renvoyer "{$temp}"',
    "quand clic",
    '  set "$n" "garde"',
    '  set "$temp" "garde-temp"',
    "  calcul 7",
    '  set "Total" "{$resultat}/{$n}/{$temp}"',
  ].join("\n");
  assert.deepEqual(parseComponentScript(src).diagnostics, []);
  assert.equal(runComponentScriptSource(src, "click", host).ok, true);
  assert.equal(values.get("t"), "77/garde/garde-temp");
});

test("x = valeur et x = fonction args : affectation directe sans commande", () => {
  const { host, values } = fnHost();
  const src = [
    "fonction additionner a b",
    '  calculer "$s" "$a" + "$b"',
    '  renvoyer "{$s}"',
    "quand clic",
    "  $x = 5",
    "  $y = $x",
    '  $nom = "Marie {$x}"',
    "  $z = additionner 10 20",
    "  $w = appeler additionner $z $x",
    '  set "Total" "{$y}|{$nom}|{$z}|{$w}"',
  ].join("\n");
  assert.deepEqual(parseComponentScript(src).diagnostics, []);
  assert.equal(runComponentScriptSource(src, "click", host).ok, true);
  assert.equal(values.get("t"), "5|Marie 5|30|35");
});

test("« local » hors fonction et nom invalide sont refusés", () => {
  assert.match(parseComponentScript("quand clic\n  local x").diagnostics[0].message, /dans une fonction/);
  assert.match(parseComponentScript("fonction f\n  local 1x\nquand clic\n  f").diagnostics[0].message, /Syntaxe : local/);
});

test("le code de l'interface définit des variables globales et des fonctions partagées par les composants", () => {
  const iface = ["# variables globales", "$total = 100", '$devise = "CDF"', "fonction carre montant", '  calculer "$c" "$montant" * "$montant"', '  renvoyer "{$c}"'].join("\n");
  assert.deepEqual(parseComponentScript(iface, { scope: "interface" }).diagnostics, []);
  const { host, values } = fnHost();
  assert.equal(runInterfaceScript(iface, host).ok, true);
  assert.equal(values.get("$total"), "100");
  assert.equal(values.get("$devise"), "CDF");
  const widget = 'quand clic\n  $r = carre 6\n  set "Total" "{$total} {$devise} {$r}"';
  assert.deepEqual(parseComponentScript(widget, { interfaceSource: iface }).diagnostics, []);
  assert.equal(runComponentScriptSource(widget, "click", host, iface).ok, true);
  assert.equal(values.get("t"), "100 CDF 36");
  assert.match(parseComponentScript('quand clic\n  appeler carre 6').diagnostics[0].message, /Fonction inconnue/); // sans le code de l'interface, la fonction est inconnue
});

test("le code de l'interface refuse clics, minuteries et touches ; ses erreurs sont signalées aux composants", () => {
  assert.match(parseComponentScript('quand clic\n  message "a"', { scope: "interface" }).diagnostics[0].message, /seulement « quand chargement »/);
  assert.match(parseComponentScript('toutes les 2 s\n  message "a"', { scope: "interface" }).diagnostics[0].message, /minuterie/);
  const { host } = fnHost();
  const r = runComponentScriptSource('quand clic\n  message "ok"', "click", host, "commande-inconnue 1");
  assert.equal(r.ok, false);
  assert.match(r.error!, /Code de l'interface, ligne 1/);
  assert.equal(runInterfaceScript("   ", host).ok, true);
});

test("un composant peut redéfinir une fonction de l'interface sans affecter l'interface", () => {
  const iface = 'fonction nom\n  renvoyer "interface"';
  const { host, values } = fnHost();
  const widget = 'fonction nom\n  renvoyer "composant"\nquand clic\n  $a = nom\n  set "Total" "{$a}"';
  assert.deepEqual(parseComponentScript(widget, { interfaceSource: iface }).diagnostics, []);
  assert.equal(runComponentScriptSource(widget, "click", host, iface).ok, true);
  assert.equal(values.get("t"), "composant");
  assert.equal(runComponentScriptSource('quand clic\n  $a = nom\n  set "Total" "{$a}"', "click", host, iface).ok, true);
  assert.equal(values.get("t"), "interface");
});
