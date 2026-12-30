export interface FormulaTranslation { source: unknown; berkios: unknown; status: "value" | "translated" | "needs_review"; executable: boolean; functions: string[]; diagnostics: Array<{ code: string; message: string; function?: string; reason?: string }> }
export function translateFormula(formula: unknown): FormulaTranslation;
export const supportedExcelFunctions: string[];
