// Gabarits de démarrage (BERKIOS CODE et BERKIOS Core, dans les 4 langues de syntaxe) et création des fichiers d'un nouveau projet.
import { getLexicon, printAst } from "./compiler.js";
import { MANIFEST_FILE, defaultEntry, defaultManifest, normalizeManifest, readmeText, stringifyManifest } from "./project.js";

// Textes du gabarit BERKIOS CODE : nom de l'application, commande, description, argument, option, salutation.
const CODE_TEXTS = {
  fr: { app: "Mon outil", cmd: "saluer", desc: "Dit bonjour", arg: "nom", opt: "répétitions", hello: "Bonjour " },
  en: { app: "My tool", cmd: "greet", desc: "Says hello", arg: "name", opt: "count", hello: "Hello " },
  es: { app: "Mi herramienta", cmd: "saludar", desc: "Dice hola", arg: "nombre", opt: "repeticiones", hello: "Hola" },
  sw: { app: "Zana yangu", cmd: "salimia", desc: "Anasalimia", arg: "jina", opt: "marudio", hello: "Habari" },
};

/** Source d'une application en ligne de commande BERKIOS CODE. Les lexiques es/sw (préversion) n'ont pas encore l'opérateur de concaténation : deux `afficher`. */
export function codeTemplate(language = "fr", appName) {
  const lex = getLexicon(language) ?? getLexicon("fr");
  const t = CODE_TEXTS[lex.code] ?? CODE_TEXTS.fr;
  const concat = lex.code === "fr" || lex.code === "en";
  const body = concat
    ? [{ k: "print", e: { k: "cat", parts: [{ k: "str", v: t.hello }, { k: "ref", name: t.arg }] } }]
    : [{ k: "print", e: { k: "str", v: t.hello } }, { k: "print", e: { k: "ref", name: t.arg } }];
  const ast = {
    language: lex.code,
    applications: [{ name: appName || t.app, version: "1.0", appType: "TYPE_COMMAND", author: "", description: "", platforms: null, edition: "pro" }],
    models: [], interfaces: [],
    commands: [{
      name: t.cmd, description: t.desc,
      params: [{ kind: "argument", name: t.arg, type: "T_TEXT", required: true }, { kind: "option", name: t.opt, type: "T_INT", default: 1 }],
      action: [{ k: "repeat", n: { k: "ref", name: t.opt }, body }],
    }],
  };
  return printAst(ast, lex);
}

const q = (s) => JSON.stringify(String(s));
// Mots-clés BERKIOS Core par langue : module, fonction, soit, retourner, afficher, si, sinon, pour, dans, essayer, capturer, lever, principal.
const CORE_WORDS = {
  fr: { module: "module", fn: "fonction", let: "soit", ret: "retourner", print: "afficher", if: "si", else: "sinon", for: "pour", in: "dans", try: "essayer", catch: "capturer", raise: "lever", main: "principal" },
  en: { module: "module", fn: "fn", let: "let", ret: "return", print: "print", if: "if", else: "else", for: "for", in: "in", try: "try", catch: "catch", raise: "raise", main: "main" },
  es: { module: "modulo", fn: "funcion", let: "sea", ret: "retornar", print: "mostrar", if: "si", else: "sino", for: "para", in: "en", try: "intentar", catch: "capturar", raise: "lanzar", main: "principal" },
  sw: { module: "moduli", fn: "kazi", let: "acha", ret: "rudisha", print: "onyesha", if: "ikiwa", else: "vinginevyo", for: "kwa", in: "ndani", try: "jaribu", catch: "kamata", raise: "inua", main: "kuu" },
};
const CORE_NAMES = {
  fr: { module: "Mon outil", greet: "saluer", who: "nom", msg: "message", names: "noms", one: "personne", hello: "Bonjour ", bad: "Nom vide", failed: "Échec : " },
  en: { module: "My tool", greet: "greet", who: "name", msg: "message", names: "names", one: "person", hello: "Hello ", bad: "Empty name", failed: "Failed: " },
  es: { module: "Mi herramienta", greet: "saludar", who: "nombre", msg: "mensaje", names: "nombres", one: "persona", hello: "Hola ", bad: "Nombre vacio", failed: "Fallo: " },
  sw: { module: "Zana yangu", greet: "salimia", who: "jina", msg: "ujumbe", names: "majina", one: "mtu", hello: "Habari ", bad: "Jina tupu", failed: "Imeshindwa: " },
};

/** Source d'un programme BERKIOS Core : fonction typée, liste, boucle, condition, gestion d'erreur. */
export function coreTemplate(language = "fr", appName) {
  const w = CORE_WORDS[language] ?? CORE_WORDS.fr, n = CORE_NAMES[language] ?? CORE_NAMES.fr;
  return [
    `${w.module} ${q(appName || n.module)}`,
    ``,
    `${w.fn} ${n.greet}(${n.who}: Text) -> Text`,
    `  ${w.if} len(${n.who}) == 0`,
    `    ${w.raise} ${q(n.bad)}`,
    `  ${w.let} ${n.msg}: Text = ${q(n.hello)} + ${n.who}`,
    `  ${w.ret} ${n.msg}`,
    ``,
    `${w.fn} ${w.main}() -> Int`,
    `  ${w.let} ${n.names}: List<Text> = ["Ana", "Ben"]`,
    `  ${w.for} ${n.one} ${w.in} ${n.names}`,
    `    ${w.print} ${n.greet}(${n.one})`,
    `  ${w.try}`,
    `    ${w.print} ${n.greet}("")`,
    `  ${w.catch} problem`,
    `    ${w.print} ${q(n.failed)} + problem`,
    `  ${w.ret} 0`,
    ``,
  ].join("\n");
}

export const starterSource = (engine, language, appName) => (engine === "core" ? coreTemplate(language, appName) : codeTemplate(language, appName));

/**
 * Fichiers d'un nouveau projet : { chemin relatif → contenu }.
 * Retourne aussi le manifeste normalisé pour que l'appelant n'ait pas à relire le JSON.
 */
export function createProjectFiles({ name = "Mon outil", engine = "code", language = "fr", version = "1.0.0", author = "", description = "" } = {}) {
  const { manifest } = normalizeManifest(defaultManifest({ name, engine, language, version, author, description }));
  const files = {
    [MANIFEST_FILE]: stringifyManifest(manifest),
    [defaultEntry(manifest.editor.engine)]: starterSource(manifest.editor.engine, manifest.language, manifest.name),
    "README.md": readmeText({ name: manifest.name, engine: manifest.editor.engine, language: manifest.language }),
  };
  return { files, manifest };
}
