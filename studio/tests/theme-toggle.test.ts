import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_THEME_TOGGLE, applyThemeToggleProp, defaultThemeToggleConfig, isThemeToggleComponent, normalizeThemeToggleConfig, otherTheme, parseThemeWord,
  resolveInitialTheme, shouldFollowSystem, themeToggleAria, themeToggleLabel, themeToggleMarkup, themeWord,
} from "../src/model/theme-toggle.ts";
import { parseComponentScript, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { createWidget, parseProject, createEmptyProject } from "../src/model/project.ts";

test("reconnaissance : identifiant stable ou ancien libellé du catalogue", () => {
  assert.ok(isThemeToggleComponent({ componentId: "layout.clair.sombre" }));
  assert.ok(isThemeToggleComponent({ catalogType: "Bouton de bascule de thème (Clair / Sombre)" }));
  assert.ok(!isThemeToggleComponent({ componentId: "layout.bouton.bascule.mode" }));
});

test("la configuration inconnue ou hors limites est ramenée aux valeurs par défaut", () => {
  const c = normalizeThemeToggleConfig({ style: "neon", initial: 3, size: "xl", accentColor: "red", lightText: "x".repeat(80), darkIcon: "", remember: "oui", animation: false });
  assert.equal(c.style, "button"); assert.equal(c.initial, "light"); assert.equal(c.size, "md");
  assert.equal(c.accentColor, DEFAULT_THEME_TOGGLE.accentColor); assert.equal(c.lightText.length, 30);
  assert.equal(c.darkIcon, DEFAULT_THEME_TOGGLE.darkIcon); assert.equal(c.remember, true); assert.equal(c.animation, false);
  assert.deepEqual(normalizeThemeToggleConfig(undefined), defaultThemeToggleConfig());
});

test("thème de départ : choix mémorisé > thème initial > système", () => {
  const cfg = (over = {}) => normalizeThemeToggleConfig(over);
  assert.equal(resolveInitialTheme(cfg(), { systemDark: true }), "light");
  assert.equal(resolveInitialTheme(cfg({ initial: "dark" }), { systemDark: false }), "dark");
  assert.equal(resolveInitialTheme(cfg({ initial: "system" }), { systemDark: true }), "dark");
  assert.equal(resolveInitialTheme(cfg({ initial: "system" }), { systemDark: false }), "light");
  assert.equal(resolveInitialTheme(cfg({ initial: "light" }), { systemDark: false, stored: "dark" }), "dark");
  assert.equal(resolveInitialTheme(cfg({ initial: "light", remember: false }), { systemDark: false, stored: "dark" }), "light");
  assert.equal(resolveInitialTheme(cfg({ initial: "light" }), { systemDark: false, stored: "n'importe quoi" }), "light");
});

test("suivre le système : seulement si demandé, en mode système et sans choix mémorisé", () => {
  const sys = normalizeThemeToggleConfig({ initial: "system", followSystem: true });
  assert.equal(shouldFollowSystem(sys, null), true);
  assert.equal(shouldFollowSystem(sys, "dark"), false);
  assert.equal(shouldFollowSystem(normalizeThemeToggleConfig({ initial: "system", followSystem: false }), null), false);
  assert.equal(shouldFollowSystem(normalizeThemeToggleConfig({ initial: "dark", followSystem: true }), null), false);
});

test("mots de la commande « theme » : français, anglais, accents", () => {
  assert.deepEqual(parseThemeWord("Sombre"), { kind: "set", theme: "dark" });
  assert.deepEqual(parseThemeWord("clair"), { kind: "set", theme: "light" });
  assert.deepEqual(parseThemeWord(" dark "), { kind: "set", theme: "dark" });
  assert.deepEqual(parseThemeWord("système"), { kind: "system" });
  assert.deepEqual(parseThemeWord("basculer"), { kind: "toggle" });
  assert.equal(parseThemeWord("violet"), undefined);
  assert.equal(otherTheme("dark"), "light"); assert.equal(themeWord("dark"), "sombre"); assert.equal(themeWord("light"), "clair");
});

test("textes : thème actuel, action ou aucun ; nom accessible toujours présent", () => {
  const act = normalizeThemeToggleConfig({});
  assert.equal(themeToggleLabel(act, "light"), "Passer au thème sombre");
  assert.equal(themeToggleLabel(act, "dark"), "Passer au thème clair");
  const state = normalizeThemeToggleConfig({ labelMode: "state", lightText: "Jour", darkText: "Nuit" });
  assert.equal(themeToggleLabel(state, "light"), "Jour"); assert.equal(themeToggleLabel(state, "dark"), "Nuit");
  const none = normalizeThemeToggleConfig({ labelMode: "none" });
  assert.equal(themeToggleLabel(none, "light"), ""); assert.equal(themeToggleAria(none, "light"), "Passer au thème sombre");
  assert.equal(themeToggleLabel(normalizeThemeToggleConfig({ style: "icon" }), "light"), "");
});

test("rendu : chaque présentation est accessible et sûre", () => {
  const html = (over: Record<string, unknown>, theme: "light" | "dark" = "light", interactive = true) => themeToggleMarkup(normalizeThemeToggleConfig(over), theme, { interactive });
  const b = html({});
  assert.match(b, /<button type="button" class="tt-btn" aria-pressed="false" aria-label="Passer au thème sombre"/); assert.match(b, /data-theme-toggle/); assert.doesNotMatch(b, /tabindex/);
  assert.match(html({}, "dark"), /aria-pressed="true"/);
  const sw = html({ style: "switch" }, "dark");
  assert.match(sw, /role="switch" aria-checked="true"/); assert.match(sw, /tt-thumb/); assert.match(sw, /is-dark/);
  const seg = html({ style: "segmented" }, "dark");
  assert.match(seg, /data-theme-set="light"/); assert.match(seg, /data-theme-set="dark"/); assert.match(seg, /class="tt-seg is-active" aria-pressed="true" data-theme-set="dark"/);
  assert.match(html({ style: "icon" }), /class="tt-ico"/); assert.doesNotMatch(html({ style: "icon" }), /tt-text/);
  assert.match(html({}, "light", false), /tabindex="-1"/); // création : hors de l'ordre de tabulation
  const evil = html({ lightAction: '<img src=x onerror=alert(1)>', darkIcon: '"><script>' }, "light");
  assert.doesNotMatch(evil, /<img src=x/); assert.doesNotMatch(evil, /<script>/);
  assert.match(html({ accentColor: "#16805d" }), /--tt-accent:#16805d/);
});

test("configuration par code : propriétés en français et en anglais, erreurs claires", () => {
  let c = defaultThemeToggleConfig();
  c = applyThemeToggleProp(c, "style", "interrupteur"); assert.equal(c.style, "switch");
  c = applyThemeToggleProp(c, "présentation", "segments"); assert.equal(c.style, "segmented");
  c = applyThemeToggleProp(c, "initial", "système"); assert.equal(c.initial, "system");
  c = applyThemeToggleProp(c, "memoriser", "non"); assert.equal(c.remember, false);
  c = applyThemeToggleProp(c, "texte", "theme"); assert.equal(c.labelMode, "state");
  c = applyThemeToggleProp(c, "texte-sombre", "Nuit"); assert.equal(c.darkText, "Nuit");
  c = applyThemeToggleProp(c, "icone-clair", "🌞"); assert.equal(c.lightIcon, "🌞");
  c = applyThemeToggleProp(c, "couleur", "#16805D"); assert.equal(c.accentColor, "#16805d");
  c = applyThemeToggleProp(c, "taille", "grand"); assert.equal(c.size, "lg");
  assert.throws(() => applyThemeToggleProp(c, "forme", "ronde"), /Propriété inconnue « forme »/);
  assert.throws(() => applyThemeToggleProp(c, "style", "triangle"), /Valeur invalide pour « style »/);
  assert.throws(() => applyThemeToggleProp(c, "couleur", "rouge"), /#RRGGBB/);
  assert.throws(() => applyThemeToggleProp(c, "animation", "peut-être"), /oui ou non/);
});

test("projet : la configuration est enregistrée, validée à la lecture et ignorée hors bouton", () => {
  const p = createEmptyProject();
  p.edition = "premium";
  const w = createWidget("button", p.widgets, p.canvas);
  w.componentId = "layout.clair.sombre"; w.catalogType = "Bouton de bascule de thème (Clair / Sombre)";
  w.themeToggle = normalizeThemeToggleConfig({ style: "switch", initial: "dark", darkText: "Nuit" });
  p.widgets.push(w);
  const label = createWidget("label", p.widgets, p.canvas);
  (label as unknown as Record<string, unknown>).themeToggle = { style: "switch" };
  p.widgets.push(label);
  const back = parseProject(JSON.parse(JSON.stringify(p)));
  assert.ok(back.ok);
  if (back.ok) {
    const t = back.project.widgets.find((x) => x.id === w.id)!.themeToggle;
    assert.equal(t?.style, "switch"); assert.equal(t?.initial, "dark"); assert.equal(t?.darkText, "Nuit");
    assert.equal(back.project.widgets.find((x) => x.id === label.id)!.themeToggle, undefined);
  }
  const raw = JSON.parse(JSON.stringify(p));
  const tampered = { style: "<script>", initial: "dark", animation: "x", accentColor: "javascript:1" };
  for (const list of [raw.widgets, ...(raw.interfaces || []).map((i: { widgets: unknown[] }) => i.widgets)]) (list as Array<{ id: string; themeToggle?: unknown }>).filter((x) => x.id === w.id).forEach((x) => { x.themeToggle = tampered; });
  const fixed = parseProject(raw);
  assert.ok(fixed.ok);
  if (fixed.ok) {
    const t = fixed.project.widgets.find((x) => x.id === w.id)!.themeToggle!;
    assert.equal(t.style, "button"); assert.equal(t.initial, "dark"); assert.equal(t.animation, true); assert.equal(t.accentColor, "#2563eb");
  }
});

function makeHost() {
  const values = new Map<string, string>([["Thème", ""], ["Résultat", ""]]);
  let theme: "light" | "dark" = "light";
  const calls: string[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref), get: (ref) => values.get(ref) ?? "", set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
    setTheme: (req) => { calls.push(req); theme = req === "toggle" ? (theme === "dark" ? "light" : "dark") : req === "system" ? "light" : req; return theme; },
    getTheme: () => theme,
    configureThemeToggle: (ref, prop, value) => { if (prop === "forme") throw new Error("Propriété inconnue « forme »."); calls.push(`${ref}:${prop}=${value}`); },
  };
  return { host, values, calls };
}
const run = async (source: string, host: ScriptHost) => { const r = runComponentScriptSource(source, "click", host); if (r.pending) await r.pending; return r; };

test("commande theme : clair, sombre, auto, basculer ; $theme et theme-actuel", async () => {
  const { host, values, calls } = makeHost();
  await run('quand clic\n  theme "sombre"\n  theme-actuel "Résultat"', host);
  assert.deepEqual(calls, ["dark"]); assert.equal(values.get("$theme"), "sombre"); assert.equal(values.get("Résultat"), "sombre");
  await run("quand clic\n  theme basculer", host);
  assert.equal(values.get("$theme"), "clair");
  await run("quand clic\n  theme auto\n  thème Sombre", host);
  assert.deepEqual(calls.slice(-2), ["system", "dark"]);
});

test("commande theme : mot inconnu et hôte limité donnent un message clair", async () => {
  const { host } = makeHost();
  await assert.rejects(async () => { const r = await run('quand clic\n  theme "violet"', host); if (r.error) throw new Error(r.error); }, /Thème inconnu « violet » \(clair, sombre, auto, basculer\)/);
  const limited: ScriptHost = { has: () => true, get: () => "", set: () => {}, visibility: () => {}, notify: () => {}, open: () => {} };
  await assert.rejects(async () => { const r = await run('quand clic\n  theme "sombre"', limited); if (r.error) throw new Error(r.error); }, /aperçu ou dans l'application/);
});

test("commande theme-bouton : règle le composant ou explique l'erreur", async () => {
  const { host, calls } = makeHost();
  await run('quand clic\n  theme-bouton "Thème" style interrupteur\n  theme-bouton "Thème" texte-sombre "Nuit profonde"', host);
  assert.deepEqual(calls, ["Thème:style=interrupteur", "Thème:texte-sombre=Nuit profonde"]);
  await assert.rejects(async () => { const r = await run('quand clic\n  theme-bouton "Thème" forme ronde', host); if (r.error) throw new Error(r.error); }, /Propriété inconnue/);
});

test("l'analyse accepte les nouvelles commandes sans diagnostic", () => {
  assert.deepEqual(parseComponentScript('quand clic\n  theme "sombre"\n  theme-actuel "$t"\n  theme-bouton "Thème" taille grand\n  si "$theme" = "sombre" alors message "nuit"').diagnostics, []);
});
