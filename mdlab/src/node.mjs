// mdLab — lecture / écriture de fichiers .md sous Node (import séparé : « mdlab/node »). Conserve BOM et fins de ligne.
import { readFile, writeFile, readdir, stat, mkdir } from "node:fs/promises";
import path from "node:path";
import { MdLabError, decodeText, detectEol, encodeText, normalizeNewlines } from "./utils.mjs";
import { parse } from "./parser.mjs";
import { splitFrontMatter, updateFrontMatter } from "./frontmatter.mjs";
import { format } from "./stringify.mjs";

export const MD_EXTENSIONS = [".md", ".markdown", ".mdown", ".mkd", ".mdx"];
export const isMarkdownFile = (p) => MD_EXTENSIONS.includes(path.extname(p).toLowerCase());

/**
 * Lit un fichier Markdown. `text` est normalisé en « \n » ; `eol`, `bom`, `encoding` permettent de réécrire à l'identique.
 * @returns {Promise<{path:string,text:string,eol:string,bom:boolean,encoding:string,frontMatter:object|null,ast:object}>}
 */
export async function readMarkdown(file, { maxBytes = 20 * 1024 * 1024 } = {}) {
  const st = await stat(file);
  if (!st.isFile()) throw new MdLabError(`Pas un fichier : ${file}`, "NOT_FILE");
  if (st.size > maxBytes) throw new MdLabError(`Fichier trop volumineux (${st.size} octets, max ${maxBytes}).`, "TOO_BIG");
  const buf = await readFile(file);
  const { text, encoding, bom } = decodeText(buf);
  const eol = detectEol(text);
  const norm = normalizeNewlines(text);
  return { path: file, text: norm, eol, bom, encoding, frontMatter: splitFrontMatter(norm).data, ast: parse(norm) };
}

/** Écrit un fichier (UTF-8). `eol` : "\n", "\r\n" ou "auto" (défaut "\n"). Crée les dossiers manquants. */
export async function writeMarkdown(file, text, { eol = "\n", bom = false, mkdirs = true } = {}) {
  let out = normalizeNewlines(text);
  if (eol === "\r\n") out = out.replace(/\n/g, "\r\n");
  if (mkdirs) await mkdir(path.dirname(path.resolve(file)), { recursive: true });
  await writeFile(file, encodeText(out, { bom }));
  return { path: file, bytes: Buffer.byteLength(out) + (bom ? 3 : 0) };
}

/** Met en forme un fichier en place. `check: true` ne modifie rien et indique s'il y aurait des changements. */
export async function formatFile(file, options = {}) {
  const { check = false, ...fmt } = options;
  const doc = await readMarkdown(file);
  const next = format(doc.text, fmt);
  const changed = next !== doc.text;
  if (changed && !check) await writeMarkdown(file, next, { eol: doc.eol, bom: doc.bom });
  return { path: file, changed };
}

/** Modifie le front matter d'un fichier (voir updateFrontMatter). */
export async function updateFileFrontMatter(file, patch) {
  const doc = await readMarkdown(file);
  await writeMarkdown(file, updateFrontMatter(doc.text, patch), { eol: doc.eol, bom: doc.bom });
}

/** Liste récursivement les fichiers Markdown d'un dossier (hors node_modules et dossiers cachés). */
export async function findMarkdownFiles(dir) {
  const out = [];
  async function walk(d) {
    for (const e of await readdir(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (isMarkdownFile(p)) out.push(p);
    }
  }
  await walk(dir);
  return out.sort();
}
