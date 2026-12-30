import { validateIconLibraryCatalog, validateRemoteLibrary, type IconLibraryCatalog, type RemoteIconLibrary } from "./icon-catalog.ts";

export interface InstalledIconAsset { path: string; content: ArrayBuffer; mimeType: string; }
export interface InstalledIconLibrary {
  manifest: RemoteIconLibrary;
  installedAt: string;
  assets: InstalledIconAsset[];
}

/** Persistence adapter: IndexedDB ou stockage natif pourront l'implémenter sans changer le gestionnaire. */
export interface IconLibraryStore {
  list(): Promise<InstalledIconLibrary[]>;
  get(id: string): Promise<InstalledIconLibrary | undefined>;
  put(library: InstalledIconLibrary): Promise<void>;
  remove(id: string): Promise<void>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Stockage en mémoire utile aux tests et aux aperçus temporaires. Le Studio peut fournir un adaptateur persistant. */
export class MemoryIconLibraryStore implements IconLibraryStore {
  private readonly libraries = new Map<string, InstalledIconLibrary>();
  async list(): Promise<InstalledIconLibrary[]> { return [...this.libraries.values()]; }
  async get(id: string): Promise<InstalledIconLibrary | undefined> { return this.libraries.get(id); }
  async put(library: InstalledIconLibrary): Promise<void> { this.libraries.set(library.manifest.id, library); }
  async remove(id: string): Promise<void> { this.libraries.delete(id); }
}

export class IconLibraryManager {
  private readonly store: IconLibraryStore;
  private readonly fetcher: FetchLike;

  constructor(store: IconLibraryStore, fetcher: FetchLike = fetch) {
    this.store = store;
    this.fetcher = fetcher;
  }

  async fetchCatalog(url: string): Promise<IconLibraryCatalog> {
    assertHttps(url);
    const response = await this.fetcher(url, { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`Catalogue indisponible (${response.status}).`);
    const value: unknown = await response.json();
    if (!validateIconLibraryCatalog(value)) throw new Error("Le catalogue d'icônes est invalide ou incompatible.");
    return value;
  }

  async install(library: RemoteIconLibrary): Promise<InstalledIconLibrary> {
    if (!validateRemoteLibrary(library)) throw new Error("Manifeste de bibliothèque invalide.");
    const assets: InstalledIconAsset[] = [];
    // Tout télécharger et valider avant l'écriture : une erreur ne remplace pas la version installée.
    for (const asset of library.assets) {
      const response = await this.fetcher(asset.url);
      if (!response.ok) throw new Error(`Téléchargement impossible pour ${asset.path} (${response.status}).`);
      const content = await response.arrayBuffer();
      if (asset.sizeBytes !== undefined && content.byteLength !== asset.sizeBytes) {
        throw new Error(`Taille incorrecte pour ${asset.path}.`);
      }
      if (asset.sha256 && await sha256Hex(content) !== asset.sha256.toLowerCase()) {
        throw new Error(`Vérification SHA-256 échouée pour ${asset.path}.`);
      }
      assets.push({ path: asset.path, content, mimeType: response.headers.get("content-type") || guessMime(asset.path) });
    }
    const installed: InstalledIconLibrary = { manifest: structuredClone(library), installedAt: new Date().toISOString(), assets };
    await this.store.put(installed);
    return installed;
  }

  async update(library: RemoteIconLibrary): Promise<InstalledIconLibrary> {
    const current = await this.store.get(library.id);
    if (!current) throw new Error(`La bibliothèque ${library.id} n'est pas installée.`);
    return this.install(library);
  }

  async uninstall(id: string): Promise<void> {
    if (!id.trim()) throw new Error("Identifiant de bibliothèque requis.");
    await this.store.remove(id);
  }

  listInstalled(): Promise<InstalledIconLibrary[]> { return this.store.list(); }
  getInstalled(id: string): Promise<InstalledIconLibrary | undefined> { return this.store.get(id); }
}

async function sha256Hex(content: ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("SHA-256 n'est pas disponible dans cet environnement.");
  const digest = await subtle.digest("SHA-256", content);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function assertHttps(url: string): void {
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error("URL invalide."); }
  if (parsed.protocol !== "https:") throw new Error("Les catalogues et bibliothèques doivent utiliser HTTPS.");
}
function guessMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".woff2")) return "font/woff2";
  if (lower.endsWith(".woff")) return "font/woff";
  if (lower.endsWith(".ttf")) return "font/ttf";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".json")) return "application/json";
  return "application/octet-stream";
}
