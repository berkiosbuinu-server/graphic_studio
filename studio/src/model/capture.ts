/**
 * Composants de capture : lecteur de code QR, caméra / photo, notes vocales.
 * Logique pure (sans DOM), partagée par l’aperçu du Studio et les tests.
 */
export const CAPTURE_COMPONENT_TYPES = ["qrscanner", "camera", "audiorecorder"] as const;
export type CaptureType = typeof CAPTURE_COMPONENT_TYPES[number];
export const isCaptureType = (type: string): type is CaptureType => (CAPTURE_COMPONENT_TYPES as readonly string[]).includes(type);

export type ScanKind = "url" | "ean13" | "ean8" | "upca" | "json" | "ticket" | "email" | "phone" | "wifi" | "text";
export interface ScanInfo { kind: ScanKind; label: string; value: string; fields?: Record<string, string>; checksumOk?: boolean }

/** Clé de contrôle GS1 (EAN-13 / EAN-8 / UPC-A) : vrai si le dernier chiffre est cohérent. */
export function gs1ChecksumOk(digits: string): boolean {
  if (!/^\d{8}$|^\d{12}$|^\d{13}$/.test(digits)) return false;
  const body = digits.slice(0, -1).split("").map(Number).reverse();
  const sum = body.reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(digits.at(-1));
}

/** Décode « clé=valeur » séparés par ; & ou retours à la ligne (tickets, reçus). */
export function parseKeyValues(text: string): Record<string, string> | null {
  const pairs = text.split(/[;&\r\n]+/).map((p) => p.trim()).filter(Boolean);
  if (pairs.length < 2) return null;
  const out: Record<string, string> = {};
  for (const pair of pairs) {
    const cut = pair.indexOf("=");
    if (cut <= 0) return null;
    const key = pair.slice(0, cut).trim();
    if (!/^[\p{L}_][\p{L}\p{N}_.-]{0,40}$/u.test(key)) return null;
    out[key] = decodeURIComponentSafe(pair.slice(cut + 1).trim());
  }
  return out;
}
function decodeURIComponentSafe(v: string): string { try { return decodeURIComponent(v); } catch { return v; } }

/** Reconnaît instantanément le type de contenu d’un code scanné. */
export function describeScan(raw: string): ScanInfo {
  const value = raw.trim();
  if (/^https?:\/\/\S+$/i.test(value)) return { kind: "url", label: "Lien web", value };
  if (/^\d{13}$/.test(value)) return { kind: "ean13", label: "Code produit EAN-13", value, checksumOk: gs1ChecksumOk(value) };
  if (/^\d{12}$/.test(value)) return { kind: "upca", label: "Code produit UPC-A", value, checksumOk: gs1ChecksumOk(value) };
  if (/^\d{8}$/.test(value)) return { kind: "ean8", label: "Code produit EAN-8", value, checksumOk: gs1ChecksumOk(value) };
  if (/^mailto:|^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(value)) return { kind: "email", label: "Adresse e-mail", value: value.replace(/^mailto:/i, "") };
  if (/^tel:\+?[\d\s().-]{5,}$/i.test(value)) return { kind: "phone", label: "Numéro de téléphone", value: value.replace(/^tel:/i, "") };
  if (/^WIFI:/i.test(value)) {
    const fields: Record<string, string> = {};
    for (const match of value.slice(5).matchAll(/([A-Z]):((?:\\.|[^;\\])*);/g)) fields[match[1]] = match[2].replace(/\\(.)/g, "$1");
    return { kind: "wifi", label: "Réseau Wi-Fi", value, fields };
  }
  if ((value.startsWith("{") && value.endsWith("}")) || (value.startsWith("[") && value.endsWith("]"))) {
    try { JSON.parse(value); return { kind: "json", label: "Données JSON", value }; } catch { /* texte libre */ }
  }
  const fields = parseKeyValues(value);
  if (fields) return { kind: "ticket", label: "Ticket / reçu (clé=valeur)", value, fields };
  return { kind: "text", label: "Texte", value };
}

/** Texte à transmettre au composant cible : valeur brute (les codes produit sont nettoyés). */
export function scanResultValue(info: ScanInfo): string {
  return info.value;
}

export const photoFileName = (date = new Date()): string => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `photo-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}.jpg`;
};

export const voiceNoteKey = (modelId: string, recordId: string): string => `${modelId}::${recordId}`;

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Ajoute un scan à l’historique (récents d’abord, sans doublon consécutif, 8 maximum). */
export function pushHistory(history: string[], value: string, max = 8): string[] {
  if (history[0] === value) return history;
  return [value, ...history].slice(0, max);
}
