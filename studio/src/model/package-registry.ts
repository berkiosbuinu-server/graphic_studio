/** Contrat de lecture du registre commun BERKIOS CODE / Bridge. Les manifestes restent des données, jamais du code exécutable. */
export interface PackageManifestComponent {
  id: string; title?: string;
  properties?: Array<{ name: string; type: string; required?: boolean; default?: unknown }>;
  events?: string[];
}
export interface PackageManifest {
  format: "berkios-package/1"; id: string; version: string;
  kind: "library" | "component" | "tooling"; title: string;
  targets: string[]; dependencies: Record<string, string>;
  components: PackageManifestComponent[]; manifestSha256?: string;
}
export interface PackageRegistryResponse {
  format: "berkios-package-registry/1"; packages: PackageManifest[]; count: number;
}
export interface ExternalCatalogComponent {
  id: string; packageId: string; packageVersion: string; title: string;
  properties: PackageManifestComponent["properties"]; events: string[]; targets: string[];
}

/** Valide les éléments essentiels à l'affichage du catalogue. Aucun manifeste n'est exécuté. */
export function validatePackageRegistry(value: unknown): { ok: true; registry: PackageRegistryResponse } | { ok: false; error: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, error: "Réponse du registre invalide." };
  const raw = value as Partial<PackageRegistryResponse>;
  if (raw.format !== "berkios-package-registry/1" || !Array.isArray(raw.packages)) return { ok: false, error: "Format de registre non pris en charge." };
  const ids = new Set<string>();
  for (const item of raw.packages) {
    if (!item || !/^[a-z][a-z0-9._-]{1,79}$/.test(item.id) || !/^\d+\.\d+\.\d+$/.test(item.version) || !item.title || !Array.isArray(item.targets) || !Array.isArray(item.components)) return { ok: false, error: "Un manifeste du registre est incomplet ou invalide." };
    if (ids.has(item.id)) return { ok: false, error: `Paquet dupliqué : ${item.id}` };
    ids.add(item.id);
  }
  return { ok: true, registry: { format: raw.format, packages: raw.packages, count: raw.packages.length } };
}

/** Transforme les composants déclaratifs externes en entrées neutres pour le catalogue Studio. */
export function externalCatalogComponents(registry: PackageRegistryResponse): ExternalCatalogComponent[] {
  return registry.packages.flatMap(pkg => pkg.components.map(component => ({
    id: component.id, packageId: pkg.id, packageVersion: pkg.version,
    title: component.title || component.id, properties: component.properties || [],
    events: component.events || [], targets: [...pkg.targets],
  })));
}
