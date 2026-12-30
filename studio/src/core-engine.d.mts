export interface CoreFunction { name: string; params: unknown[]; visibility?: "public" | "private"; imported?: boolean; line?: number }
export interface CoreProgram { module: string; functions: CoreFunction[]; [key: string]: unknown }
export interface CoreParseOptions { filename?: string; resolveImport?: (specifier: string, importer?: string) => { filename: string; source: string } | null }
export function parseCore(source: string, options?: CoreParseOptions): CoreProgram;
export function checkCore(program: CoreProgram): unknown;
export function exportedFunctionNames(program: CoreProgram, options?: { own?: boolean }): string[];
export function resolveStartOrder(modules: Array<{ id: string; dependencies?: string[] }>): string[];
export const APPLICATION_HOOK_NAMES: Record<string, string[]>;
export interface ApplicationHostOptions { modules?: unknown[]; application?: unknown; target?: "client" | "serveur"; commands?: ((command: string, args: unknown[]) => unknown | Promise<unknown>) | null; timers?: unknown; log?: (entry: unknown) => void }
export interface ApplicationHost {
  order: string[];
  start(): Promise<unknown>;
  stop(): Promise<unknown>;
  call(moduleId: string, functionName: string, args?: unknown[], options?: { publicOnly?: boolean }): unknown;
  callAsync(moduleId: string, functionName: string, args?: unknown[], options?: { publicOnly?: boolean; maxSuspensions?: number }): Promise<unknown>;
  getState(key: string): unknown;
  [key: string]: unknown;
}
export function createApplicationHost(options?: ApplicationHostOptions): ApplicationHost;
