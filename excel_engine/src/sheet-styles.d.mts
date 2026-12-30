export interface BorderSide { style: string; color: string; width?: number; css?: "solid" | "dashed" | "dotted" | "double" }
export interface CellBorder { left?: BorderSide; right?: BorderSide; top?: BorderSide; bottom?: BorderSide }
export interface ParsedStyles { xfs: Array<{ font: Record<string, unknown>; fill: { patternType: string | null; fgHex: string | null }; border: CellBorder; locked: boolean; alignment: Record<string, unknown>; numberFormat: string | null }> }
export function borderLook(side: BorderSide | null | undefined): { width: number; style: 'solid' | 'dashed' | 'dotted' | 'double'; color: string } | null;
export function isSheetProtected(sheetXml: string): boolean;
export interface BlankStyledCell { address: string; border?: CellBorder; unlocked?: boolean; fill?: string; alignment?: Record<string, unknown>; font?: Record<string, unknown>; numberFormat?: string | null }
export function parseStyles(stylesXml: string | null | undefined, palette?: string[] | null): ParsedStyles;
export function readCellStyleIndexes(sheetXml: string): Map<string, number>;
export function readRowStyleIndexes(sheetXml: string): Map<number, number>;
export function readColumnStyleIndexes(sheetXml: string): Array<{ min: number; max: number; style: number }>;
export function applyPackageStyles(sheet: { cells?: Record<string, any> }, sheetXml: string, styles: ParsedStyles): {
  styled: number; sheetProtected: boolean; blankCells: BlankStyledCell[]; blankFills: Array<{ address: string; to: string; fill: string }>; rowBands: Array<{ row: number; fill: string }>; colBands: Array<{ min: number; max: number; fill: string }>;
};
export function attachPackageStyles<T extends Record<string, any>>(sheet: T, applied: ReturnType<typeof applyPackageStyles>): T;
