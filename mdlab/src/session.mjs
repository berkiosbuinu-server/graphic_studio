// mdLab — session à état : un document Markdown construit par actions nommées (fr/en), à la manière de PdfSession.
// Prévue pour une commande native `md <action> …` de BERKIOS CODE (non branchée ici : voir docs/mdlab.md).
import { MdLabError } from "./utils.mjs";
import { MdBuilder } from "./builder.mjs";
import { format } from "./stringify.mjs";
import { parse } from "./parser.mjs";
import { toHtml } from "./html.mjs";
import { htmlDocument } from "./css.mjs";
import { stats, toggleTask, toc as makeToc, lint } from "./tools.mjs";
import { splitFrontMatter } from "./frontmatter.mjs";

const splitList = (v) => String(v ?? "").split(/;|\n/).map((s) => s.trim()).filter((s) => s !== "");
const splitTable = (v) => String(v ?? "").split(/\||\n/).filter((r) => r.trim() !== "").map((r) => r.split(";").map((c) => c.trim()));
const truthy = (v) => /^(1|oui|vrai|true|yes|o|y)$/i.test(String(v ?? "").trim());

/** Noms d'actions (français → anglais). */
export const MD_ACTIONS = {
  nouveau: "new", titre: "title", section: "section", "sous-section": "subsection", texte: "text", citation: "quote", alerte: "alert",
  puces: "bullets", numerotee: "numbered", taches: "tasks", tableau: "table", code: "code", image: "image", ligne: "rule", sommaire: "toc",
  "front-matter": "frontmatter", html: "html", brut: "raw", note: "footnote",
  generer: "generate", formater: "format", apercu: "preview", page: "page", statistiques: "stats", controler: "lint", cocher: "toggle",
};
const ALIAS = {};
for (const [fr, en] of Object.entries(MD_ACTIONS)) { ALIAS[fr] = fr; ALIAS[en] = fr; }

export class MdSession {
  constructor() { this.reset(); }

  reset(title) {
    this.builder = new MdBuilder();
    this.title = title || "";
    if (title) this.builder.h1(title);
    return this;
  }

  /** Exécute une action. Renvoie du texte pour les actions qui produisent une valeur (generer, apercu, statistiques…). */
  run(action, ...args) {
    const a = ALIAS[String(action).toLowerCase()];
    if (!a) throw new MdLabError(`Action inconnue : « ${action} ».`, "BAD_ACTION");
    const b = this.builder;
    switch (a) {
      case "nouveau": this.reset(args[0]); return "";
      case "titre": b.h1(args[0] ?? ""); return "";
      case "section": b.h2(args[0] ?? ""); return "";
      case "sous-section": b.h3(args[0] ?? ""); return "";
      case "texte": args[1] !== undefined && truthy(args[1]) ? b.text(args[0] ?? "") : b.p(args[0] ?? ""); return "";
      case "citation": b.quote(args[0] ?? ""); return "";
      case "alerte": b.alert(args[0] || "note", args[1] ?? ""); return "";
      case "puces": b.ul(splitList(args[0])); return "";
      case "numerotee": b.ol(splitList(args[0]), Number(args[1]) || 1); return "";
      case "taches": b.tasks(splitList(args[0])); return "";
      case "tableau": {
        const rows = splitTable(args[0]);
        if (!rows.length) throw new MdLabError("Tableau vide.", "BAD_ARG");
        b.table(rows[0], rows.slice(1), { align: splitList(args[1]).map((x) => ({ g: "left", gauche: "left", left: "left", d: "right", droite: "right", right: "right", c: "center", centre: "center", center: "center" }[x.toLowerCase()])) });
        return "";
      }
      case "code": b.code(args[1] || "", String(args[0] ?? "").replace(/\\n/g, "\n")); return "";
      case "image": b.image(args[1] ?? "", args[0] ?? "", args[2]); return "";
      case "ligne": b.hr(); return "";
      case "sommaire": b.toc({ min: Number(args[0]) || 1, max: Number(args[1]) || 3 }); return "";
      case "front-matter": {
        let data;
        try { data = typeof args[0] === "string" ? JSON.parse(args[0]) : args[0]; } catch { throw new MdLabError("Front matter : JSON attendu (ex. {\"title\":\"Mon titre\"}).", "BAD_ARG"); }
        b.frontMatter(data);
        return "";
      }
      case "html": b.html(args[0] ?? ""); return "";
      case "brut": b.raw(args[0] ?? ""); return "";
      case "note": b.footnote(args[0] ?? "1", args[1] ?? ""); return "";
      case "generer": return b.toString();
      case "apercu": return b.toHtml({ highlight: true });
      case "page": return htmlDocument(b.toAst(), { title: args[0] || this.title || undefined });
      case "formater": return format(String(args[0] ?? ""));
      case "statistiques": return JSON.stringify(stats(String(args[0] ?? b.toString())));
      case "controler": return lint(String(args[0] ?? b.toString())).map((i) => `${i.line ? "l." + i.line + " " : ""}${i.message}`).join("\n");
      case "cocher": return toggleTask(String(args[0] ?? ""), Number(args[1]) || 0);
      default: throw new MdLabError(`Action non gérée : ${a}`, "BAD_ACTION");
    }
  }

  /** Raccourcis. */
  toString() { return this.builder.toString(); }
  toHtml(o) { return this.builder.toHtml(o); }
  toc(o) { return makeToc(this.builder.toAst(), o); }
}

/** Convertit du Markdown en HTML (raccourci : analyse + rendu). */
export function markdownToHtml(markdown, options) {
  return toHtml(parse(markdown), options);
}

/** Lit un document : { text, ast, frontMatter, body }. */
export function readDocument(markdown) {
  const fm = splitFrontMatter(markdown);
  return { text: String(markdown), ast: parse(markdown), frontMatter: fm.data, body: fm.body };
}
