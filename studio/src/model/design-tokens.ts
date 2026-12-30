/** Système de jetons de design BERKIOS GRAPHIC (phase A / P0).
 * Les valeurs hexadécimales historiques restent valides ; ces jetons constituent la nouvelle référence.
 */
export type ThemeMode = "light" | "dark" | "auto";
export interface DesignTheme {
  name: string; mode: ThemeMode;
  color: { primary: string; onPrimary: string; surface: string; surfaceAlt: string; text: string; textMuted: string; border: string; success: string; warning: string; danger: string; focusRing: string };
  colorDark: DesignTheme["color"];
  typography: { fontFamily: string; baseSize: number; headingScale: number; lineHeight: number };
  spacing: { unit: number; radius: number; controlHeight: number };
  states: { hover: string; disabledOpacity: number; focusWidth: number };
}
export const DEFAULT_DESIGN_THEME: DesignTheme = {
  name: "Océan", mode: "auto",
  color: { primary: "#2563eb", onPrimary: "#ffffff", surface: "#ffffff", surfaceAlt: "#f5f7fb", text: "#172033", textMuted: "#566074", border: "#e2e6f0", success: "#0f7a57", warning: "#a45f0a", danger: "#c8312f", focusRing: "#2563eb" },
  colorDark: { primary: "#7aa2ff", onPrimary: "#101a33", surface: "#111827", surfaceAlt: "#1f2937", text: "#f3f4f6", textMuted: "#c0c8d5", border: "#374151", success: "#55d6a0", warning: "#f6c56b", danger: "#ff8585", focusRing: "#9bb8ff" },
  typography: { fontFamily: "Roboto", baseSize: 14, headingScale: 1.25, lineHeight: 1.4 },
  spacing: { unit: 8, radius: 10, controlHeight: 44 },
  states: { hover: "#1d4ed8", disabledOpacity: 0.55, focusWidth: 2 },
};
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
/** Valide les propriétés reconnues tout en conservant les projets historiques. */
export function normalizeDesignTheme(raw: unknown): DesignTheme {
  const fallback = DEFAULT_DESIGN_THEME;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return structuredClone(fallback);
  const r = raw as Record<string, unknown>;
  const normalizePalette = (value: unknown, base: DesignTheme["color"]): DesignTheme["color"] => {
    const v = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
    const result = { ...base };
    for (const key of Object.keys(result) as (keyof DesignTheme["color"])[]) {
      const candidate = v[key];
      if (typeof candidate === "string" && HEX.test(candidate)) result[key] = candidate.length === 4 ? "#" + [...candidate.slice(1)].map(c => c + c).join("") : candidate.toLowerCase();
    }
    return result;
  };
  const typographyRaw = r.typography && typeof r.typography === "object" && !Array.isArray(r.typography) ? r.typography as Record<string, unknown> : {};
  const spacingRaw = r.spacing && typeof r.spacing === "object" && !Array.isArray(r.spacing) ? r.spacing as Record<string, unknown> : {};
  const statesRaw = r.states && typeof r.states === "object" && !Array.isArray(r.states) ? r.states as Record<string, unknown> : {};
  const bounded = (value: unknown, fallbackValue: number, min: number, max: number) => typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallbackValue;
  const hover = typeof statesRaw.hover === "string" && HEX.test(statesRaw.hover) ? statesRaw.hover : fallback.states.hover;
  return {
    name: typeof r.name === "string" && r.name.trim() ? r.name.trim().slice(0, 80) : fallback.name,
    mode: r.mode === "light" || r.mode === "dark" ? r.mode : "auto",
    color: normalizePalette(r.color, fallback.color), colorDark: normalizePalette(r.colorDark, fallback.colorDark),
    typography: {
      fontFamily: typeof typographyRaw.fontFamily === "string" && /^[\w ,\-"']{1,80}$/.test(typographyRaw.fontFamily) ? typographyRaw.fontFamily : fallback.typography.fontFamily,
      baseSize: bounded(typographyRaw.baseSize, fallback.typography.baseSize, 10, 32),
      headingScale: bounded(typographyRaw.headingScale, fallback.typography.headingScale, 1, 2),
      lineHeight: bounded(typographyRaw.lineHeight, fallback.typography.lineHeight, 1, 2.5),
    },
    spacing: { unit: bounded(spacingRaw.unit, fallback.spacing.unit, 2, 24), radius: bounded(spacingRaw.radius, fallback.spacing.radius, 0, 32), controlHeight: bounded(spacingRaw.controlHeight, fallback.spacing.controlHeight, 28, 80) },
    states: { hover: hover.length === 4 ? "#" + [...hover.slice(1)].map(c => c + c).join("") : hover.toLowerCase(), disabledOpacity: bounded(statesRaw.disabledOpacity, fallback.states.disabledOpacity, 0.2, 0.9), focusWidth: bounded(statesRaw.focusWidth, fallback.states.focusWidth, 1, 5) },
  };
}
/** Produit des variables CSS utilisables dans le Studio et le runtime Web. */
export function designThemeCssVariables(theme: DesignTheme, mode: "light" | "dark" = "light"): string {
  const palette = mode === "dark" ? theme.colorDark : theme.color;
  const colorVars = Object.entries(palette).map(([key, value]) => `--bk-${key.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`)}:${value}`);
  colorVars.push(`--bk-font-family:${theme.typography.fontFamily}`, `--bk-font-size:${theme.typography.baseSize}px`, `--bk-heading-scale:${theme.typography.headingScale}`, `--bk-line-height:${theme.typography.lineHeight}`, `--bk-space-unit:${theme.spacing.unit}px`, `--bk-radius:${theme.spacing.radius}px`, `--bk-control-height:${theme.spacing.controlHeight}px`, `--bk-hover:${theme.states.hover}`, `--bk-disabled-opacity:${theme.states.disabledOpacity}`, `--bk-focus-width:${theme.states.focusWidth}px`);
  return colorVars.join(";");
}
