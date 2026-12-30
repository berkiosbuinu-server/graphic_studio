import type { IconLibraryManifest, IconRecord } from "./icon-types.ts";

/** Registre local extensible. Les bibliothèques sont ajoutées sans modifier le compilateur. */
export class IconLibraryRegistry {
  private readonly manifests = new Map<string, IconLibraryManifest>();
  private readonly icons = new Map<string, IconRecord>();

  register(manifest: IconLibraryManifest, records: readonly IconRecord[]): void {
    if (!manifest.id.trim()) throw new Error("La bibliothèque doit avoir un identifiant.");
    if (!manifest.name.trim() || !/^\d+\.\d+\.\d+/.test(manifest.version)) {
      throw new Error(`Métadonnées invalides pour la bibliothèque ${manifest.id}.`);
    }
    if (manifest.type !== "icon-library") throw new Error("Type de bibliothèque non pris en charge.");
    const next = records.map((record) => {
      if (!record.name.trim() || !record.label.trim() || !record.category.trim()) {
        throw new Error(`Icône invalide dans ${manifest.id}.`);
      }
      if (record.libraryId !== manifest.id) throw new Error(`Identifiant de bibliothèque incohérent pour ${record.name}.`);
      if (record.unicodeCodepoint !== undefined && (!Number.isInteger(record.unicodeCodepoint) || record.unicodeCodepoint < 0 || record.unicodeCodepoint > 0x10ffff)) {
        throw new Error(`Codepoint Unicode invalide pour ${record.name}.`);
      }
      return record;
    });
    const keys = next.map((record) => `${record.libraryId}:${record.name}`);
    if (new Set(keys).size !== keys.length) throw new Error(`La bibliothèque ${manifest.id} contient des doublons.`);
    this.manifests.set(manifest.id, structuredClone(manifest));
    for (const record of next) this.icons.set(`${record.libraryId}:${record.name}`, record);
  }

  getLibrary(id: string): IconLibraryManifest | undefined { return this.manifests.get(id); }
  listLibraries(): IconLibraryManifest[] { return [...this.manifests.values()]; }
  listIcons(libraryId?: string): IconRecord[] {
    return [...this.icons.values()].filter((icon) => !libraryId || icon.libraryId === libraryId);
  }
  find(libraryId: string, name: string): IconRecord | undefined { return this.icons.get(`${libraryId}:${name}`); }
  search(query: string, limit = 96): IconRecord[] {
    const q = query.trim().toLocaleLowerCase("fr");
    if (!Number.isInteger(limit) || limit < 1) return [];
    return this.listIcons().filter((icon) => !q || `${icon.name} ${icon.label} ${icon.category} ${icon.libraryId}`.toLocaleLowerCase("fr").includes(q)).slice(0, limit);
  }
}

export function validateIconLibraryManifest(value: unknown): value is IconLibraryManifest {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<IconLibraryManifest>;
  return typeof item.id === "string" && !!item.id.trim()
    && typeof item.name === "string" && !!item.name.trim()
    && typeof item.version === "string" && /^\d+\.\d+\.\d+/.test(item.version)
    && item.type === "icon-library"
    && ["font", "svg", "image"].includes(item.format || "")
    && typeof item.license === "string" && !!item.license.trim();
}
