export interface VbaBindingDiagnostic { severity: 'info' | 'warning' | 'error'; code: string; message: string; [key: string]: unknown }
export interface VbaBindingSummary { procedures: number; complete: number; incomplete: string[]; bindings: number; unbound: number }
export interface VbaComponentCode { version: number; generator: string; executesSource: false; modules: Array<Record<string, unknown>>; bindings: Array<Record<string, unknown>>; unbound: Array<Record<string, unknown>>; interfaces: Array<Record<string, unknown>>; diagnostics: VbaBindingDiagnostic[]; summary: VbaBindingSummary }
export function parseMacroReference(raw: unknown): { module?: string; name: string } | null;
export function bindVbaMacros(project: Record<string, any>, options?: Record<string, unknown>): VbaComponentCode;
export function renderBindingReport(project: Record<string, any>): string;
