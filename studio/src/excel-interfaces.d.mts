import type { BerkiosInterface, DataModel, DataRelation } from "./model/project.ts";

export interface ExcelSheetInput {
  name: string; range?: string; cells: Record<string, unknown>; state?: string; merges?: unknown[];
  blankFills?: Array<{ address: string; to?: string; fill: string }>; rowBands?: Array<{ row: number; fill: string }>; colBands?: Array<{ min: number; max: number; fill: string }>;
}
export type ExcelNavigationMode = "auto" | "manual";
/** Axes cumulés d'une feuille (px) : indices de colonnes et lignes à partir de 0, comme les ancrages OOXML. */
export interface ExcelSheetAxes { left(col: number): number; top(row: number): number; colWidth(col: number): number; rowHeight(row: number): number }
export interface ExcelSheetLayout { axes?: ExcelSheetAxes; hasDrawings?: boolean; width?: number; height?: number; reservedTop?: number }
export interface GeneratedDiagnostic { code: string; message: string; [key: string]: unknown }
export interface GeneratedInterfaces {
  interfaces: BerkiosInterface[];
  dataModels: DataModel[];
  dataRelations: DataRelation[];
  mainInterfaceId: string | null;
  kpiMappings: Array<Record<string, unknown>>;
  assumptions: GeneratedDiagnostic[];
  diagnostics: GeneratedDiagnostic[];
  sheetInterfaces: Array<{ source: string; kind: string; interface: string; name: string; model?: string; layout?: string }>;
  navigation: { mode: ExcelNavigationMode };
}
export function sanitizeId(value: unknown, fallback?: string): string;
export function prettify(raw: unknown): string;
export function generateInterfaces(input: { sheets?: ExcelSheetInput[]; userForms?: unknown[]; navigation?: ExcelNavigationMode; layouts?: Record<string, ExcelSheetLayout> }): GeneratedInterfaces;
