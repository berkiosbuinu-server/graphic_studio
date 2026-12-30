// DatePicker (v0.7.309) : calcul de dates, formats, lecture de texte, sélection, limites, navigation, molettes/listes, rendu des 5 styles, événements.
import test from "node:test";
import assert from "node:assert/strict";
import {
  DatePicker, DatePickerError, DP_STYLES, addDays, addMonths, daysInMonth, datePickerFromProps, diffDays, dpCloseOpen, dpDispatch, dpPlacePopover, formatDate, isoWeekOf,
  localeOf, parseColor, parseDateText, parseIso, parseWeekdays, renderDatePicker, resolveFormat, startOfWeek, toIso, weekdayOf, type DpElementLike, type DpPopoverLike, type DpStyle,
} from "../src/model/datepicker.ts";

const TODAY = "2026-11-22"; // dimanche
const mk = (init: ConstructorParameters<typeof DatePicker>[0] = {}) => new DatePicker(init, () => TODAY);
const R = (p: DatePicker, id = "d1", title = "") => renderDatePicker(p, { id, title });
const throwsDp = (fn: () => unknown, re: RegExp) => assert.throws(fn, (e: unknown) => e instanceof DatePickerError && re.test(e.message));

// ───────────────────────────── calcul de dates ─────────────────────────────
test("jours civils : jour de semaine, ajout de jours et différence identiques à Date UTC sur 1900-2100", () => {
  for (let y = 1900; y <= 2100; y += 1) for (const [m, d] of [[1, 1], [2, 28], [3, 1], [6, 15], [12, 31]] as const) {
    const iso = toIso(y, m, d), ref = new Date(Date.UTC(y, m - 1, d));
    assert.equal(weekdayOf(iso), ref.getUTCDay(), iso);
    const plus = new Date(ref.getTime() + 100 * 86400000);
    assert.equal(addDays(iso, 100), toIso(plus.getUTCFullYear(), plus.getUTCMonth() + 1, plus.getUTCDate()), iso);
    assert.equal(diffDays(iso, addDays(iso, 100)), 100);
    assert.equal(addDays(addDays(iso, -400), 400), iso);
  }
});
test("années bissextiles, fin de mois et addMonths borné au dernier jour", () => {
  assert.equal(daysInMonth(2024, 2), 29); assert.equal(daysInMonth(2026, 2), 28); assert.equal(daysInMonth(1900, 2), 28); assert.equal(daysInMonth(2000, 2), 29);
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28"); assert.equal(addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(addMonths("2026-12-15", 1), "2027-01-15"); assert.equal(addMonths("2026-01-15", -2), "2025-11-15"); assert.equal(addMonths("2026-03-31", -1), "2026-02-28");
  assert.equal(parseIso("2026-02-29"), null); assert.deepEqual(parseIso("2024-02-29"), { y: 2024, m: 2, d: 29 }); assert.equal(parseIso("2026-13-01"), null); assert.equal(parseIso("26-1-1"), null);
});
test("numéro de semaine ISO et début de semaine selon le premier jour", () => {
  assert.equal(isoWeekOf("2026-01-01"), 1); assert.equal(isoWeekOf("2026-12-31"), 53); assert.equal(isoWeekOf("2027-01-01"), 53); assert.equal(isoWeekOf("2024-12-30"), 1); assert.equal(isoWeekOf("2021-01-03"), 53);
  assert.equal(startOfWeek("2026-11-22", 1), "2026-11-16"); // dimanche → lundi précédent
  assert.equal(startOfWeek("2026-11-22", 0), "2026-11-22");
  assert.equal(startOfWeek("2026-11-25", 6), "2026-11-21");
});

// ───────────────────────────── formats ─────────────────────────────
test("formats : jetons, texte entre crochets, mots-clés, jetons français JJ/AAAA, anglais", () => {
  const fr = localeOf("fr-FR"), en = localeOf("en-US");
  assert.equal(formatDate("2026-12-05", "dd/MM/yyyy", fr), "05/12/2026");
  assert.equal(formatDate("2026-12-05", "d MMMM yyyy", fr), "5 décembre 2026");
  assert.equal(formatDate("2026-12-05", "dddd d MMM yy", fr), "samedi 5 déc. 26");
  assert.equal(formatDate("2026-12-05", "[le] d MMMM", fr), "le 5 décembre");
  assert.equal(formatDate("2026-12-05", "MMMM d, yyyy", en), "December 5, 2026");
  assert.equal(formatDate("2026-12-05", "dddd", en), "Saturday");
  assert.equal(resolveFormat("JJ/MM/AAAA", fr), "dd/MM/yyyy");
  assert.equal(resolveFormat("long", fr), "dddd d MMMM yyyy"); assert.equal(resolveFormat("long", en), "dddd, MMMM d, yyyy");
  assert.equal(resolveFormat("iso", fr), "yyyy-MM-dd"); assert.equal(resolveFormat("", en), "MM/dd/yyyy"); assert.equal(resolveFormat("court", fr), "dd/MM/yyyy");
  throwsDp(() => resolveFormat("bonjour", fr), /Format de date inconnu/);
  assert.equal(formatDate("pas-une-date", "dd", fr), "");
});
test("langue : fr et en seulement, message clair sinon", () => {
  assert.equal(localeOf("fr").code, "fr"); assert.equal(localeOf("en-GB").code, "en");
  throwsDp(() => localeOf("de-DE"), /Langue non prise en charge/);
});

