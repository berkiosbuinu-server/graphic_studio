/**
 * Impression et export PDF d'une feuille (facture…) depuis le Studio.
 *
 * Avant : `window.print()` imprimait toute la fenêtre (ruban, panneaux, aperçu décalé, bouton « Berkios AI »).
 * Maintenant : seule l'interface de la feuille active (#canvas) est imprimée, mise à l'échelle sur la page ;
 * le nom de fichier proposé pour le PDF est celui demandé par le code (ex. « Facture N°5 »).
 */
export interface PrintJobLike { sheetName?: string; area?: string; orientation?: string; fileName?: string }

const PRINT_STYLE_ID = "bk-print-style";
const PRINTING_CLASS = "bk-printing";
// A4 à 96 dpi, marges de 10 mm retirées : 794 × 1123 px de page, soit environ 718 × 1047 px imprimables.
const PAGE = { portrait: { w: 718, h: 1047 }, landscape: { w: 1047, h: 718 } };

const PRINT_CSS = `
@media print {
  html.${PRINTING_CLASS}, html.${PRINTING_CLASS} body { background: #fff !important; overflow: visible !important; height: auto !important; }
  html.${PRINTING_CLASS} body * { visibility: hidden !important; }
  html.${PRINTING_CLASS} #canvas, html.${PRINTING_CLASS} #canvas * { visibility: visible !important; }
  html.${PRINTING_CLASS} #canvas { position: absolute !important; left: 0 !important; top: 0 !important; transform-origin: top left !important; box-shadow: none !important; margin: 0 !important; }
  html.${PRINTING_CLASS} #canvas input, html.${PRINTING_CLASS} #canvas select, html.${PRINTING_CLASS} #canvas textarea { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html.${PRINTING_CLASS} #ov-layer { display: none !important; }
  /* Jamais à l'impression : l'assistant flottant et ses panneaux. */
  #berkios-ai-studio-launch, #berkios-ai-studio { display: none !important; }
}`;

function ensureStyle(orientation: "portrait" | "landscape"): HTMLStyleElement {
  let el = document.getElementById(PRINT_STYLE_ID) as HTMLStyleElement | null;
  if (!el) { el = document.createElement("style"); el.id = PRINT_STYLE_ID; document.head.append(el); }
  el.textContent = `${PRINT_CSS}\n@page { size: A4 ${orientation}; margin: 10mm; }`;
  return el;
}

/** Imprime (ou « Enregistrer au format PDF » dans la boîte d'impression) uniquement l'interface de la feuille active. */
export function printSheetJob(job: PrintJobLike = {}): void {
  const canvas = document.getElementById("canvas") as HTMLElement | null;
  if (!canvas) { window.print(); return; }
  const orientation: "portrait" | "landscape" = String(job.orientation ?? "").toLowerCase() === "landscape" ? "landscape" : "portrait";
  const style = ensureStyle(orientation);
  const page = PAGE[orientation];
  const width = parseFloat(canvas.style.width) || canvas.offsetWidth || page.w;
  const height = parseFloat(canvas.style.height) || canvas.offsetHeight || page.h;
  const savedTransform = canvas.style.transform;
  const previousTitle = document.title;
  const root = document.documentElement;
  const restore = () => {
    root.classList.remove(PRINTING_CLASS);
    canvas.style.transform = savedTransform;
    document.title = previousTitle;
    style.remove();
    window.removeEventListener("afterprint", restore);
  };
  // Mise à l'échelle : la facture tient sur une page, jamais agrandie au-delà de sa taille réelle.
  const scale = Math.min(1, page.w / width, page.h / height);
  canvas.style.transform = `scale(${scale})`;
  const name = String(job.fileName ?? "").replace(/\.pdf$/i, "").trim();
  if (name) document.title = name;            // nom proposé par le navigateur pour le PDF
  root.classList.add(PRINTING_CLASS);
  window.addEventListener("afterprint", restore);
  // Laisse le navigateur appliquer la mise en page avant d'ouvrir la boîte d'impression.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    try { window.print(); } finally { if (!("onafterprint" in window)) restore(); }
  }));
}
