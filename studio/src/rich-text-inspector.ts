import { RT_FONTS, applyStyle, normalizeRichText, type RichText, type RtStyle } from "./model/rich-text.ts";

let selection = { id: "", start: 0, end: 0 };

export function mountRichTextInspector(host: HTMLElement, w: { id: string; text: string; richText?: RichText }, onChange: (rt: RichText | undefined) => void, notify: (m: string) => void): void {
  if (!w.text) return;
  if (selection.id !== w.id) selection = { id: w.id, start: 0, end: 0 };
  const box = document.createElement("div");
  box.className = "prop-section";
  const img = w.richText?.image;
  const positions = [["left", "À gauche du texte"], ["right", "À droite du texte"], ["top", "Au-dessus"], ["bottom", "En dessous"], ["behind", "Au milieu, derrière le texte"]];
  box.innerHTML = `<div class="section-label">TEXTE LETTRE PAR LETTRE</div>
    <small class="muted">Sélectionnez une ou plusieurs lettres ci-dessous, puis choisissez un style.</small>
    <textarea data-rt="text" readonly rows="2" style="width:100%"></textarea>
    <div class="prop-grid"><label>Taille<input type="number" data-rt="size" min="6" max="200" placeholder="px"></label>
      <label>Police<select data-rt="font"><option value="">Choisir…</option>${RT_FONTS.map((f) => `<option>${f}</option>`).join("")}</select></label>
      <label>Couleur<input type="color" data-rt="color" value="#d92d20"></label>
      <label>Surlignage<input type="color" data-rt="bg" value="#fde047"></label></div>
    <div><button type="button" data-rt="bold"><b>G</b></button> <button type="button" data-rt="italic"><i>I</i></button> <button type="button" data-rt="underline"><u>S</u></button> <button type="button" data-rt="clear">Effacer le style</button></div>
    <div class="section-label">IMAGE AVEC LE TEXTE</div>
    <label class="btn-file">${img ? "Changer l'image…" : "Choisir une image…"}<input type="file" data-rt="file" accept="image/png,image/jpeg,image/gif,image/webp,image/bmp" hidden></label>
    <label>ou chemin de l'image<input type="text" data-rt="path" placeholder="assets/logo.png" value="${img && !img.src.startsWith("data:") ? img.src.replace(/"/g, "&quot;") : ""}"></label>
    ${img ? `<label>Position<select data-rt="position">${positions.map(([v, l]) => `<option value="${v}" ${v === img.position ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <div class="prop-grid"><label>Largeur (px)<input type="number" data-rt="imgsize" min="8" max="800" value="${img.size}"></label><label>Espace (px)<input type="number" data-rt="gap" min="0" max="80" value="${img.gap}"></label></div>
    <button type="button" data-rt="remove">Retirer l'image</button>` : ""}`;
  host.append(box);
  const area = box.querySelector("textarea")!;
  area.value = w.text;
  area.setSelectionRange(selection.start, selection.end);
  area.addEventListener("select", () => { selection = { id: w.id, start: area.selectionStart, end: area.selectionEnd }; });

  const style = (patch: RtStyle | null) => {
    if (selection.end <= selection.start) { notify("Sélectionnez d'abord des lettres."); return; }
    onChange(applyStyle(w.text, w.richText, selection.start, selection.end, patch));
  };
  const image = (patch: Record<string, unknown> | null) =>
    onChange(normalizeRichText({ base: w.richText?.base ?? w.text, runs: w.richText?.runs ?? [], image: patch && { ...w.richText?.image, ...patch } }));

  box.addEventListener("click", (e) => {
    const action = (e.target as HTMLElement).closest<HTMLElement>("button[data-rt]")?.dataset.rt;
    if (action === "clear") style(null);
    else if (action === "remove") image(null);
    else if (action === "bold" || action === "italic" || action === "underline") {
      // bascule : la première lettre sélectionnée décide
      const on = w.richText?.runs.some((r) => r.start <= selection.start && r.end > selection.start && r[action]);
      style({ [action]: !on });
    }
  });
  box.addEventListener("input", (e) => e.stopPropagation());
  box.addEventListener("change", (e) => {
    e.stopPropagation();
    const t = e.target as HTMLInputElement;
    const key = t.dataset.rt;
    if (key === "size" && t.value) style({ size: Number(t.value) });
    else if (key === "font" && t.value) style({ font: t.value });
    else if (key === "color" || key === "bg") style({ [key]: t.value });
    else if (key === "path" && t.value.trim()) {
      const src = t.value.trim().replace(/\\/g, "/");
      if (normalizeRichText({ base: w.text, image: { src } })) image({ src }); else notify("Chemin attendu : assets/logo.png ou C:\\dossier\\logo.png");
    }
    else if (key === "position") image({ position: t.value });
    else if (key === "imgsize") image({ size: Number(t.value) });
    else if (key === "gap") image({ gap: Number(t.value) });
    else if (key === "file") {
      const file = t.files?.[0];
      if (!file) return;
      if (file.size > 1_000_000) { notify("Image trop lourde (1 Mo maximum)."); return; }
      const reader = new FileReader();
      reader.onload = () => image({ src: String(reader.result) });
      reader.readAsDataURL(file);
    }
  });
}