// ───────────────────────────── lecture de texte ─────────────────────────────
test("lecture de dates : ISO, JJ/MM/AAAA, noms de mois, mots, relatifs, 2 chiffres, anglais", () => {
  const fr = localeOf("fr"), en = localeOf("en");
  const P = (s: string, l = fr) => parseDateText(s, TODAY, l);
  assert.equal(P("2026-12-25"), "2026-12-25"); assert.equal(P("25/12/2026"), "2026-12-25"); assert.equal(P("5.1.2027"), "2027-01-05"); assert.equal(P("25-12-26"), "2026-12-25"); assert.equal(P("1/2/99"), "1999-02-01");
  assert.equal(P("12/25/2026", en), "2026-12-25"); assert.equal(P("25 décembre 2026"), "2026-12-25"); assert.equal(P("vendredi 25 décembre 2026"), "2026-12-25"); assert.equal(P("1er janvier 2027"), "2027-01-01");
  assert.equal(P("25 déc. 2026"), "2026-12-25"); assert.equal(P("25 AOUT 2026"), "2026-08-25"); assert.equal(P("December 25, 2026", en), "2026-12-25"); assert.equal(P("Fri, Dec 25 2026", en), "2026-12-25");
  assert.equal(P("aujourd'hui"), TODAY); assert.equal(P("Aujourd’hui"), TODAY); assert.equal(P("demain"), "2026-11-23"); assert.equal(P("hier"), "2026-11-21"); assert.equal(P("tomorrow"), "2026-11-23");
  assert.equal(P("+7"), "2026-11-29"); assert.equal(P("-3 jours"), "2026-11-19"); assert.equal(P("+2 semaines"), "2026-12-06"); assert.equal(P("+1 mois"), "2026-12-22"); assert.equal(P("+1 an"), "2027-11-22"); assert.equal(P("  "), "");
});
test("lecture de dates : valeurs impossibles refusées avec un message précis", () => {
  const fr = localeOf("fr");
  throwsDp(() => parseDateText("31/02/2026", TODAY, fr), /n'est pas une date valide/);
  throwsDp(() => parseDateText("2026-13-01", TODAY, fr), /n'est pas une date valide/);
  throwsDp(() => parseDateText("+3 lunes", TODAY, fr), /Unité inconnue/);
  throwsDp(() => parseDateText("bientôt", TODAY, fr), /Date non reconnue/);
  throwsDp(() => parseDateText("0/0/2026", TODAY, fr), /n'est pas une date valide/);
});
test("jours de semaine et couleurs", () => {
  assert.deepEqual(parseWeekdays("samedi, dimanche"), [0, 6]); assert.deepEqual(parseWeekdays("sam,dim"), [0, 6]); assert.deepEqual(parseWeekdays("weekend"), [0, 6]);
  assert.deepEqual(parseWeekdays("1,3"), [1, 3]); assert.deepEqual(parseWeekdays("Saturday Sunday"), [0, 6]); assert.deepEqual(parseWeekdays("aucun"), []); assert.deepEqual(parseWeekdays(""), []);
  throwsDp(() => parseWeekdays("lunedi"), /Jour de la semaine inconnu/);
  assert.equal(parseColor("Rouge"), "#dc2626"); assert.equal(parseColor("#ABC"), "#aabbcc"); assert.equal(parseColor("#2563EB"), "#2563eb"); assert.equal(parseColor(""), "");
  throwsDp(() => parseColor("javascript:alert(1)"), /Couleur inconnue/); throwsDp(() => parseColor("red;background:url(x)"), /Couleur inconnue/);
});

// ───────────────────────────── valeur, plage, limites ─────────────────────────────
test("valeur simple : set / clear / valueText / display / résumé, vue positionnée sur le mois", () => {
  const p = mk();
  assert.equal(p.valueText(), ""); assert.equal(p.state(), "vide"); assert.equal(p.filled, false);
  p.set("25/12/2026");
  assert.equal(p.valueText(), "2026-12-25"); assert.equal(p.display(), "25/12/2026"); assert.equal(p.state(), "date"); assert.equal(p.viewM, 12); assert.equal(p.viewY, 2026);
  assert.match(p.summary(), /vendredi 25 décembre 2026/);
  p.clear(); assert.equal(p.valueText(), ""); assert.equal(p.display(), "");
  p.set("demain"); assert.equal(p.valueText(), "2026-11-23");
  p.set(""); assert.equal(p.filled, false);
});
test("limites min/max, jours de semaine et dates désactivés : refus avec raison, aucune modification", () => {
  const p = mk(); p.setLimits("2026-11-10", "2026-12-20"); p.options.disabledWeekdays = [0, 6]; p.setDisabledDates("2026-11-25, 2026-12-01..2026-12-03");
  p.set("2026-11-24");
  throwsDp(() => p.set("2026-11-05"), /avant le 10\/11\/2026/); throwsDp(() => p.set("2026-12-31"), /après le 20\/12\/2026/);
  throwsDp(() => p.set("2026-11-28"), /samedi/); throwsDp(() => p.set("2026-11-25"), /jour désactivé/); throwsDp(() => p.set("2026-12-02"), /jour désactivé/);
  assert.equal(p.valueText(), "2026-11-24"); // inchangé après les refus
  assert.equal(p.isDisabled("2026-12-03"), true); assert.equal(p.isDisabled("2026-12-04"), false);
  throwsDp(() => p.setLimits("2026-12-31", "2026-01-01"), /minimale suit/);
  throwsDp(() => p.setDisabledDates("2026-12-05..2026-12-01"), /Période inversée/);
  assert.equal(p.disabledDates.size, 4);
});
test("plage : pick en deux temps, redémarrage avant le début, plage d'un jour, setRange et durées", () => {
  const p = mk({ mode: "range" });
  assert.equal(p.pick("2026-12-10"), false); assert.equal(p.state(), "debut"); assert.equal(p.valueText(), "2026-12-10");
  assert.equal(p.pick("2026-12-05"), false); assert.equal(p.start, "2026-12-05"); assert.equal(p.end, "");
  assert.equal(p.pick("2026-12-12"), true); assert.equal(p.state(), "plage"); assert.equal(p.valueText(), "2026-12-05 / 2026-12-12");
  assert.equal(p.display(), "05/12/2026 – 12/12/2026"); assert.equal(p.rangeLength("jours"), 8); assert.equal(p.rangeLength("nuits"), 7); assert.equal(p.rangeLength("semaines"), 1); assert.equal(p.rangeLength("mois"), 0);
  assert.equal(p.pick("2026-12-20"), false); assert.equal(p.end, ""); // nouvelle plage
  assert.equal(p.pick("2026-12-20"), true); assert.equal(p.rangeLength("jours"), 1);
  p.setRange("2026-01-15", "2026-04-14"); assert.equal(p.rangeLength("mois"), 2); p.setRange("2026-01-15", "2026-04-15"); assert.equal(p.rangeLength("mois"), 3);
  throwsDp(() => p.setRange("2026-12-10", "2026-12-01"), /précède/);
  p.set("2026-03-01 / 2026-03-09"); assert.equal(p.valueText(), "2026-03-01 / 2026-03-09"); p.set("01/04/2026 ; 05/04/2026"); assert.equal(p.end, "2026-04-05");
  throwsDp(() => p.rangeLength("ans"), /Unité attendue/);
});
test("plage : les extrémités doivent être disponibles, pas les jours intermédiaires", () => {
  const p = mk({ mode: "range" }); p.options.disabledWeekdays = [0, 6];
  p.setRange("2026-12-04", "2026-12-14"); // vendredi → lundi, week-ends au milieu
  assert.equal(p.valueText(), "2026-12-04 / 2026-12-14");
  throwsDp(() => p.setRange("2026-12-05", "2026-12-14"), /samedi/);
});
test("déplacement : jours, semaines, mois, années, plage entière ; vide ou hors limites refusés", () => {
  const p = mk(); p.set("2026-01-31");
  p.shift(1, "mois"); assert.equal(p.start, "2026-02-28"); p.shift(1, "semaine"); assert.equal(p.start, "2026-03-07"); p.shift(-1, "annee"); assert.equal(p.start, "2025-03-07"); p.shift(3, "jours"); assert.equal(p.start, "2025-03-10");
  p.setLimits("", "2025-12-31"); throwsDp(() => p.shift(1, "an"), /après le/); assert.equal(p.start, "2025-03-10");
  throwsDp(() => mk().shift(1, "jour"), /Aucune date à déplacer/); throwsDp(() => p.shift(1, "lustre"), /Unité attendue/);
  const r = mk({ mode: "range" }); r.setRange("2026-12-01", "2026-12-05"); r.shift(7, "jour"); assert.equal(r.valueText(), "2026-12-08 / 2026-12-12");
});
test("repères : couleurs, libellés, plusieurs dates, lignes « date|libellé|couleur »", () => {
  const p = mk(); p.addMark("2026-12-25, 2026-12-31", "Fête", "rouge");
  assert.deepEqual(p.marks.get("2026-12-25"), { label: "Fête", color: "#dc2626" }); assert.equal(p.marks.size, 2);
  p.setMarks("2026-12-24|Veille|vert\n25/12/2026|Noël\n"); assert.equal(p.marks.size, 2); assert.equal(p.marks.get("2026-12-25")!.color, "");
  throwsDp(() => p.addMark("2026-12-25", "x", "fuchsia"), /Couleur inconnue/);
});
test("options nommées : valeurs vérifiées, langue qui change format et premier jour sauf réglage explicite", () => {
  const p = mk(); assert.equal(p.options.format, "dd/MM/yyyy"); assert.equal(p.options.firstDay, 1);
  p.setOption("langue", "en-US"); assert.equal(p.options.format, "MM/dd/yyyy"); assert.equal(p.options.firstDay, 0);
  p.setOption("format", "iso"); p.setOption("langue", "fr-FR"); assert.equal(p.options.format, "yyyy-MM-dd"); assert.equal(p.options.firstDay, 1); // format explicite conservé
  p.setOption("premier-jour", "samedi"); p.setOption("langue", "en"); assert.equal(p.options.firstDay, 6);
  p.setOption("semaines", "vrai"); p.setOption("raccourcis", "oui"); p.setOption("aujourdhui", "faux"); p.setOption("accent", "violet"); p.setOption("densite", "aérée"); p.setOption("annee-min", "1990"); p.setOption("jours-bande", "5");
  assert.equal(p.options.weekNumbers, true); assert.equal(p.options.shortcuts, true); assert.equal(p.options.todayButton, false); assert.equal(p.options.accent, "#7c3aed"); assert.equal(p.options.density, "comfortable"); assert.equal(p.options.yearMin, 1990); assert.equal(p.options.stripDays, 5);
  throwsDp(() => p.setOption("semaines", "peut-être"), /vrai ou faux/); throwsDp(() => p.setOption("couleur-de-fond", "x"), /Option inconnue/); throwsDp(() => p.setOption("jours-bande", "30"), /entre 3 et 14/);
  throwsDp(() => p.setOption("annee-min", "12"), /entre 1000 et 9999/); throwsDp(() => p.setOption("premier-jour", "lundi,mardi"), /un seul jour/); throwsDp(() => p.setOption("accent", "#12"), /Couleur inconnue/);
});

test("revalidation : une date devenue indisponible (limites, jours ou dates désactivés) est effacée, sinon conservée", () => {
  const p = mk(); p.set("2026-12-09"); // mercredi
  p.setLimits("2026-12-01", "2026-12-31"); assert.equal(p.start, "2026-12-09");
  p.setDisabledWeekdays("lundi"); assert.equal(p.start, "2026-12-09");
  p.setDisabledWeekdays("mercredi"); assert.equal(p.start, ""); assert.deepEqual(p.options.disabledWeekdays, [3]);
  p.setDisabledWeekdays("aucun"); p.set("2026-12-10"); p.setDisabledDates("2026-12-10"); assert.equal(p.start, "");
  p.setDisabledDates(""); p.set("2026-12-10"); p.setLimits("2026-12-11", ""); assert.equal(p.start, "");
  const r = mk({ mode: "range" }); r.setRange("2026-12-01", "2026-12-20"); r.setLimits("", "2026-12-15"); assert.equal(r.valueText(), "2026-12-01"); assert.equal(r.state(), "debut"); // seule la fin est retirée
});

// ───────────────────────────── navigation et clavier ─────────────────────────────
test("navigation : mois, années (vue des mois), blocs de 12 ans, bascule jours → mois → années", () => {
  const p = mk(); assert.deepEqual([p.viewY, p.viewM], [2026, 11]);
  p.act("next"); assert.deepEqual([p.viewY, p.viewM], [2026, 12]); p.act("next"); assert.deepEqual([p.viewY, p.viewM], [2027, 1]); p.act("prev"); p.act("prev"); assert.deepEqual([p.viewY, p.viewM], [2026, 11]);
  p.act("title"); assert.equal(p.viewMode, "months"); p.act("next"); assert.equal(p.viewY, 2027); p.act("title"); assert.equal(p.viewMode, "years"); p.act("prev"); assert.equal(p.viewY, 2015);
  p.act("year", "2030"); assert.equal(p.viewMode, "months"); assert.equal(p.viewY, 2030); p.act("month", "3"); assert.deepEqual([p.viewY, p.viewM, p.viewMode], [2030, 3, "days"]);
});
test("clavier : flèches, pages, début/fin de semaine, la vue suit le focus", () => {
  const p = mk(); p.set("2026-12-15");
  assert.equal(p.keyNav("ArrowRight"), true); assert.equal(p.focusIso, "2026-12-16"); p.keyNav("ArrowDown"); assert.equal(p.focusIso, "2026-12-23"); p.keyNav("ArrowUp"); p.keyNav("ArrowLeft"); assert.equal(p.focusIso, "2026-12-15");
  p.keyNav("Home"); assert.equal(p.focusIso, "2026-12-14"); p.keyNav("End"); assert.equal(p.focusIso, "2026-12-20");
  p.keyNav("PageDown"); assert.equal(p.focusIso, "2027-01-20"); assert.deepEqual([p.viewY, p.viewM], [2027, 1]); p.keyNav("PageUp", true); assert.equal(p.focusIso, "2026-01-20");
  assert.equal(p.keyNav("a"), false);
});

// ───────────────────────────── molettes et listes ─────────────────────────────
test("listes : la date reste vide tant que jour, mois et année ne sont pas tous choisis ; jour borné au mois", () => {
  const p = mk({ style: "fields" });
  assert.equal(p.setPart("day", 31), false); assert.equal(p.start, ""); assert.equal(p.setPart("month", 2), false); assert.equal(p.start, "");
  assert.equal(p.setPart("year", 2026), true); assert.equal(p.start, "2026-02-28"); assert.equal(p.parts.d, 28);
  assert.equal(p.setPart("month", 3), true); assert.equal(p.start, "2026-03-28");
  assert.equal(p.setPart("day", 0), true); assert.equal(p.start, ""); assert.equal(p.parts.m, 3);
  assert.equal(p.partDays(), 31); p.setPart("month", 4); assert.equal(p.partDays(), 30);
});
test("molette : la première interaction complète avec aujourd'hui ; pas de débordement hors du mois ni des années", () => {
  const p = mk({ style: "wheel" });
  assert.equal(p.wheelStep("day", 1), true); assert.equal(p.start, "2026-11-23");
  p.wheelStep("month", 1); assert.equal(p.start, "2026-12-23"); p.wheelStep("year", 1); assert.equal(p.start, "2027-12-23");
  p.set("2026-11-30"); for (let i = 0; i < 5; i++) p.wheelStep("day", 1); assert.equal(p.start, "2026-11-30"); // borne du mois
  p.set("2026-01-31"); p.wheelStep("month", 1); assert.equal(p.start, "2026-02-28");
  p.setLimits("2026-11-01", "2026-12-31"); p.set("2026-11-30"); assert.equal(p.wheelStep("day", 1), false); assert.equal(p.start, "2026-11-30"); p.wheelStep("day", 1); // 31 nov. n'existe pas
  p.set("2026-12-30"); p.wheelStep("day", 1); assert.equal(p.start, "2026-12-31"); assert.equal(p.wheelStep("year", 1), false); assert.equal(p.start, "2026-12-31"); // l'année est bornée à la plage autorisée
  const range = p.yearRange(); assert.deepEqual(range, { from: 2026, to: 2026 });
});
test("plage demandée sur un style molette ou listes : traitée comme une date simple", () => {
  const p = mk({ style: "wheel", mode: "range" }); assert.equal(p.isRange, false); p.setPart("day", 5, true); assert.equal(p.end, "");
  p.setStyle("popup"); assert.equal(p.isRange, true);
});

// ───────────────────────────── interactions (act) ─────────────────────────────
test("act : popup ouvre, choisit un jour, se referme ; plage : l'arrivée déclenche un changement, le calendrier reste ouvert jusqu'au départ", () => {
  const p = mk(); let r = p.act("toggle"); assert.equal(p.open, true); assert.equal(r.repaint, true);
  r = p.act("day", "2026-11-30"); assert.equal(r.changed, true); assert.equal(p.open, false); assert.equal(p.start, "2026-11-30");
  const q = mk({ mode: "range" }); q.act("open"); r = q.act("day", "2026-11-03"); assert.equal(r.changed, true); assert.equal(q.state(), "debut"); assert.equal(q.open, true); /* l'arrivée est un changement ; le calendrier reste ouvert */ r = q.act("day", "2026-11-09"); assert.equal(r.changed, true); assert.equal(q.state(), "plage"); assert.equal(q.open, false); assert.equal(q.act("day", "2026-11-09").changed, true); /* nouvelle plage */ 
});
test("act : jour indisponible → message, aucun changement de valeur ; entrée au clavier valide ou signale l'erreur", () => {
  const p = mk(); p.setLimits("2026-11-10", ""); p.set("2026-11-15");
  let r = p.act("day", "2026-11-02"); assert.equal(r.changed, false); assert.equal(p.start, "2026-11-15"); assert.match(p.notice, /Date non disponible/);
  r = p.act("input", "20/11/2026"); assert.equal(r.changed, true); assert.equal(p.start, "2026-11-20"); assert.equal(p.notice, "");
  r = p.act("input", "31/02/2026"); assert.equal(r.changed, false); assert.match(p.notice, /n'est pas une date valide/); assert.equal(p.start, "2026-11-20");
  r = p.act("input", ""); assert.equal(r.changed, true); assert.equal(p.start, "");
  assert.equal(p.act("inconnue").handled, false);
});
test("act : aujourd'hui, effacer, raccourcis simples et de plage", () => {
  const p = mk(); assert.equal(p.act("today").changed, true); assert.equal(p.start, TODAY);
  p.act("shortcut", "tomorrow"); assert.equal(p.start, "2026-11-23"); p.act("shortcut", "week"); assert.equal(p.start, "2026-11-29");
  assert.equal(p.act("clear").changed, true); assert.equal(p.start, "");
  const r = mk({ mode: "range", shortcuts: true }); r.act("shortcut", "last7"); assert.equal(r.valueText(), "2026-11-16 / 2026-11-22"); r.act("shortcut", "thismonth"); assert.equal(r.valueText(), "2026-11-01 / 2026-11-30");
  r.setLimits("2026-11-20", ""); assert.equal(r.valueText(), ""); /* début devenu indisponible : sélection effacée */ assert.equal(r.act("shortcut", "last30").changed, false); assert.equal(r.valueText(), ""); assert.match(r.notice, /non disponible/);
});
test("lecture seule : aucune modification possible, navigation permise", () => {
  const p = mk({ readOnly: true }); p.set("2026-11-10");
  assert.equal(p.act("day", "2026-11-11").handled, false); assert.equal(p.act("toggle").handled, false); assert.equal(p.act("clear").handled, false); assert.equal(p.start, "2026-11-10");
  assert.equal(p.act("next").repaint, true); assert.equal(p.viewM, 12);
});
test("bande : la fenêtre suit la date, défile par pas de n jours, 3 à 14 jours", () => {
  const p = mk({ style: "strip" }); assert.equal(p.stripStart, "2026-11-16");
  p.act("strip-next"); assert.equal(p.stripStart, "2026-11-23"); p.act("strip-prev"); p.act("strip-prev"); assert.equal(p.stripStart, "2026-11-09");
  p.act("day", "2026-11-12"); assert.equal(p.start, "2026-11-12"); assert.equal(p.stripStart, "2026-11-09");
  p.set("2027-03-18"); assert.equal(p.stripStart, "2027-03-15");
  const q = mk({ style: "strip", stripDays: 5 }); assert.equal(q.stripStart, "2026-11-20"); // aujourd'hui au centre
});

// ───────────────────────────── rendu HTML ─────────────────────────────
const buttons = (html: string, cls: string) => (html.match(new RegExp(`<button[^>]*class="[^"]*\\b${cls}\\b`, "g")) ?? []).length;
test("rendu : 5 styles, racine data-dp, accent, densité, un seul point d'entrée clavier dans la grille", () => {
  for (const style of DP_STYLES) {
    const html = R(mk({ style }), "dp9", "Date de départ");
    assert.match(html, new RegExp(`^<div class="dp2 dp2--${style} dp2--normal" data-dp="dp9" style="--dp-accent:#2563eb">`), style);
    assert.match(html, /Date de départ/);
  }
  const grid = R(mk({ style: "inline" }));
  assert.equal(buttons(grid, "dp2-day"), 42); assert.equal((grid.match(/tabindex="0"/g) ?? []).length, 1); assert.match(grid, /role="grid"/); assert.match(grid, /aria-label="Novembre 2026"/);
  assert.match(grid, /aria-current="date"/); assert.match(grid, /<span class="dp2-dow"[^>]*>Lu<\/span>/);
  assert.match(R(mk({ style: "inline", density: "compact" })), /dp2--compact/);
});
test("rendu popup : champ + bouton calendrier ; le calendrier n'existe que lorsqu'il est ouvert", () => {
  const p = mk(); p.set("2026-12-25");
  let html = R(p);
  assert.match(html, /<input class="dp2-input"[^>]*value="25\/12\/2026"/); assert.match(html, /data-dp-act="toggle"/); assert.doesNotMatch(html, /dp2-pop/);
  p.act("toggle"); html = R(p); assert.match(html, /<div class="dp2-pop" role="dialog"/); assert.match(html, /aria-expanded="true"/); assert.match(html, /is-selected/);
  assert.match(R(mk({ readOnly: true })), /readonly/); assert.match(R(mk({ readOnly: true })), /<button[^>]*dp2-iconbtn[^>]*disabled/);
  assert.match(R(mk({ placeholder: "Quand ?" })), /placeholder="Quand \?"/); assert.match(R(mk({ mode: "range" })), /placeholder="Choisir une période"/);
});
test("rendu calendrier : plage (début, fin, jours intermédiaires), semaines ISO, jours désactivés, repères, raccourcis", () => {
  const p = mk({ style: "inline", mode: "range", weekNumbers: true, shortcuts: true }); p.setRange("2026-11-10", "2026-11-14"); p.options.disabledWeekdays = [0]; p.addMark("2026-11-12", "Réunion", "orange");
  const html = R(p);
  assert.equal(buttons(html, "is-start"), 1); assert.equal(buttons(html, "is-end"), 1); assert.equal(buttons(html, "is-inrange"), 3);
  assert.match(html, /dp2-grid--wk/); assert.match(html, /<span class="dp2-wk" role="rowheader">45<\/span>/); assert.match(html, /aria-disabled="true"/);
  assert.match(html, /<i class="dp2-dot" style="background:#ea580c"/); assert.match(html, /title="Réunion"/); assert.match(html, /mardi 10 novembre 2026|jeudi 12 novembre 2026, Réunion/);
  assert.match(html, /data-dp-act="shortcut" data-dp-val="last7"/); assert.match(html, /Du mardi 10 novembre 2026 au samedi 14 novembre 2026/);
  assert.doesNotMatch(html, /data-dp-act="today"/); // pas de bouton « Aujourd'hui » en mode plage
});
test("rendu : vues mois et années, mois hors limites désactivés", () => {
  const p = mk({ style: "inline" }); p.setLimits("2026-03-01", "2026-09-30"); p.act("title");
  let html = R(p); assert.equal(buttons(html, "dp2-cell"), 12); assert.equal((html.match(/aria-disabled="true"/g) ?? []).length, 5); assert.match(html, /data-dp-act="month" data-dp-val="3"/);
  p.act("title"); html = R(p); assert.match(html, /2016 – 2027/); assert.match(html, /data-dp-act="year" data-dp-val="2026"/);
});
test("rendu bande : jours, mois sur le titre, plusieurs mois, repères, bouton aujourd'hui", () => {
  const p = mk({ style: "strip" }); const html = R(p);
  assert.equal(buttons(html, "dp2-sday"), 7); assert.match(html, /Novembre 2026/); assert.match(html, /data-dp-act="strip-prev"/); assert.match(html, /data-dp-act="today"/);
  p.act("strip-next"); assert.match(R(p), /Novembre 2026/); p.act("strip-next"); assert.match(R(p), /Novembre – décembre 2026/); p.stripStart = "2026-12-28"; assert.match(R(p), /Décembre – janvier 2027|Déc\. 2026 – janv\. 2027/);
  assert.equal(buttons(R(mk({ style: "strip", stripDays: 10 })), "dp2-sday"), 10);
});
test("rendu molette : 3 colonnes de 5 éléments, centre = valeur, éléments hors bornes vides, ordre selon la langue", () => {
  const p = mk({ style: "wheel" }); p.set("2026-12-02"); const html = R(p);
  assert.equal((html.match(/data-dp-wheel=/g) ?? []).length, 3); assert.equal(buttons(html, "is-center"), 3); assert.equal((html.match(/dp2-witem--pad/g) ?? []).length, 3); // jour 1 : 1 vide ; mois 12 : 2 vides
  assert.ok(html.indexOf('data-dp-wheel="day"') < html.indexOf('data-dp-wheel="month"'));
  const en = R(mk({ style: "wheel", locale: "en-US" })); assert.ok(en.indexOf('data-dp-wheel="month"') < en.indexOf('data-dp-wheel="day"'));
  assert.match(R(mk({ style: "wheel" })), /is-pending/); assert.doesNotMatch(html, /is-pending/);
  assert.match(html, /role="spinbutton"[^>]*aria-valuenow="2"/);
});
test("rendu listes : trois <select>, option vide libellée, jours du mois, années de la plage, options indisponibles désactivées", () => {
  const p = mk({ style: "fields" }); p.setLimits("2026-06-01", "2028-12-31"); p.setPart("month", 2); p.setPart("year", 2026);
  const html = R(p); assert.equal((html.match(/<select/g) ?? []).length, 3); assert.equal((html.match(/data-dp-part=/g) ?? []).length, 3);
  assert.match(html, /<option value="" selected>Jour<\/option>/); assert.match(html, /<option value="">Mois<\/option>/); assert.match(html, /<option value="2028">2028<\/option>/); assert.doesNotMatch(html, /<option value="2029"/); assert.doesNotMatch(html, /<option value="29"/);
  assert.match(html, /<option value="3" selected>Mars<\/option>|<option value="2" selected>Février<\/option>/);
  assert.match(html, /<option value="1" disabled>/); // janvier 2026 avant le 1er juin
});
test("rendu : tout le texte venant de l'utilisateur est échappé (libellés, repères, titre, valeur)", () => {
  const p = mk({ style: "inline" }); p.addMark("2026-11-10", `<img src=x onerror=alert(1)>"'`, "rouge"); p.options.placeholder = `"><script>alert(1)</script>`;
  const html = R(p, `x"><b>`, `<script>alert(2)</script>`);
  assert.doesNotMatch(html, /<script|<img src=x|<b>/); assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;&quot;&#39;/); assert.match(html, /data-dp="x&quot;&gt;&lt;b&gt;"/);
  const q = mk(); q.options.placeholder = `"><script>alert(1)</script>`; assert.doesNotMatch(R(q), /<script/);
  const evilAccent = mk(); evilAccent.options.accent = `red;background:url(javascript:alert(1))`; assert.match(R(evilAccent), /--dp-accent:#2563eb/);
});
test("rendu : message d'erreur dans une zone d'alerte", () => {
  const p = mk({ style: "inline" }); p.act("input", "n'importe quoi"); assert.match(R(p), /<div class="dp2-notice" role="alert">Date non reconnue/);
});

// ───────────────────────────── répartiteur d'événements ─────────────────────────────
/** Élément factice : attributs + parent ; closest ne comprend que « [attribut] ». */
function el(attrs: Record<string, string>, parent: DpElementLike | null = null, value?: string): DpElementLike {
  const self: DpElementLike = {
    getAttribute: (n) => (n in attrs ? attrs[n] : null),
    closest(sel: string): DpElementLike | null { const name = /^\[([a-z-]+)\]$/.exec(sel)?.[1]; if (!name) throw new Error(`sélecteur non géré : ${sel}`); return name in attrs ? self : parent ? parent.closest(sel) : null; },
    ...(value !== undefined ? { value } : {}),
  };
  return self;
}
test("dpDispatch : clic sur un jour, sur le bouton calendrier, sur le champ (n'ouvre qu'une fois), focus demandé", () => {
  const p = mk();
  let r = dpDispatch(p, "click", el({ "data-dp-act": "open" })); assert.equal(r.repaint, true); assert.equal(p.open, true); assert.equal(r.focus, "[data-dp-input]"); assert.equal(r.preventDefault, false);
  r = dpDispatch(p, "click", el({ "data-dp-act": "open" })); assert.equal(r.handled, false); assert.equal(r.repaint, false);
  r = dpDispatch(p, "click", el({}, el({ "data-dp-act": "day", "data-dp-val": "2026-11-27" }))); assert.equal(r.changed, true); assert.equal(p.start, "2026-11-27"); assert.equal(p.open, false); assert.equal(r.focus, "[data-dp-input]");
  r = dpDispatch(p, "click", el({ "data-dp-act": "toggle" })); assert.equal(p.open, true); assert.equal(r.focus, `[data-dp-day="2026-11-27"]`);
  assert.equal(dpDispatch(p, "click", el({})).handled, false);
});
test("dpDispatch : changement de champ texte et de listes, molette, touches", () => {
  const p = mk({ style: "fields" });
  for (const [part, v] of [["day", "5"], ["month", "3"], ["year", "2027"]] as const) { const r = dpDispatch(p, "change", el({ "data-dp-part": part }, null, v)); assert.equal(r.preventDefault, false); }
  assert.equal(p.start, "2027-03-05");
  const q = mk(); let r = dpDispatch(q, "change", el({ "data-dp-input": "" }, null, "25/12/2026")); assert.equal(r.changed, true); assert.equal(q.start, "2026-12-25");
  r = dpDispatch(q, "keydown", el({ "data-dp-input": "" }, null, "01/01/2027"), { key: "Enter" }); assert.equal(q.start, "2027-01-01"); assert.equal(r.focus, "[data-dp-input]");
  const w = mk({ style: "wheel" });
  r = dpDispatch(w, "wheel", el({ "data-dp-wheel": "month" }), { deltaY: 120 }); assert.equal(r.preventDefault, true); assert.equal(w.start, "2026-12-22"); assert.equal(r.focus, `[data-dp-wheel="month"]`);
  dpDispatch(w, "keydown", el({ "data-dp-wheel": "day" }), { key: "ArrowUp" }); assert.equal(w.start, "2026-12-21");
  assert.equal(dpDispatch(w, "wheel", el({ "data-dp-wheel": "day" }), { deltaY: 0 }).handled, false);
});
test("dpDispatch : clavier dans la grille et Échap ferme le calendrier", () => {
  const p = mk(); p.set("2026-11-10"); p.act("open");
  let r = dpDispatch(p, "keydown", el({ "data-dp-day": "2026-11-10" }), { key: "ArrowRight" }); assert.equal(r.repaint, true); assert.equal(r.focus, `[data-dp-day="2026-11-11"]`); assert.equal(r.preventDefault, true);
  assert.equal(dpDispatch(p, "keydown", el({ "data-dp-day": "2026-11-11" }), { key: "x" }).handled, false);
  r = dpDispatch(p, "keydown", el({ "data-dp-day": "2026-11-11" }), { key: "Escape" }); assert.equal(p.open, false); assert.equal(r.focus, "[data-dp-input]");
  assert.equal(dpDispatch(p, "keydown", el({}), { key: "Escape" }).handled, false);
});
test("dpCloseOpen : ferme les autres calendriers ouverts (clic en dehors)", () => {
  const a = mk(), b = mk(), c = mk(); a.act("open"); b.act("open");
  assert.deepEqual(dpCloseOpen([["a", a], ["b", b], ["c", c]], "a"), ["b"]); assert.equal(a.open, true); assert.equal(b.open, false);
  assert.deepEqual(dpCloseOpen([["a", a]]), ["a"]);
});
test("dpPlacePopover : passe au-dessus s'il manque de place en bas, se décale à droite et à gauche, tient compte du zoom", () => {
  const make = (rect: { left: number; right: number; top: number; bottom: number }, host: { top: number; bottom: number }, scale = 1) => {
    const classes = new Set<string>();
    const w = rect.right - rect.left, h = rect.bottom - rect.top;
    const pop = {
      style: { left: "" }, offsetWidth: w / scale, classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) },
      parentElement: { getBoundingClientRect: () => ({ ...host }) },
      getBoundingClientRect() { const dx = (parseFloat(this.style.left) || 0) * scale, up = classes.has("is-up"); const top = up ? host.top - 6 - h : rect.top, left = rect.left + dx; return { left, right: left + w, top, bottom: top + h, width: w, height: h }; },
    } as unknown as DpPopoverLike & { style: { left: string } };
    return { pop, classes };
  };
  let m = make({ left: 100, right: 420, top: 600, bottom: 940 }, { top: 560, bottom: 596 }); dpPlacePopover(m.pop, 1280, 800); assert.ok(m.classes.has("is-up"));
  m = make({ left: 100, right: 420, top: 100, bottom: 440 }, { top: 60, bottom: 96 }); dpPlacePopover(m.pop, 1280, 800); assert.ok(!m.classes.has("is-up")); assert.equal(m.pop.style.left, "");
  m = make({ left: 1100, right: 1420, top: 100, bottom: 440 }, { top: 60, bottom: 96 }); dpPlacePopover(m.pop, 1280, 800); assert.equal(m.pop.style.left, "-148px");
  m = make({ left: -50, right: 270, top: 100, bottom: 440 }, { top: 60, bottom: 96 }); dpPlacePopover(m.pop, 1280, 800); assert.equal(m.pop.style.left, "58px");
  m = make({ left: 1100, right: 1420, top: 100, bottom: 440 }, { top: 60, bottom: 96 }, 2); dpPlacePopover(m.pop, 1280, 800); assert.equal(m.pop.style.left, "-74px"); // zoom ×2 : le décalage est exprimé dans le repère du composant
});

// ───────────────────────────── construction depuis les propriétés ─────────────────────────────
test("datePickerFromProps : toutes les propriétés du composant, valeurs relatives (aujourd'hui), plage", () => {
  const p = datePickerFromProps({
    dpStyle: "inline", dpMode: "range", dpValue: "aujourd'hui", dpEnd: "+5", dpMin: "2026-01-01", dpMax: "2027-12-31", dpFormat: "JJ/MM/AAAA", dpLocale: "fr-FR", dpFirstDay: 1, dpWeekNumbers: true,
    dpTodayButton: false, dpClearButton: true, dpShortcuts: true, dpPlaceholder: "Séjour", dpAccent: "#059669", dpDensity: "compact", dpDisabledDays: "samedi", dpDisabledDates: "2026-12-25", dpMarks: "2026-12-24|Veille|vert", dpYearMin: 2020, dpYearMax: 2030,
  }, () => TODAY);
  assert.equal(p.notice, ""); assert.equal(p.options.style, "inline"); assert.equal(p.options.mode, "range"); assert.equal(p.options.accent, "#059669"); assert.equal(p.options.density, "compact");
  assert.equal(p.options.disabledWeekdays[0], 6); assert.equal(p.valueText(), "2026-11-22 / 2026-11-27"); assert.equal(p.disabledDates.has("2026-12-25"), true); assert.equal(p.marks.size, 1); assert.deepEqual(p.yearRange(), { from: 2026, to: 2027 });
  // une valeur de départ indisponible est signalée sans planter
  const q = datePickerFromProps({ dpValue: "aujourd'hui", dpDisabledDays: "dimanche" }, () => TODAY);
  assert.match(q.notice, /dimanche/); assert.equal(q.valueText(), "");
});
test("datePickerFromProps : valeur de départ valide en plage, style inconnu → popup, erreurs signalées dans notice", () => {
  const p = datePickerFromProps({ dpStyle: "inline", dpMode: "range", dpValue: "2026-12-01", dpEnd: "2026-12-05" }, () => TODAY);
  assert.equal(p.valueText(), "2026-12-01 / 2026-12-05");
  assert.equal(datePickerFromProps({ dpStyle: "nimporte" }, () => TODAY).options.style, "popup");
  assert.match(datePickerFromProps({ dpValue: "31/02/2026" }, () => TODAY).notice, /n'est pas une date valide/);
  assert.match(datePickerFromProps({ dpLocale: "de-DE" }, () => TODAY).notice, /Langue non prise en charge/);
  assert.match(datePickerFromProps({ dpFormat: "bonjour" }, () => TODAY).notice, /Format de date inconnu/);
  assert.match(datePickerFromProps({ dpMin: "2026-12-31", dpMax: "2026-01-01" }, () => TODAY).notice, /minimale suit/);
  assert.match(datePickerFromProps({ dpDisabledDays: "lunedi" }, () => TODAY).notice, /Jour de la semaine inconnu/);
  assert.equal(datePickerFromProps({ dpStripDays: 99 }, () => TODAY).options.stripDays, 7);
});
test("styles : chaque style rend un composant utilisable de bout en bout (choisir, lire, effacer)", () => {
  for (const style of DP_STYLES as readonly DpStyle[]) {
    const p = mk({ style });
    if (style === "wheel") p.act("wheel", "day:1"); else if (style === "fields") { p.act("part", "day:9"); p.act("part", "month:6"); p.act("part", "year:2027"); } else { if (style === "popup") p.act("open"); p.act("day", "2027-06-09"); }
    if (style === "wheel") assert.equal(p.start, "2026-11-23", style); else assert.equal(p.start, style === "wheel" ? "" : "2027-06-09", style);
    assert.match(R(p), /dp2/); p.act("clear"); assert.equal(p.valueText(), "", style);
  }
});
