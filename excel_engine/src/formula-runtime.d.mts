export interface FormulaDiagnostic { code: string; cell: string; message: string; sheet?: string }
export interface ExternalWorkbookLike { index: number | null; fileName: string; sheets: Array<{ name: string; cells: Record<string, { value: unknown; type?: string }> }>; [key: string]: unknown }
export interface CalculationOptions { definedNames?: Array<{ name?: string; formula?: string; sheet?: unknown }>; externalWorkbooks?: unknown[]; now?: Date | (() => Date); }
export interface ExcelSheetLike { name: string; cells: Record<string, { value: unknown; type?: string; numberFormat?: string | null }>; rows?: Array<{ index: number; hidden?: boolean } | null>; autoFilter?: string | null; [key: string]: unknown }
export function recalculateWorkbook(sheets: ExcelSheetLike[], options?: CalculationOptions): FormulaDiagnostic[];
export function recalculateSheet(sheet: ExcelSheetLike, workbook?: ExcelSheetLike[], options?: CalculationOptions): Array<Omit<FormulaDiagnostic, "sheet">>;
export function evaluateFormula(formula: string, sheet: ExcelSheetLike, workbook?: ExcelSheetLike[], options?: CalculationOptions): unknown;
export function evaluateFormulaDetailed(formula: string, sheets: ExcelSheetLike[], options?: CalculationOptions & { sheet?: string | number }): { value: unknown; error: string | null; unsupported?: { code: string; message: string; function?: string; reason?: string }; diagnostics: FormulaDiagnostic[] };
export function summarizeFormulaSupport(sheets: ExcelSheetLike[]): { total: number; calculated: number; needsReview: number; unsupportedFunctions: string[] };
export function formulaCapabilities(): { engine: string; functions: string[]; knownNotExecutable: Array<{ name: string; reason: string }>; operators: string[]; references: string[]; errors: string[]; limits: string[] };
export const supportedRuntimeFunctions: string[];
