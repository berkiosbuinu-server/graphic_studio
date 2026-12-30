import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TEXTFIELD, applyTransform, counterText, defaultTextFieldConfig, effectiveLabelMode, filterSuggestions, isTextFieldComponent,
  normalizeSpaces, normalizeSuggestions, normalizeTextFieldConfig, suggestionHtml, textFieldConfigOf, textFieldCssVars, textFieldMarkup,
} from "../src/model/textfield.ts";
import { parseProject, createEmptyProject, createWidget } from "../src/model/project.ts";

const markup = (over: Record<string, unknown> = {}, input: Partial<Parameters<typeof textFieldMarkup>[0]> = {}) =>
  textFieldMarkup({ id: "tf-a", cfg: normalizeTextFieldConfig(over), label: "Ville", value: "", interactive: true, ...input });

test("reconnaissance du composant : identifiant stable ou ancien libellé du catalogue", () => {
  assert.ok(isTextFieldComponent({ componentId: "input.textfield" }));
  assert.ok(isTextFieldComponent({ catalogType: "Champ de texte simple (TextField)" }));
  assert.ok(!isTextFieldComponent({ componentId: "input.textarea", catalogType: "Zone de texte multiligne (TextArea)" }));
  assert.ok(!isTextFieldComponent({ componentId: "input.passwordinput", catalogType: "Champ de mot de passe (PasswordInput)" }));
});

test("la configuration inconnue ou hors limites est ramenée aux valeurs par défaut", () => {
  const c = normalizeTextFieldConfig({ variant: "neon", size: 3, maxSuggestions: 99, letterSpacing: -50, accentColor: "red", prefix: "x".repeat(50), autocomplete: "javascript:", transform: "x", inputMode: "decimal", clearable: "oui" });
  assert.equal(c.variant, "outlined"); assert.equal(c.size, "md"); assert.equal(c.maxSuggestions, 12); assert.equal(c.letterSpacing, -2);
  assert.equal(c.accentColor, DEFAULT_TEXTFIELD.accentColor); assert.equal(c.prefix.length, 16); assert.equal(c.autocomplete, ""); assert.equal(c.transform, "none");
  assert.equal(c.inputMode, "decimal"); assert.equal(c.clearable, true);
  assert.deepEqual(normalizeTextFieldConfig(undefined), defaultTextFieldConfig());
  assert.deepEqual(textFieldConfigOf({}), defaultTextFieldConfig()); // ancien projet
});

test("suggestions : texte « une par ligne » ou tableau, sans doublon ni ligne vide, longueur limitée", () => {
  assert.deepEqual(normalizeSuggestions("Goma\n\n Goma \nBukavu\r\nKinshasa"), ["Goma", "Bukavu", "Kinshasa"]);
  assert.deepEqual(normalizeSuggestions(["a", "a", 3, "b"]), ["a", "b"]);
  assert.equal(normalizeSuggestions(Array.from({ length: 500 }, (_, i) => `v${i}`)).length, 300);
  assert.equal(normalizeSuggestions(["x".repeat(500)])[0].length, 120);
});

test("casse imposée : majuscules, minuscules, chaque mot (tirets et apostrophes), début de phrase", () => {
  assert.equal(applyTransform("élodie", "uppercase"), "ÉLODIE");
  assert.equal(applyTransform("ÉLODIE", "lowercase"), "élodie");
  assert.equal(applyTransform("jean-pierre n’djamena l'été", "capitalize"), "Jean-Pierre N’Djamena L'Été");
  assert.equal(applyTransform("bonjour. ça va ? oui!  non", "sentence"), "Bonjour. Ça va ? Oui!  Non");
  assert.equal(applyTransform("1abc", "sentence"), "1abc");
  assert.equal(applyTransform("McDonald", "capitalize"), "McDonald"); // le reste du mot n'est pas mis en minuscules
  assert.equal(applyTransform("abc", "none"), "abc");
});

test("espaces : suppression aux extrémités et espaces multiples", () => {
  assert.equal(normalizeSpaces("  a   b  ", { trim: true, collapseSpaces: true }), "a b");
  assert.equal(normalizeSpaces("  a   b  ", { trim: true, collapseSpaces: false }), "a   b");
  assert.equal(normalizeSpaces("  a   b  ", { trim: false, collapseSpaces: true }), " a b ");
});

test("compteur : points de code (emoji = 1 caractère), avec ou sans longueur maximale", () => {
  assert.equal(counterText("abc", 0), "3");
  assert.equal(counterText("abc", 10), "3 / 10");
  assert.equal(counterText("😀é", 5), "2 / 5");
});

