/** Déclarations du traducteur événements Excel -> code BERKIOS CODE (voir events-to-berkios-code.mjs). */
export interface EventCodeDiagnostic { severity: "error" | "warning" | "info"; code: string; origin: string | null; message: string }
export interface EventTranslation {
  eventId: string | null; name: string | null; status: string | null;
  scope: "component" | "interface" | null; handler: "clic" | "changement" | "chargement" | null;
  lines: string[]; diagnostics: EventCodeDiagnostic[]; executable: boolean; componentId?: string; interfaceId?: string | null;
}
export interface GeneratedBlock { id: string; events: Array<string | null>; block: string }
export interface GeneratedEventScripts { translations: EventTranslation[]; components: GeneratedBlock[]; interfaces: GeneratedBlock[]; skipped: Array<{ eventId: string | null; reason: string; diagnostics?: number }>; diagnostics: EventCodeDiagnostic[] }
export interface EventCodePreview { eventId: string | null; name: string | null; status: string | null; executable: boolean; scope: string | null; handler: string | null; code: string; diagnostics: EventCodeDiagnostic[] }
export const GENERATED_BEGIN: string;
export const GENERATED_END: string;
export function quoteScriptText(value: unknown): string;
export function cellStoreKey(sheet: string, cell: string): string;
export function parseCellStoreKey(key: unknown): { sheet: string; cell: string } | null;
export function translateEventToCode(event: object, project: object, source?: object): EventTranslation;
export function generateEventScripts(project: object, source?: object, options?: { includeUnvalidated?: boolean }): GeneratedEventScripts;
export function previewEventCode(project: object, source?: object): EventCodePreview[];
export function mergeGeneratedBlock(existingSource: string | undefined, block: string | null): string;
export function applyEventScripts(project: object, source?: object): { applied: number; removed: number; events: number; skipped: GeneratedEventScripts["skipped"]; diagnostics: EventCodeDiagnostic[] };
export function projectWithEventCode<T extends object>(project: T): { project: T; report: ReturnType<typeof applyEventScripts> };
