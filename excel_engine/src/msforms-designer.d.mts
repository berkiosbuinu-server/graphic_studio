export interface OFormsDiagnostic { severity: 'info' | 'warning' | 'error'; code: string; message: string; control?: string; site?: number; bits?: number[]; classIndex?: number }
export interface OFormsFont { decoded: boolean; name?: string | null; effects?: number; heightRaw?: number | null; charset?: number | null; pitchAndFamily?: number | null; paragraphAlign?: number | null; weight?: number | null; bold?: boolean; /** Indicatif (hypothèse HiMetric non vérifiée), au quart de point. */ sizePt?: number | null; sizeVerified?: false; maskHex?: string }
export interface OFormsPicture { format: 'jpeg' | 'png' | 'gif' | 'bmp' | 'metafile' | 'unknown'; byteLength: number; width: number | null; height: number | null; bytes: Uint8Array | null }
export interface OFormsControl {
  index: number; id: number | null; name: string | null;
  /** « Unknown » tant que la classe n'a pas été vérifiée sur un fichier réel (vérifiées : Label, TextBox, CommandButton). */
  type: 'Label' | 'TextBox' | 'CommandButton' | 'Unknown';
  classIndex: number | null; depth: number; tabIndex: number | null;
  /** HiMetric (1/100 mm). */
  left: number | null; top: number | null; width: number | null; height: number | null;
  caption: string | null; font: OFormsFont | null; bitFlags: number | null; objectStreamSize: number;
  properties: Record<string, unknown>; unverified: string[]; decoded: boolean;
  rawSiteBase64: string; rawObjectBase64?: string;
}
export interface OFormsDesigner {
  ok: boolean; formName: string | null;
  form: { guid: string | null; props: Record<string, string | number>; propOrder: string[]; propRaw: Record<string, string>; caption: string | null; clientWidthTwips: number | null; clientHeightTwips: number | null };
  font: { version: number; name: string; sizePt: number; weight: number; charset: number; bold: boolean; italic: boolean; underline: boolean; strikeout: boolean } | null;
  picture: OFormsPicture | null; controls: OFormsControl[];
  formHeader: { version: string; cb: number; propMaskHex: string; dataBlockHex: string } | null;
  designExtraBase64: string | null; diagnostics: OFormsDiagnostic[];
}
export function hiMetricToPoints(value: number): number;
export function hiMetricToPx(value: number): number;
export function parseVbFrame(input: Uint8Array | ArrayBuffer | string | null | undefined): { guid: string | null; name: string | null; props: Record<string, string | number>; order: string[]; raw: Record<string, string> };
export function decodeMsFormsDesigner(streams: { f?: Uint8Array | ArrayBuffer; o?: Uint8Array | ArrayBuffer; vbFrame?: Uint8Array | ArrayBuffer | string }, options?: { codepage?: number; includePictureBytes?: boolean; formName?: string }): OFormsDesigner;
export function decodeUserFormDesigners(designers?: Array<{ formName: string; path: string; content: Uint8Array | string }>, options?: { codepage?: number; includePictureBytes?: boolean }): Map<string, OFormsDesigner>;
export function buildFrmSource(decoded: OFormsDesigner, options?: { codeBehind?: string }): { source: string; emitted: string[]; skipped: Array<{ index: number; name: string | null; type: string }> };
