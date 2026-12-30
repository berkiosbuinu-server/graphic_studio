/** Icône de l'application (importée par l'utilisateur, stockée dans le projet sous forme d'URL de données). */

export const ICON_MAX_CHARS = 400_000;
export const ICON_RASTER_SIZE = 256;
/** Types acceptés à l'import (extension ou type MIME). */
export const ICON_ACCEPT = ".png,.ico,.jpg,.jpeg,.gif,.webp,.bmp,.svg,image/png,image/x-icon,image/vnd.microsoft.icon,image/jpeg,image/gif,image/webp,image/bmp,image/svg+xml";

const DATA_URL = /^data:image\/(png|jpeg|gif|webp|bmp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/]+={0,2}$/;

export function isValidIconDataUrl(value: unknown): value is string {
  return typeof value === "string" && value.length <= ICON_MAX_CHARS && DATA_URL.test(value);
}

export type IconKind = "raster" | "ico" | "svg";

/** Détermine le type d'icône d'après le type MIME ou l'extension du fichier ; null si non pris en charge. */
export function iconKindOf(fileName: string, mime: string): IconKind | null {
  const ext = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const m = mime.toLowerCase();
  if (m === "image/svg+xml" || ext === "svg") return "svg";
  if (m === "image/x-icon" || m === "image/vnd.microsoft.icon" || ext === "ico") return "ico";
  if (["image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp"].includes(m) || ["png", "jpg", "jpeg", "gif", "webp", "bmp"].includes(ext)) return "raster";
  return null;
}

/** Type MIME à utiliser dans l'URL de données pour un fichier .ico / .svg. */
export function iconMimeFor(kind: "ico" | "svg"): string {
  return kind === "ico" ? "image/x-icon" : "image/svg+xml";
}
