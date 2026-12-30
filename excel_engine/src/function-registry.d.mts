export interface FunctionMeta { excel: string; fr: string; category: string; doc: string; min: number; max: number; lazy: boolean; rawErrors: boolean; volatile: boolean }
export const KNOWN_UNSUPPORTED: Map<string, string>;
export function getFunction(name: string): (FunctionMeta & { impl: (...args: unknown[]) => unknown }) | undefined;
export function isExecutableFunction(name: string): boolean;
export function frenchName(name: string): string | null;
export function executableFunctionNames(): string[];
export function functionCatalog(): FunctionMeta[];
