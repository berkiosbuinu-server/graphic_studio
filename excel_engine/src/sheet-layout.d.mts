export const EMU_PER_PX: number;
export const NAVIGATION_MODES: readonly ['auto', 'manual'];
export function normalizeNavigationMode(value: unknown, fallback?: 'auto' | 'manual'): 'auto' | 'manual';
export function columnWidthToPx(width: number | string): number;
export function pointsToPx(points: number | string): number;
export interface SheetGeometry {
  defaultColPx: number; defaultRowPx: number; defaultRowsHidden: boolean;
  cols: Array<{ min: number; max: number; px: number; hidden: boolean }>;
  rows: Array<{ r: number; px: number; hidden: boolean }>;
  zoomScale: number; showGridLines: boolean;
}
export interface SheetAxes { left(col: number): number; top(row: number): number; colWidth(col: number): number; rowHeight(row: number): number; geometry: Partial<SheetGeometry> }
export function parseSheetGeometry(sheetXml: string | null | undefined): SheetGeometry;
export function createAxes(geometry?: Partial<SheetGeometry> | null): SheetAxes;
export function defaultAxes(): SheetAxes;
export interface AnchorLike { anchorType?: string | null; from?: { col: number; row: number; colOff?: number; rowOff?: number } | null; to?: { col: number; row: number; colOff?: number; rowOff?: number } | null; extent?: { cx: number; cy: number } | null; position?: { x: number; y: number } | null; localTransform?: { cx?: number; cy?: number } | null }
export function anchorToRect(object: AnchorLike, axes: SheetAxes): { x: number; y: number; width: number; height: number };
export function columnIndex(letters: string): number;
export function parseCellAddress(address: string): { col: number; row: number } | null;
export function rangeToRect(range: string, axes: SheetAxes): { x: number; y: number; width: number; height: number } | null;
export function parseMacroReference(macro: string | null | undefined): { raw: string; module: string | null; procedure: string } | null;
export interface MacroTarget { kind: 'sheet' | 'userform'; id: string; name: string }
export interface MacroResolution { macro: string; procedure: string; target?: MacroTarget; via: string; guarded: boolean; status: 'resolved' | 'inferred' | 'needs_review' | 'none' }
export function resolveMacroTarget(macro: string | null | undefined, context: { sheets?: Map<string, string>; forms?: Map<string, string>; procedures?: Map<string, string> }): MacroResolution | null;
export function parseThemePalette(themeXml: string | null | undefined): string[] | null;
export function applyTint(hex: string, tint: number): string;
export function resolveColor(color: unknown, palette: string[] | null | undefined, tint?: number): string | null;
export interface DrawingTextStyle { sz?: number | null; bold?: boolean; italic?: boolean; underline?: boolean; rgb?: string | null; scheme?: string | null; font?: string | null; align?: string | null }
export function textStyleToWidgetStyle(textStyle: DrawingTextStyle | null | undefined, palette: string[] | null | undefined): Record<string, unknown>;
