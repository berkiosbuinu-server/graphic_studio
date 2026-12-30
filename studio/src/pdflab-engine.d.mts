export interface PdfLabSpec { [key: string]: unknown }
export class PdfSession {
  spec: PdfLabSpec; bytes: Uint8Array | null; url: string | null; lastName: string;
  reset(title?: string): this;
  exec(action: string, args?: string[]): string | number | boolean | Promise<boolean> | void;
  build(): Uint8Array; revoke(): void; readonly pageCount: number;
}
export function buildDocument(spec: PdfLabSpec, options?: { invariant?: boolean }): Uint8Array;
export const PDF_ACTIONS: string[][];
export const PDFLAB_VERSION: string;
