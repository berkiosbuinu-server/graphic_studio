// pdfLab — sorties navigateur : aperçu (Blob / URL), téléchargement, impression, nouvel onglet. Sans effet de bord au chargement.
import { base64Encode, PdfLabError } from "./utils.mjs";
import { imageFromRGBA } from "./images.mjs";

export function pdfToBlob(bytes) { return new Blob([bytes], { type: "application/pdf" }); }
export function pdfToDataUri(bytes) { return "data:application/pdf;base64," + base64Encode(bytes); }
/** URL d'objet pour un <iframe>, <embed> ou <a>. Penser à URL.revokeObjectURL(url) ensuite. */
export function pdfToObjectUrl(bytes) { return URL.createObjectURL(pdfToBlob(bytes)); }

const safeName = (name) => { const n = String(name || "document.pdf").replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_").trim() || "document.pdf"; return /\.pdf$/i.test(n) ? n : n + ".pdf"; };
export { safeName as pdfFileName };

/** Télécharge le PDF (« Enregistrer sous »). */
export function downloadPdf(bytes, filename = "document.pdf") {
  if (typeof document === "undefined") throw new PdfLabError("download() nécessite un navigateur ; en Node utilisez saveFile().");
  const url = pdfToObjectUrl(bytes), a = document.createElement("a");
  a.href = url; a.download = safeName(filename); a.rel = "noopener"; a.style.display = "none";
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
  return safeName(filename);
}

/**
 * Partage le PDF avec la feuille de partage du système (Web Share API, fichiers) ; sans elle, retombe sur le téléchargement.
 * Retourne true si la feuille de partage a été ouverte.
 */
export async function sharePdf(bytes, filename = "document.pdf") {
  const name = safeName(filename);
  try {
    if (typeof navigator !== "undefined" && typeof File !== "undefined" && navigator.canShare && navigator.share) {
      const file = new File([bytes], name, { type: "application/pdf" });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; }
    }
  } catch (e) { if (e && e.name === "AbortError") return true; /* partage refusé : téléchargement */ }
  downloadPdf(bytes, name);
  return false;
}

/** Ouvre le PDF dans un nouvel onglet. */
export function openPdf(bytes) {
  if (typeof window === "undefined") throw new PdfLabError("open() nécessite un navigateur.");
  const url = pdfToObjectUrl(bytes);
  const w = window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return w;
}

/**
 * Imprime le PDF : l'insère dans un iframe caché puis appelle print() (la boîte d'impression du navigateur s'ouvre).
 * Si le navigateur ne sait pas afficher les PDF dans un iframe (certains mobiles), le PDF s'ouvre dans un onglet.
 */
export function printPdf(bytes) {
  if (typeof document === "undefined") throw new PdfLabError("print() nécessite un navigateur.");
  return new Promise((resolve) => {
    const url = pdfToObjectUrl(bytes), frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none";
    frame.setAttribute("aria-hidden", "true");
    let done = false;
    const cleanup = () => setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60000);
    const fire = () => {
      if (done) return; done = true;
      try { frame.contentWindow.focus(); frame.contentWindow.print(); resolve(true); }
      catch { window.open(url, "_blank"); resolve(false); }
      cleanup();
    };
    frame.onload = () => setTimeout(fire, 350);
    frame.src = url;
    document.body.appendChild(frame);
    setTimeout(fire, 4000);
  });
}

/** Rasterise une image (WebP, GIF, SVG, JPEG, PNG…) via un <canvas> et renvoie une PdfImage. Navigateur uniquement. */
export async function loadImageAsync(src) {
  const blob = typeof src === "string" ? await (await fetch(src)).blob() : src instanceof Blob ? src : pdfToBlob(src);
  const bmp = await createImageBitmap(blob);
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext("2d"); g.drawImage(bmp, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  return imageFromRGBA(c.width, c.height, data.data);
}
