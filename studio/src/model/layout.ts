/** Disposition de l'interface : barres redimensionnables, palettes et ruban (v0.5.9). */

export type RibbonTab = "home" | "insert" | "arrange" | "data" | "database" | "deploy" | "code" | "design" | "view" | "help";
export const RIBBON_TABS: readonly RibbonTab[] = ["home", "insert", "arrange", "data", "database", "deploy", "code", "design", "view", "help"];

export interface PanelLimits { min: number; max: number; default: number }
export const SIDEBAR_LIMITS: PanelLimits = { min: 200, max: 520, default: 260 };
export const INSPECTOR_LIMITS: PanelLimits = { min: 240, max: 560, default: 290 };
/** Largeur minimale laissée à l'éditeur central. */
export const MIN_EDITOR_WIDTH = 420;
/** Largeur de la ligne de séparation (poignée de redimensionnement). */
export const SPLITTER_WIDTH = 6;

export interface LayoutState {
  sidebarWidth: number;
  inspectorWidth: number;
  sidebarOpen: boolean;
  inspectorOpen: boolean;
  paletteInterfacesOpen: boolean;
  paletteModulesOpen: boolean;
  paletteLibraryOpen: boolean;
  paletteLayersOpen: boolean;
  /** Ouvre automatiquement la palette Propriétés quand on clique un composant. */
  autoInspector: boolean;
  ribbonCollapsed: boolean;
  ribbonTab: RibbonTab;
}

/** Borne une largeur dans [min, max] (ou dans le maximum disponible), arrondie à l'entier. */
export function clampPanelWidth(width: number, limits: PanelLimits, available: number = limits.max): number {
  if (!Number.isFinite(width)) return limits.default;
  const max = Math.max(limits.min, Math.min(limits.max, available));
  return Math.round(Math.min(max, Math.max(limits.min, width)));
}

/** Largeur maximale d'une barre, en préservant la largeur minimale de l'éditeur. */
export function maxPanelWidth(workspaceWidth: number, reservedWidth: number, limits: PanelLimits): number {
  return Math.max(limits.min, Math.min(limits.max, workspaceWidth - reservedWidth - MIN_EDITOR_WIDTH));
}

export function defaultLayout(): LayoutState {
  return {
    sidebarWidth: SIDEBAR_LIMITS.default,
    inspectorWidth: INSPECTOR_LIMITS.default,
    sidebarOpen: true,
    inspectorOpen: true,
    paletteInterfacesOpen: true,
    paletteModulesOpen: false,
    paletteLibraryOpen: true,
    paletteLayersOpen: true,
    autoInspector: true,
    ribbonCollapsed: false,
    ribbonTab: "home",
  };
}

/** Valide une disposition lue depuis le stockage ; toute valeur invalide revient à la valeur par défaut. */
export function normalizeLayout(raw: unknown): LayoutState {
  const d = defaultLayout();
  if (typeof raw !== "object" || raw === null) return d;
  const r = raw as Record<string, unknown>;
  const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
  return {
    sidebarWidth: clampPanelWidth(typeof r.sidebarWidth === "number" ? r.sidebarWidth : NaN, SIDEBAR_LIMITS),
    inspectorWidth: clampPanelWidth(typeof r.inspectorWidth === "number" ? r.inspectorWidth : NaN, INSPECTOR_LIMITS),
    sidebarOpen: bool(r.sidebarOpen, d.sidebarOpen),
    inspectorOpen: bool(r.inspectorOpen, d.inspectorOpen),
    paletteInterfacesOpen: bool(r.paletteInterfacesOpen, d.paletteInterfacesOpen),
    paletteModulesOpen: bool(r.paletteModulesOpen, d.paletteModulesOpen),
    paletteLibraryOpen: bool(r.paletteLibraryOpen, d.paletteLibraryOpen),
    paletteLayersOpen: bool(r.paletteLayersOpen, d.paletteLayersOpen),
    autoInspector: bool(r.autoInspector, d.autoInspector),
    ribbonCollapsed: bool(r.ribbonCollapsed, d.ribbonCollapsed),
    // L'onglet Aide charge une page distante : il n'est pas restauré au démarrage.
    ribbonTab: RIBBON_TABS.includes(r.ribbonTab as RibbonTab) && r.ribbonTab !== "help" ? (r.ribbonTab as RibbonTab) : d.ribbonTab,
  };
}