test("suggestions filtrées sans tenir compte de la casse ni des accents, avec la partie à surligner", () => {
  const list = ["Éléphant", "Lubumbashi", "Kinshasa", "Goma", "Gomme"];
  const r = filterSuggestions(list, "ele", { mode: "contains", max: 5 });
  assert.deepEqual(r.map((s) => s.text), ["Éléphant"]); assert.deepEqual([r[0].start, r[0].end], [0, 3]);
  assert.deepEqual(filterSuggestions(list, "SHA", { mode: "contains", max: 5 }).map((s) => s.text), ["Kinshasa"]);
  assert.deepEqual(filterSuggestions(list, "sha", { mode: "starts", max: 5 }), []);
  assert.deepEqual(filterSuggestions(list, "gom", { mode: "starts", max: 1 }).map((s) => s.text), ["Goma"]); // limite
  assert.deepEqual(filterSuggestions(list, "goma", { mode: "contains", max: 5 }).map((s) => s.text), []); // saisie déjà complète
  assert.deepEqual(filterSuggestions(list, "   ", { mode: "contains", max: 5 }), []);
  assert.equal(suggestionHtml({ text: "a<b>c", start: 1, end: 4 }), "a<mark>&lt;b&gt;</mark>c"); // texte échappé
});

test("HTML : libellé flottant, champ réel lié, bouton d'effacement, aide, compteur et message de validation", () => {
  const html = markup({ helper: "Aide", showCounter: true, prefix: "+243", leadingIcon: "📍" }, { value: "Goma", maxLength: 20, required: true });
  assert.match(html, /<label class="tf-float" for="tf-a-input">Ville<span class="tf-req"/);
  assert.match(html, /<input class="tf-input w-native" id="tf-a-input" type="text"/);
  assert.match(html, /value="Goma"/); assert.match(html, /maxlength="20"/); assert.match(html, /required aria-required="true"/);
  assert.match(html, /placeholder=" "/); // sert au CSS :placeholder-shown
  assert.match(html, /data-tf-clear/); assert.match(html, /<small class="tf-helper"[^>]*>Aide<\/small>/);
  assert.match(html, /data-tf-counter[^>]*>4 \/ 20</); assert.match(html, /data-validation-message/);
  assert.match(html, /<span class="tf-prefix">\+243<\/span>/); assert.match(html, /tf-lead/);
  // Le message de validation du Studio est cherché dans le parent du champ : il doit s'y trouver.
  const field = html.slice(html.indexOf('<div class="tf-field">'));
  assert.ok(field.indexOf("data-validation-message") > field.indexOf("<input"));
});

test("modes de libellé : au-dessus, texte indicatif seul, aucun ; repli quand le libellé est vide", () => {
  assert.match(markup({ labelMode: "above" }), /<label class="tf-label" for="tf-a-input">Ville/);
  const ph = markup({ labelMode: "placeholder" });
  assert.match(ph, /placeholder="Ville"/); assert.doesNotMatch(ph, /<label/);
  assert.match(markup({ labelMode: "placeholder", placeholder: "Votre ville" }), /placeholder="Votre ville"/);
  assert.doesNotMatch(markup({ labelMode: "none" }), /<label/);
  assert.equal(effectiveLabelMode(normalizeTextFieldConfig({ labelMode: "floating" }), "  "), "none");
  assert.match(markup({ labelMode: "floating" }, { label: "" }), /tf-label-none/);
});

test("aperçu inerte en création : lecture seule et hors ordre de tabulation ; lecture seule / désactivé sans bouton d'effacement", () => {
  const inert = markup({}, { interactive: false });
  assert.match(inert, /readonly/); assert.match(inert, /tabindex="-1"/);
  const ro = markup({ readOnly: true });
  assert.match(ro, /readonly/); assert.doesNotMatch(ro, /data-tf-clear/); assert.match(ro, /is-readonly/);
  const off = markup({ disabled: true });
  assert.match(off, /disabled/); assert.doesNotMatch(off, /data-tf-clear/);
});

