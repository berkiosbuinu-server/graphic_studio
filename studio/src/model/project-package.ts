import { serializeProject, type BerkiosProject } from "./project.ts";

export interface BerkiosPackage {
  format: "BERKIOS_PACKAGE";
  packageVersion: "1.0" | "1.1";
  createdAt: string;
  mode: BerkiosProject["mode"];
  targets: BerkiosProject["targets"];
  integrity: string;
  note: string;
  project: BerkiosProject;
  /** Ressources d’icônes réellement référencées, embarquées pour permettre un export hors ligne. */
  resources?: BerkiosPackageResources;
}
export interface BundledIconAsset {
  path: string;
  mimeType: string;
  /** Contenu binaire encodé en Base64 afin que le paquet JSON reste portable. */
  base64: string;
}
export interface BundledIconLibrary {
  id: string;
  name: string;
  version: string;
  license: string;
  format?: "font" | "svg" | "image";
  fontFamily?: string;
  asset?: string;
  assets: BundledIconAsset[];
}
export interface BerkiosPackageResources {
  schemaVersion: 1;
  iconLibraries: BundledIconLibrary[];
}
export type PackageReadResult = { ok: true; project: unknown } | { ok: false; error: string };

async function sha256(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("Web Crypto indisponible : ouvrez le Studio via localhost ou HTTPS.");
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function createBerkiosPackage(project: BerkiosProject, resources?: BerkiosPackageResources): Promise<string> {
  const canonical = serializeProject(project);
  const projectValue = JSON.parse(canonical) as BerkiosProject;
  const hasResources = !!resources && resources.iconLibraries.length > 0;
  const integrityPayload = hasResources ? JSON.stringify({ project: projectValue, resources }, null, 2) : canonical;
  const envelope: BerkiosPackage = {
    format: "BERKIOS_PACKAGE", packageVersion: hasResources ? "1.1" : "1.0", createdAt: new Date().toISOString(),
    mode: project.mode, targets: [...project.targets], integrity: `sha256:${await sha256(integrityPayload)}`,
    note: hasResources
      ? "Le checksum détecte les corruptions accidentelles du projet et des ressources embarquées ; il ne constitue pas une signature anti-fraude."
      : "Le checksum détecte les corruptions accidentelles ; il ne constitue pas une signature anti-fraude.",
    project: projectValue,
    ...(hasResources ? { resources } : {}),
  };
  return JSON.stringify(envelope, null, 2);
}

export async function readBerkiosPackage(value: unknown): Promise<PackageReadResult> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, error: "Le paquet n’est pas un objet JSON." };
  const envelope = value as Partial<BerkiosPackage>;
  if (envelope.format !== "BERKIOS_PACKAGE" || !["1.0", "1.1"].includes(String(envelope.packageVersion)) || !envelope.project || typeof envelope.integrity !== "string") {
    return { ok: false, error: "Paquet .berkios invalide ou incomplet." };
  }
  try {
    const canonical = JSON.stringify(envelope.project, null, 2);
    if (envelope.packageVersion === "1.1") {
      const resources = (envelope as BerkiosPackage).resources;
      if (!resources || resources.schemaVersion !== 1 || !Array.isArray(resources.iconLibraries)) {
        return { ok: false, error: "Ressources embarquées invalides dans le paquet .berkios." };
      }
      const validLibraries = resources.iconLibraries.every((library) => library
        && typeof library.id === "string" && typeof library.name === "string"
        && typeof library.version === "string" && typeof library.license === "string"
        && (library.format === undefined || ["font", "svg", "image"].includes(library.format))
        && (library.fontFamily === undefined || typeof library.fontFamily === "string")
        && (library.asset === undefined || typeof library.asset === "string")
        && Array.isArray(library.assets) && library.assets.every((asset) => asset
          && typeof asset.path === "string" && typeof asset.mimeType === "string" && typeof asset.base64 === "string"));
      if (!validLibraries) return { ok: false, error: "Une ressource d’icône embarquée est invalide." };
    }
    const payload = envelope.packageVersion === "1.1"
      ? JSON.stringify({ project: envelope.project, resources: (envelope as BerkiosPackage).resources }, null, 2)
      : canonical;
    const expected = `sha256:${await sha256(payload)}`;
    if (envelope.integrity !== expected) return { ok: false, error: "Intégrité du paquet invalide : le contenu a été modifié ou endommagé." };
    return { ok: true, project: envelope.project };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Vérification d’intégrité impossible." };
  }
}
