import test from "node:test";
import assert from "node:assert/strict";
import { parseComponentScript, runComponentScriptSource, type MessageDialogOptions, type ScriptHost } from "../src/model/component-script.ts";
import { normalizeMessageParentheses, parseMessageArgs } from "../src/model/message-command.ts";

/** Hôte factice avec une fenêtre de dialogue pilotée : `answers` fournit la réponse de chaque fenêtre ouverte. */
function makeHost(answers: { action: "ok" | "cancel"; value?: string }[] = [], withDialog = true) {
  const values = new Map<string, string>([["Nom", ""]]);
  const toasts: { message: string; kind?: string }[] = [];
  const dialogs: MessageDialogOptions[] = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref),
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {},
    notify: (message, kind) => { toasts.push({ message, kind }); },
    open: () => {},
    ...(withDialog ? { dialog: async (o: MessageDialogOptions) => { dialogs.push(o); return answers.shift() ?? { action: "ok" as const }; } } : {}),
  };
  return { host, values, toasts, dialogs };
}
const run = async (source: string, host: ScriptHost) => {
  const r = runComponentScriptSource(source, "click", host);
  if (r.pending) await r.pending;
  return r;
};

test("message simple : syntaxe historique inchangée (bandeau)", async () => {
  const { host, toasts, dialogs } = makeHost();
  await run('quand clic\n  message "Bonjour"\n  message Bonjour tout le monde', host);
  assert.deepEqual(toasts.map((t) => t.message), ["Bonjour", "Bonjour tout le monde"]);
  assert.equal(dialogs.length, 0);
});

test("message.info / succes / avertir / erreur : fenêtre modale par défaut (plus de bandeau)", async () => {
  const { host, toasts, dialogs } = makeHost();
  await run('quand clic\n  message.info "A"\n  message.succes "B"\n  message.avertir "C"\n  message.erreur "D"', host);
  assert.deepEqual(dialogs.map((d) => d.kind), ["info", "success", "warning", "error"]);
  assert.deepEqual(dialogs.map((d) => d.title), ["Information", "Succès", "Avertissement", "Erreur"]);
  assert.equal(toasts.length, 0);
});

test("« bandeau » ramène un message typé au simple bandeau", async () => {
  const { host, toasts, dialogs } = makeHost();
  await run('quand clic\n  message.info "A" bandeau\n  message.succes "B" bandeau\n  message.avertir "C" bandeau\n  message.erreur "D" bandeau', host);
  assert.deepEqual(toasts.map((t) => t.kind), ["info", "success", "warning", "error"]);
  assert.equal(dialogs.length, 0);
});

test("sans fenêtre de dialogue (hôte limité), un message typé retombe sur un bandeau", async () => {
  const { host, toasts } = makeHost([], false);
  await run('quand clic\n  message.erreur "Échec"', host);
  assert.deepEqual(toasts, [{ message: "Échec", kind: "error" }]);
});

test("message.modal « Bienvenue » ouvre une fenêtre de dialogue et le script attend sa fermeture", async () => {
  const { host, toasts, dialogs, values } = makeHost();
  await run('quand clic\n  message.modal "Bienvenue"\n  set "Nom" "après"', host);
  assert.equal(dialogs.length, 1);
  assert.equal(dialogs[0].message, "Bienvenue");
  assert.equal(dialogs[0].kind, "info");
  assert.equal(dialogs[0].title, "Information");
  assert.equal(dialogs[0].cancelLabel, null);
  assert.equal(toasts.length, 0);
  assert.equal(values.get("Nom"), "après");
});

test("un type de bandeau peut être affiché en fenêtre (modal) avec titre et bouton personnalisés", async () => {
  const { host, dialogs } = makeHost();
  await run('quand clic\n  message.avertir "Stock bas" modal titre "Magasin" bouton "Compris"', host);
  assert.deepEqual({ kind: dialogs[0].kind, title: dialogs[0].title, ok: dialogs[0].okLabel, cancel: dialogs[0].cancelLabel }, { kind: "warning", title: "Magasin", ok: "Compris", cancel: null });
});

test("message.confirmer : $reponse vaut oui ou non, utilisable dans une condition", async () => {
  const yes = makeHost([{ action: "ok" }]);
  await run('quand clic\n  message.confirmer "Supprimer ?"\n  si "$reponse" = oui alors set "Nom" "supprimé"', yes.host);
  assert.equal(yes.values.get("$reponse"), "oui");
  assert.equal(yes.values.get("Nom"), "supprimé");
  assert.equal(yes.dialogs[0].okLabel, "Oui");
  assert.equal(yes.dialogs[0].cancelLabel, "Non");

  const no = makeHost([{ action: "cancel" }]);
  await run('quand clic\n  message.confirmer "Supprimer ?"\n  si "$reponse" = oui alors set "Nom" "supprimé"', no.host);
  assert.equal(no.values.get("$reponse"), "non");
  assert.equal(no.values.get("Nom"), "");
});

