export interface WorkbookStartupTarget { kind: 'userform' | 'worksheet'; name: string; evidence?: string; viaProcedure?: string }
export interface WorkbookStartupResult {
  detected: boolean;
  entryPoint: string | null;
  sourceModule: string | null;
  target: WorkbookStartupTarget | null;
  confidence: 'high' | 'medium' | 'none' | string;
  status: string;
  note?: string;
}
/** Analyse statique de l'entrée du classeur (Workbook_Open, Auto_Open…) : aucune macro n'est exécutée. */
export function detectWorkbookStartup(modules?: Array<{ name: string; kind?: string; source?: string }>, userForms?: Array<{ name: string }>): WorkbookStartupResult;
/** Corps des procédures `Sub` d'un module VBA : Map nom (minuscules) → texte. */
export function extractProcedureBodies(source?: string): Map<string, string>;
