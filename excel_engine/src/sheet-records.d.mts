export interface SheetRecord { id: string; values: Record<string, unknown>; updatedAt: string }
export interface SheetModelLike { id: string; name: string; fields: Array<{ name: string; type?: string; primaryKey?: boolean; unique?: boolean }> }
export interface SheetModelLink { sheet: { name: string; cells: Record<string, unknown> }; headerRow: number; columns: Array<{ field: string; col: number; header: string }>; span: { from: number; to: number } }
export function resolveSheetModel(project: unknown, model: SheetModelLike): SheetModelLink | null;
export function listSheetRecords(project: unknown, model: SheetModelLike): SheetRecord[];
export function createSheetRecord(project: unknown, model: SheetModelLike, values: Record<string, unknown>): SheetRecord & { row: number; next: number };
export function updateSheetRecord(project: unknown, model: SheetModelLike, id: string, values: Record<string, unknown>): void;
export function deleteSheetRecord(project: unknown, model: SheetModelLike, id: string): void;
export function insertRow(project: unknown, sheetName: string, at: number): void;
export function deleteRow(project: unknown, sheetName: string, at: number): void;
export function fillDownFormula(formula: string, delta: number): string;
export function refreshSheetTable(project: unknown, sheetName?: string): unknown[];
export function colIndex(letters: string): number;
export function colName(n: number): string;
export interface SheetDuplicate { field: string; value: unknown; id: string; row: number; message: string }
export class DuplicateError extends Error { code: "DUPLICATE"; duplicate: SheetDuplicate }
export function uniqueFieldNames(model: SheetModelLike): string[];
export function findDuplicate(uniqueFields: string[], values: Record<string, unknown>, records: SheetRecord[], ignoreId?: string | null, link?: SheetModelLink | null): SheetDuplicate | null;
export function sheetRecordInfo(project: unknown, model: SheetModelLike): { nextRow: number; count: number; headerRow: number; sheet: string; unique: string[] };
export function appendSheetRow(project: unknown, sheetName: string, pairs: string[], options?: { unique?: string[] }): number;
export function findSheetRow(project: unknown, sheetName: string, pairs: string[]): number | null;
export function updateSheetRow(project: unknown, sheetName: string, row: number | string, pairs: string[], options?: { unique?: string[] }): void;
export function deleteSheetRow(project: unknown, sheetName: string, row: number | string): void;
export function sheetRowInfo(project: unknown, sheetName: string): { nextRow: number; count: number; headerRow: number };
