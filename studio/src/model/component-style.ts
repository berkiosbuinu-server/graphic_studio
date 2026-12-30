import { DEFAULT_DESIGN_THEME, normalizeDesignTheme, type DesignTheme } from "./design-tokens.ts";
import { defaultStyle, type WidgetStyle, type WidgetType } from "./project.ts";

export type ComponentStylePreset = "primary" | "surface" | "outline" | "danger" | "default";

/** Construit un style local à un composant à partir du thème global. */
export function componentStylePreset(type: WidgetType, rawTheme: DesignTheme | unknown, preset: ComponentStylePreset): WidgetStyle {
  const theme = normalizeDesignTheme(rawTheme ?? DEFAULT_DESIGN_THEME);
  const palette = theme.mode === "dark" ? theme.colorDark : theme.color;
  const base = defaultStyle(type);
  if (preset === "default") return base;
  const shared = { ...base, fontSize: theme.typography.baseSize, radius: theme.spacing.radius };
  switch (preset) {
    case "primary": return { ...shared, background: palette.primary, color: palette.onPrimary, borderColor: palette.primary, borderWidth: type === "button" ? 0 : base.borderWidth };
    case "surface": return { ...shared, background: palette.surfaceAlt, color: palette.text, borderColor: palette.border, borderWidth: Math.max(1, base.borderWidth) };
    case "outline": return { ...shared, background: "transparent", color: palette.primary, borderColor: palette.primary, borderWidth: 1 };
    case "danger": return { ...shared, background: palette.danger, color: palette.onPrimary, borderColor: palette.danger, borderWidth: type === "button" ? 0 : base.borderWidth };
  }
}
