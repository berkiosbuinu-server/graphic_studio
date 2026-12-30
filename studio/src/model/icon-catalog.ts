import { validateIconLibraryManifest } from "./icon-registry.ts";
import type { IconLibraryManifest } from "./icon-types.ts";

export interface IconLibraryAsset {
  /** Chemin relatif stable dans la bibliothèque, par exemple fonts/icons.woff2. */
  path: string;
  /** URL HTTPS de la ressource. */
  url: string;
  /** SHA-256 hexadécimal facultatif, recommandé pour les bibliothèques publiées. */
  sha256?: string;
  sizeBytes?: number;
}

export interface RemoteIconLibrary extends IconLibraryManifest {
  description: string;
  repository?: string;
  downloadUrl: string;
  assets: IconLibraryAsset[];
  iconCount?: number;
  tags?: string[];
}

export interface IconLibraryCatalog {
  schemaVersion: 1;
  generatedAt?: string;
  libraries: RemoteIconLibrary[];
}

export function validateRemoteLibrary(value: unknown): value is RemoteIconLibrary {
  if (!value || typeof value !== "object") return false;
  if (!validateIconLibraryManifest(value)) return false;
  const item = value as Partial<RemoteIconLibrary>;
  if (typeof item.description !== "string" || typeof item.downloadUrl !== "string" || !isHttps(item.downloadUrl)) return false;
  if (!Array.isArray(item.assets) || item.assets.length === 0) return false;
  return item.assets.every((asset) => {
    if (!asset || typeof asset.path !== "string" || !isSafeAssetPath(asset.path)) return false;
    if (typeof asset.url !== "string" || !isHttps(asset.url)) return false;
    if (asset.sha256 !== undefined && !/^[a-f\d]{64}$/i.test(asset.sha256)) return false;
    return asset.sizeBytes === undefined || (Number.isSafeInteger(asset.sizeBytes) && asset.sizeBytes >= 0);
  });
}

export function validateIconLibraryCatalog(value: unknown): value is IconLibraryCatalog {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<IconLibraryCatalog>;
  if (item.schemaVersion !== 1 || !Array.isArray(item.libraries)) return false;
  const ids = new Set<string>();
  for (const library of item.libraries) {
    if (!validateRemoteLibrary(library) || ids.has(library.id)) return false;
    ids.add(library.id);
  }
  return true;
}

export function isSafeAssetPath(path: string): boolean {
  return path.length > 0 && !path.startsWith("/") && !path.includes("\\")
    && path.split("/").every((part) => part.length > 0 && part !== "." && part !== "..");
}

function isHttps(value: string): boolean {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}
