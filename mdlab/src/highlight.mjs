// mdLab — coloration syntaxique légère (sans dépendance) pour les blocs de code. Sortie : <span class="md-tok-…">.
import { escapeHtml } from "./utils.mjs";

const KW_C = "abstract as async await break case catch class const continue debugger default delete do else enum export extends false final finally for from function get if implements import in instanceof interface let match mod mut namespace new null of override package private protected pub public readonly return self set static struct super switch this throw trait true try type typeof undefined unsafe use var void volatile while with yield fn func go defer chan select range impl where val fun when object data lateinit suspend init int long short byte char float double boolean string bool void unsigned signed auto extern inline sizeof typedef union template typename using virtual dynamic late required";
const KW_PY = "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield self print";
const KW_SH = "if then else elif fi for while do done case esac function in return exit local export echo cd ls cat grep sed awk git npm node sudo apt pip source set unset read test";
const KW_SQL = "select from where insert into values update set delete create table drop alter add column index primary key foreign references join inner left right outer on group by order having limit offset as and or not null is in like between distinct union all case when then else end count sum avg min max default unique constraint view";
const KW_RUBY = "def end class module if elsif else unless while until for in do begin rescue ensure return yield require include extend attr_accessor self nil true false and or not then case when puts";

const FAMILIES = {
  c: { kw: KW_C, line: "//", block: ["/*", "*/"], strings: "\"'`" },
  py: { kw: KW_PY, line: "#", block: null, strings: "\"'" },
  sh: { kw: KW_SH, line: "#", block: null, strings: "\"'" },
  sql: { kw: KW_SQL, line: "--", block: ["/*", "*/"], strings: "\"'", ci: true },
  ruby: { kw: KW_RUBY, line: "#", block: null, strings: "\"'" },
  yaml: { kw: "true false null yes no", line: "#", block: null, strings: "\"'" },
  json: { kw: "true false null", line: null, block: null, strings: '"' },
  css: { kw: "important", line: null, block: ["/*", "*/"], strings: "\"'" },
};

const ALIASES = {
  js: "c", javascript: "c", jsx: "c", ts: "c", typescript: "c", tsx: "c", mjs: "c", cjs: "c", java: "c", c: "c", cpp: "c", "c++": "c", h: "c", cs: "c", csharp: "c",
  go: "c", golang: "c", rust: "c", rs: "c", kotlin: "c", kt: "c", swift: "c", dart: "c", php: "c", scala: "c",
  py: "py", python: "py", toml: "py", ini: "py", r: "py",
  sh: "sh", bash: "sh", shell: "sh", zsh: "sh", console: "sh", powershell: "sh", ps1: "sh", bat: "sh",
  sql: "sql", ruby: "ruby", rb: "ruby", yaml: "yaml", yml: "yaml", json: "json", jsonc: "json", css: "css", scss: "css", less: "css",
};

const kwCache = new Map();
function kwSet(fam) {
  if (!kwCache.has(fam)) kwCache.set(fam, new Set((FAMILIES[fam].ci ? FAMILIES[fam].kw.toUpperCase() : FAMILIES[fam].kw).split(" ")));
  return kwCache.get(fam);
}

const span = (cls, t) => `<span class="md-tok-${cls}">${escapeHtml(t)}</span>`;

function highlightMarkup(code) {
  const re = /(<!--[\s\S]*?-->)|(<\/?[A-Za-z][\w:-]*)|(\s[\w:@.-]+)(?==)|("[^"]*"|'[^']*')|(\/?>)/g;
  let out = "", last = 0, m;
  while ((m = re.exec(code))) {
    out += escapeHtml(code.slice(last, m.index));
    out += m[1] ? span("c", m[1]) : m[2] ? span("t", m[2]) : m[3] ? span("a", m[3]) : m[4] ? span("s", m[4]) : span("t", m[5]);
    last = m.index + m[0].length;
  }
  return out + escapeHtml(code.slice(last));
}

function highlightDiff(code) {
  return code.split("\n").map((l) => (l.startsWith("+") && !l.startsWith("+++") ? span("add", l) : l.startsWith("-") && !l.startsWith("---") ? span("del", l) : l.startsWith("@@") ? span("t", l) : escapeHtml(l))).join("\n");
}

/** Langages reconnus (noms et alias). */
export const HIGHLIGHT_LANGUAGES = [...Object.keys(ALIASES), "html", "xml", "svg", "diff"];

/** Colore un extrait de code ; renvoie du HTML (texte échappé). Langage inconnu → simple échappement. */
export function highlightCode(code, lang) {
  const l = String(lang || "").toLowerCase();
  if (l === "html" || l === "xml" || l === "svg" || l === "vue") return highlightMarkup(code);
  if (l === "diff" || l === "patch") return highlightDiff(code);
  const fam = ALIASES[l];
  if (!fam) return escapeHtml(code);
  const f = FAMILIES[fam];
  const kws = kwSet(fam);
  const parts = [];
  if (f.block) parts.push(`(${f.block[0].replace(/[*/]/g, "\\$&")}[\\s\\S]*?(?:${f.block[1].replace(/[*/]/g, "\\$&")}|$))`); else parts.push("([^\\s\\S])");
  if (f.line) parts.push(`(${f.line.replace(/[*/]/g, "\\$&")}[^\\n]*)`); else parts.push("([^\\s\\S])");
  parts.push(`(${[...f.strings].map((q) => `${q}(?:\\\\[\\s\\S]|[^${q === "\\" ? "\\\\" : q}\\\\${q === "`" ? "" : "\\n"}])*(?:${q}|$)`).join("|")})`);
  parts.push("(\\b\\d[\\d_]*(?:\\.\\d+)?(?:[eE][-+]?\\d+)?\\b|\\b0x[0-9a-fA-F]+\\b)");
  parts.push("([A-Za-z_$][\\w$]*)");
  const re = new RegExp(parts.join("|"), "g");
  let out = "", last = 0, m;
  while ((m = re.exec(code))) {
    if (m[0] === "") { re.lastIndex++; continue; }
    out += escapeHtml(code.slice(last, m.index));
    if (m[1]) out += span("c", m[1]);
    else if (m[2]) out += span("c", m[2]);
    else if (m[3]) out += span("s", m[3]);
    else if (m[4]) out += span("n", m[4]);
    else if (m[5]) out += kws.has(f.ci ? m[5].toUpperCase() : m[5]) ? span("k", m[5]) : escapeHtml(m[5]);
    last = m.index + m[0].length;
  }
  return out + escapeHtml(code.slice(last));
}
