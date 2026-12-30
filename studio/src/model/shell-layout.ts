/**
 * Coque « Android Studio » du Studio — logique pure (sans DOM), testable sous Node.
 *
 * Trois classes de taille de fenêtre (inspirées des « window size classes » de Material) :
 *   - expanded (> 1180 px)  : rails d'outils + fenêtres d'outils ancrées des deux côtés ;
 *   - medium   (601–1180)   : rail d'outils à gauche, fenêtres d'outils en tiroirs superposés ;
 *   - compact  (≤ 600 px)   : barre de navigation basse, fenêtres d'outils en feuilles du bas.
 *
 * Les seuils DOIVENT rester identiques à ceux de `android-shell.css` et à `COMPACT_QUERY` de main.ts (1180 px).
 */

export type WindowClass = "compact" | "medium" | "expanded";

export const COMPACT_MAX_WIDTH = 600;
export const MEDIUM_MAX_WIDTH = 1180;
/** Fenêtres très basses (téléphone en paysage) : le ruban passe aussi « à la demande ». */
export const SHORT_MAX_HEIGHT = 520;

export function windowClassFor(width: number): WindowClass {
  if (!Number.isFinite(width) || width <= COMPACT_MAX_WIDTH) return "compact";
  if (width <= MEDIUM_MAX_WIDTH) return "medium";
  return "expanded";
}

/** Le ruban n'occupe de la place que sur demande (téléphone, ou fenêtre très basse). */
export function ribbonOnDemand(width: number, height: number): boolean {
  return windowClassFor(width) === "compact" || (Number.isFinite(height) && height <= SHORT_MAX_HEIGHT);
}

/** Fenêtres d'outils de gauche (une seule affichée à la fois, comme « Project » dans Android Studio). */
export type LeftTool = "explorer" | "interfaces" | "library" | "layers";

export interface ToolDef {
  key: LeftTool;
  label: string;
  title: string;
  /** Raccourci Alt+n, comme Alt+1 (Project) dans Android Studio. */
  shortcut: string;
}

export const LEFT_TOOLS: readonly ToolDef[] = [
  { key: "explorer", label: "Projet", title: "Projet — explorateur de fichiers", shortcut: "1" },
  { key: "interfaces", label: "Interfaces", title: "Interfaces — écrans de l’application", shortcut: "2" },
  { key: "library", label: "Palette", title: "Palette — bibliothèque de composants", shortcut: "3" },
  { key: "layers", label: "Calques", title: "Calques — arborescence des composants", shortcut: "4" },
];

export const DEFAULT_LEFT_TOOL: LeftTool = "library";

export function isLeftTool(value: unknown): value is LeftTool {
  return typeof value === "string" && LEFT_TOOLS.some((tool) => tool.key === value);
}

export interface ShellState {
  /** Fenêtre d'outils de gauche active. */
  left: LeftTool;
}

export function defaultShellState(): ShellState {
  return { left: DEFAULT_LEFT_TOOL };
}

/** Lit un état stocké ; toute valeur invalide revient à la valeur par défaut. */
export function normalizeShellState(raw: unknown): ShellState {
  if (typeof raw !== "object" || raw === null) return defaultShellState();
  const left = (raw as Record<string, unknown>).left;
  return { left: isLeftTool(left) ? left : DEFAULT_LEFT_TOOL };
}

export interface ToolClickPlan {
  /** Fenêtre d'outils qui doit être active après le clic. */
  active: LeftTool;
  /** true : il faut inverser l'état ouvert/fermé de la colonne de gauche. */
  toggleWindow: boolean;
}

/**
 * Comportement du rail, comme dans Android Studio :
 *  - colonne fermée → on l'ouvre sur l'outil cliqué ;
 *  - colonne ouverte sur un autre outil → on change d'outil, sans fermer ;
 *  - colonne ouverte sur ce même outil → on la ferme.
 */
export function planToolClick(current: { active: LeftTool; open: boolean }, clicked: LeftTool): ToolClickPlan {
  if (!current.open) return { active: clicked, toggleWindow: true };
  if (current.active === clicked) return { active: clicked, toggleWindow: true };
  return { active: clicked, toggleWindow: false };
}

/** Outil désigné par Alt+chiffre (1–4), ou null. */
export function toolForShortcut(digit: string): LeftTool | null {
  return LEFT_TOOLS.find((tool) => tool.shortcut === digit)?.key ?? null;
}

/**
 * Faut-il refermer le ruban après un clic sur l'onglet `tab` ? (mode « à la demande »)
 * Toucher l'onglet déjà actif d'un ruban ouvert le referme ; tout autre onglet l'ouvre.
 */
export function ribbonOpenAfterTabClick(state: { open: boolean; activeTab: string }, tab: string): boolean {
  return !(state.open && state.activeTab === tab);
}