test("saisie : clavier mobile, remplissage automatique, majuscule, touche Entrée, suggestions accessibles", () => {
  const html = markup({ inputMode: "numeric", autocomplete: "postal-code", autocapitalize: "words", enterKeyHint: "next", spellcheck: true, suggestions: ["A", "B"] });
  assert.match(html, /inputmode="numeric"/); assert.match(html, /autocomplete="postal-code"/); assert.match(html, /autocapitalize="words"/);
  assert.match(html, /enterkeyhint="next"/); assert.match(html, /spellcheck="true"/);
  assert.match(html, /role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="tf-a-list"/);
  assert.match(html, /<ul class="tf-list" id="tf-a-list" role="listbox" hidden>/);
  assert.doesNotMatch(markup(), /role="combobox"/); assert.doesNotMatch(markup(), /tf-list/);
  assert.match(markup({}, { type: "email" }), /type="email"/); assert.match(markup({}, { type: "password" }), /type="text"/); // type non autorisé → texte
});

test("contenu piégé : tout le texte variable est échappé", () => {
  const evil = '"><script>alert(1)</script>';
  const html = textFieldMarkup({ id: "tf-x", cfg: normalizeTextFieldConfig({ helper: evil, prefix: evil, suffix: evil, leadingIcon: "<b>", trailingIcon: "<i>", placeholder: evil, suggestions: [evil] }),
    label: evil, value: evil, interactive: true, name: evil, style: { color: "red;background:url(javascript:1)", background: "expression(1)", borderColor: "#fff;x" } });
  assert.doesNotMatch(html, /<script>/); assert.doesNotMatch(html, /url\(javascript/); assert.doesNotMatch(html, /expression/);
  assert.doesNotMatch(html, /<b>|<i>/);
  assert.equal((html.match(/<input /g) || []).length, 1);
});

test("variables CSS : couleurs du composant, arrondi complet pour la pilule, bordure minimale pour le soulignement", () => {
  const base = { background: "#112233", color: "#445566", borderColor: "#778899", borderWidth: 2, radius: 12, fontSize: 18, fontWeight: "bold" };
  const outlined = textFieldCssVars(normalizeTextFieldConfig({ variant: "outlined", hAlign: "right", accentColor: "#ff0000" }), base);
  assert.match(outlined, /--tf-bg:#112233/); assert.match(outlined, /--tf-bw:2px/); assert.match(outlined, /--tf-r:12px/); assert.match(outlined, /--tf-fs:18px/);
  assert.match(outlined, /--tf-fw:700/); assert.match(outlined, /--tf-align:right/); assert.match(outlined, /--tf-accent:#ff0000/);
  assert.match(textFieldCssVars(normalizeTextFieldConfig({ variant: "pill" }), base), /--tf-r:999px/);
  assert.match(textFieldCssVars(normalizeTextFieldConfig({ variant: "underline" }), { ...base, borderWidth: 0 }), /--tf-bw:1px/);
  assert.match(textFieldCssVars(defaultTextFieldConfig(), { color: "red;x" }), /--tf-fg:#182230/);
});

test("projet : la configuration est enregistrée, validée à la lecture et ignorée hors champ de saisie", () => {
  const p = createEmptyProject();
  p.edition = "premium";
  const w = createWidget("input", p.widgets, p.canvas);
  w.componentId = "input.textfield"; w.catalogType = "Champ de texte simple (TextField)";
  w.textField = normalizeTextFieldConfig({ variant: "pill", suggestions: ["a", "b"], labelMode: "above" });
  p.widgets.push(w);
  const label = createWidget("label", p.widgets, p.canvas);
  (label as unknown as Record<string, unknown>).textField = { variant: "pill" };
  p.widgets.push(label);
  const back = parseProject(JSON.parse(JSON.stringify(p)));
  assert.ok(back.ok);
  if (back.ok) {
    const input = back.project.widgets.find((x) => x.id === w.id)!;
    assert.equal(input.textField?.variant, "pill"); assert.deepEqual(input.textField?.suggestions, ["a", "b"]); assert.equal(input.textField?.labelMode, "above");
    assert.equal(back.project.widgets.find((x) => x.id === label.id)!.textField, undefined);
  }
  const raw = JSON.parse(JSON.stringify(p));
  const tampered = { variant: "<script>", maxSuggestions: "9", suggestions: "x\ny" };
  for (const list of [raw.widgets, ...(raw.interfaces || []).map((i: { widgets: unknown[] }) => i.widgets)]) (list as Array<{ id: string; textField?: unknown }>).filter((x) => x.id === w.id).forEach((x) => { x.textField = tampered; });
  const fixed = parseProject(raw);
  assert.ok(fixed.ok);
  if (fixed.ok) {
    const t = fixed.project.widgets.find((x) => x.id === w.id)!.textField!;
    assert.equal(t.variant, "outlined"); assert.equal(t.maxSuggestions, 6); assert.deepEqual(t.suggestions, ["x", "y"]);
  }
});
