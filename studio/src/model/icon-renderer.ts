import type { IconRecord } from "./icon-types.ts";

export interface IconRenderDescriptor {
  mode: "text" | "font" | "svg" | "placeholder";
  text?: string;
  fontFamily?: string;
  codepoint?: number;
  asset?: string;
  className: string;
  accessibleLabel: string;
}

/**
 * Décrit le rendu sans supposer que les nombres du catalogue Flet sont des codepoints Unicode.
 * Les polices réelles doivent être enregistrées dans le CSS et les codepoints vérifiés avant
 * de sélectionner le mode "font".
 */
export function describeIconRender(icon: IconRecord, fontFamilies: ReadonlySet<string> = new Set()): IconRenderDescriptor {
  if (icon.asset && icon.asset.toLowerCase().endsWith(".svg")) {
    return { mode: "svg", asset: icon.asset, className: "berkios-icon-render berkios-icon-svg", accessibleLabel: icon.label };
  }
  if (icon.glyphName && icon.unicodeCodepoint !== undefined && icon.family !== "berkios") {
    const fontFamily = icon.family === "material" ? "BerkiosMaterialIcons" : "BerkiosCupertinoIcons";
    if (fontFamilies.has(fontFamily)) {
      return { mode: "font", fontFamily, codepoint: icon.unicodeCodepoint, className: `berkios-icon-render ${icon.family}-icon`, accessibleLabel: icon.label };
    }
  }
  if (icon.glyph) return { mode: "text", text: icon.glyph, className: "berkios-icon-render berkios-icon-text", accessibleLabel: icon.label };
  return { mode: "placeholder", text: icon.family === "cupertino" ? "C" : "M", className: `berkios-icon-render berkios-icon-placeholder ${icon.family}-icon`, accessibleLabel: `${icon.label} — police d’icônes à installer` };
}
