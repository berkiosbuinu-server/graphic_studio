import { CUPERTINO_CODEPOINTS } from "./cupertino-codepoints.ts";

/** Résout un nom Cupertino à partir de la table officielle générée. */
export function resolveCupertinoCodepoint(name: string, map: Readonly<Record<string, number>> = CUPERTINO_CODEPOINTS): number | undefined {
  const normalized = name.trim().toLowerCase().replace(/^cupertino:/, "");
  const codepoint = map[normalized];
  if (codepoint === undefined || !Number.isInteger(codepoint) || codepoint < 0xe000 || codepoint > 0xf8ff) return undefined;
  return codepoint;
}