test("message.confirmer écrit aussi dans une cible, et « oui » se compare à true", async () => {
  const { host, values } = makeHost([{ action: "ok" }]);
  await run('quand clic\n  message.confirmer "Continuer ?" "$ok"\n  si "$ok" = true alors set "Nom" "vrai"', host);
  assert.equal(values.get("$ok"), "oui");
  assert.equal(values.get("Nom"), "vrai");
});

test("message.confirmer … alors … sinon … : branches Oui / Non", async () => {
  const script = 'quand clic\n  message.confirmer "Supprimer ?" danger boutons "Supprimer" "Garder" alors set "Nom" "oui-fait" sinon set "Nom" "non-fait"';
  const a = makeHost([{ action: "ok" }]);
  await run(script, a.host);
  assert.equal(a.values.get("Nom"), "oui-fait");
  assert.deepEqual({ danger: a.dialogs[0].danger, ok: a.dialogs[0].okLabel, cancel: a.dialogs[0].cancelLabel }, { danger: true, ok: "Supprimer", cancel: "Garder" });
  const b = makeHost([{ action: "cancel" }]);
  await run(script, b.host);
  assert.equal(b.values.get("Nom"), "non-fait");
});

test("une branche peut afficher un autre message typé", async () => {
  const { host, toasts } = makeHost([{ action: "cancel" }]);
  await run('quand clic\n  message.confirmer "Quitter ?" alors message.succes "Au revoir" sinon message.info "Annulé" bandeau', host);
  assert.deepEqual(toasts, [{ message: "Annulé", kind: "info" }]);
});

test("message.demander : la saisie va dans $reponse et dans la cible ; annulé = texte vide + branche sinon", async () => {
  const a = makeHost([{ action: "ok", value: "Awa" }]);
  await run('quand clic\n  message.demander "Votre nom ?" "Nom" alors message.succes "Bonjour {Nom}" bandeau', a.host);
  assert.equal(a.values.get("Nom"), "Awa");
  assert.equal(a.values.get("$reponse"), "Awa");
  assert.equal(a.dialogs[0].cancelLabel, "Annuler");
  assert.equal(a.toasts[0].message, "Bonjour Awa");
  const b = makeHost([{ action: "cancel" }]);
  await run('quand clic\n  message.demander "Votre nom ?" "Nom" sinon message.avertir "Saisie annulée" bandeau', b.host);
  assert.equal(b.values.get("Nom"), "");
  assert.equal(b.toasts[0].message, "Saisie annulée");
});

test("le texte accepte {Composant} et {$variable}, et une $variable seule", async () => {
  const { host, dialogs } = makeHost();
  host.set("$prenom", "Awa");
  await run('quand clic\n  message.modal "Bienvenue {$prenom}"\n  message.modal $prenom', host);
  assert.deepEqual(dialogs.map((d) => d.message), ["Bienvenue Awa", "Awa"]);
});

test("forme avec parenthèses : message.confirmer(\"Supprimer ?\", \"$ok\")", async () => {
  assert.equal(normalizeMessageParentheses('message.confirmer("Supprimer, vraiment ?", "$ok")'), 'message.confirmer "Supprimer, vraiment ?" "$ok"');
  const { host, values } = makeHost([{ action: "ok" }]);
  await run('quand clic\n  message.confirmer("Supprimer ?", "$ok")', host);
  assert.equal(values.get("$ok"), "oui");
});

test("message typé dans une condition « si … alors message.avertir … »", async () => {
  const { host, toasts } = makeHost();
  host.set("$stock", "2");
  await run('quand clic\n  si "$stock" < 5 alors message.avertir "Stock bas" bandeau', host);
  assert.deepEqual(toasts, [{ message: "Stock bas", kind: "warning" }]);
});

test("sans fenêtre de dialogue (hôte limité) : confirmer / demander retombent sur confirm / ask, les autres sur un bandeau", async () => {
  const { host, toasts, values } = makeHost([], false);
  host.confirm = async () => true;
  host.ask = async () => "Zoé";
  await run('quand clic\n  message.modal "Hello"\n  message.confirmer "Sûr ?"\n  message.demander "Nom ?" "Nom"', host);
  assert.equal(toasts[0].message, "Hello");
  assert.equal(values.get("$reponse"), "Zoé");
  assert.equal(values.get("Nom"), "Zoé");
});

