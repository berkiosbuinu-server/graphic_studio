// mdLab — aides navigateur : lecture de fichiers (File API), enregistrement, impression, ouverture. Sans effet hors navigateur.
import { MdLabError, decodeText, encodeText } from "./utils.mjs";

/** Lit un `File`/`Blob` en texte (détection BOM / UTF-8 / windows-1252). */
export async function readFileAsText(file) {
  if (!file || typeof file.arrayBuffer !== "function") throw new MdLabError("Fichier attendu (File ou Blob).", "BAD_INPUT");
  const { text, encoding, bom } = decodeText(new Uint8Array(await file.arrayBuffer()));
  return { text, encoding, bom, name: file.name || "", size: file.size, lastModified: file.lastModified };
}

/** Nom de fichier sûr (`.md` ajouté si absent). */
export function mdFileName(name, ext = ".md") {
  const base = String(name || "document").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").trim() || "document";
  return /\.[A-Za-z0-9]{1,8}$/.test(base) ? base : base + ext;
}

function needDom() {
  if (typeof document === "undefined") throw new MdLabError("Cette fonction nécessite un navigateur.", "NO_DOM");
}

/** Télécharge un texte comme fichier. */
export function downloadText(text, filename = "document.md", mime = "text/markdown;charset=utf-8", { bom = false } = {}) {
  needDom();
  const blob = new Blob([encodeText(text, { bom })], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = mdFileName(filename, mime.startsWith("text/html") ? ".html" : ".md");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export const downloadMarkdown = (text, filename) => downloadText(text, filename || "document.md");
export const downloadHtml = (html, filename) => downloadText(html, filename || "document.html", "text/html;charset=utf-8");

/** Ouvre une page HTML dans un nouvel onglet. */
export function openHtml(html) {
  needDom();
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const w = window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return w;
}

/** Imprime une page HTML complète via un cadre invisible. */
export function printHtml(html) {
  needDom();
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = () => {
    try { f.contentWindow.focus(); f.contentWindow.print(); } finally { setTimeout(() => f.remove(), 2000); }
  };
}

/** Copie un texte dans le presse-papiers (renvoie true si réussi). */
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
