/** Contrat commun pour les bibliothèques d’icônes BERKIOS. */
export type IconFamily = "berkios" | "material" | "cupertino" | "custom";
export type IconAssetFormat = "font" | "svg" | "image";

export interface IconLibraryManifest {
  id: string;
  name: string;
  version: string;
  type: "icon-library";
  format: IconAssetFormat;
  /** Nom CSS de la police si format="font". */
  fontFamily?: string;
  /** URL ou chemin relatif de la ressource. */
  asset?: string;
  license: string;
  minimumRuntimeVersion?: string;
  dependencies?: string[];
}

export interface IconRecord {
  name: string;
  label: string;
  category: string;
  libraryId: string;
  family: IconFamily;
  /** Caractère de repli uniquement pour les icônes BERKIOS historiques. */
  glyph?: string;
  /** Nom de glyphe pour une police d’icônes, jamais un codepoint ordinal. */
  glyphName?: string;
  /** Codepoint Unicode réel, uniquement si confirmé par la police associée. */
  unicodeCodepoint?: number;
  asset?: string;
}