test("erreurs d'analyse : type inconnu, texte manquant, sinon sans alors, bandeau pour confirmer", () => {
  const msg = (line: string) => parseComponentScript(`quand clic\n  ${line}`).diagnostics[0]?.message ?? "";
  assert.match(msg('message.joyeux "x"'), /Type de message inconnu/);
  assert.match(msg("message.confirmer"), /Texte manquant/);
  assert.match(msg('message.info "x" alors message.info "z" sinon message.info "y"'), /sinon/);
  assert.match(msg('message.info "x" alors detruire "A"'), /inconnue ou interdite/);
  assert.match(msg('message.confirmer "x" bandeau'), /fenêtre/);
  assert.match(msg('message.confirmer "x" titre'), /titre/);
  assert.equal(msg('message.confirmer "x" alors set "A" "1" sinon set "A" "2"'), "");
});

test("alias en anglais : message.warning, message.error, message.confirm, message.ask", () => {
  for (const [alias, kind] of [["warning", "warning"], ["error", "error"], ["confirm", "confirm"], ["ask", "ask"], ["dialog", "info"], ["success", "success"]] as const)
    assert.equal(parseMessageArgs(parseComponentScript(`quand clic\n  message.${alias} "x"`).handlers.click![0].variant!, ["x"], [true]).kind, kind);
});

test("une fonction peut utiliser message.confirmer et appeler une autre fonction dans une branche", async () => {
  const { host, values } = makeHost([{ action: "ok" }]);
  await run('fonction effacer-nom\n  set "Nom" "effacé"\n\nquand clic\n  message.confirmer "Effacer ?" alors effacer-nom', host);
  assert.equal(values.get("Nom"), "effacé");
});

test("un message d'information fermé sans OK (Échap, clic à côté) enchaîne quand même sur « alors »", async () => {
  const { host, values } = makeHost([{ action: "cancel" }]);
  await run('quand clic\n  message.modal "Bienvenue" alors set "Nom" "continué"', host);
  assert.equal(values.get("Nom"), "continué");
});

test("l'exemple 14 (messages typés) s'analyse sans erreur et s'exécute dans le Studio", async () => {
  const { readFileSync } = await import("node:fs");
  const project = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/code-composants/14-messages-types.berkios.json", import.meta.url), "utf8"));
  const widgets = project.interfaces[0].widgets;
  const scripts = new Map<string, string>(widgets.filter((w: any) => w.script).map((w: any) => [w.id, w.script.source]));
  for (const [id, source] of scripts) assert.deepEqual(parseComponentScript(source).diagnostics, [], `script « ${id} »`);
  const ctx = (answers: { action: "ok" | "cancel"; value?: string }[]) => {
    const h = makeHost(answers);
    h.values.set("Nom", "Awa"); h.values.set("Stock", "2");
    return h;
  };
  const welcome = ctx([{ action: "ok" }, { action: "ok" }]);
  await run(scripts.get("welcome")!.replace("quand chargement", "quand clic").split("\n\nquand clic")[0], welcome.host);
  assert.equal(welcome.dialogs[0].title, "Bienvenue");
  const low = ctx([{ action: "ok" }]);
  await run(scripts.get("check")!, low.host);
  assert.equal(low.dialogs[0].kind, "warning");
  assert.equal(low.dialogs[0].message, "Stock bas : 2 restant(s)");
  const plenty = ctx([]); plenty.values.set("Stock", "9");
  await run(scripts.get("check")!, plenty.host);
  assert.deepEqual(plenty.dialogs.map((d) => [d.kind, d.message]), [["success", "Stock suffisant"]]);
  const remove = ctx([{ action: "ok" }]);
  await run(scripts.get("remove")!, remove.host);
  assert.equal(remove.values.get("Nom"), "");
  assert.equal(remove.dialogs.at(-1)?.message, "Nom vidé");
  const keep = ctx([{ action: "cancel" }]);
  await run(scripts.get("remove")!, keep.host);
  assert.equal(keep.values.get("Nom"), "Awa");
  assert.equal(keep.dialogs.at(-1)?.message, "Suppression annulée");
  const ask = ctx([{ action: "ok", value: "Zoé" }]);
  await run(scripts.get("ask")!, ask.host);
  assert.equal(ask.values.get("Nom"), "Zoé");
  assert.equal(ask.dialogs.at(-1)?.message, "Bonjour Zoé");
});
