export interface VbaDiagnostic { severity: 'info' | 'warning' | 'error'; code: string; message: string; module?: string }
export interface VbaModule {
  name: string;
  streamName: string;
  kind: 'standard' | 'class' | 'document' | 'form';
  /** Nom de fichier d'export suggéré (.bas, .cls, .frm), dédoublonné et assaini. */
  fileName: string;
  /** Source VBA décodée (page de code du projet), fins de ligne normalisées en \n. */
  source: string;
  /** Faux pour un module qui ne contient que des Attribute/Option/commentaires (feuilles vides). */
  hasCode: boolean;
  textOffset: number;
  readOnly: boolean;
  private: boolean;
  /** Indique si un stockage de designer UserForm existe dans le conteneur CFB. */
  designerPresent: boolean;
  /** Flux binaires bruts du designer, conservés sans interprétation. */
  designerStreams: Array<{ path: string; content: Uint8Array }>; 
}
export interface VbaProjectInfo { name: string | null; codepage: number; encoding: string; locked: boolean; references: Array<{ name: string | null; libid: string | null }>; constants: string | null }
export interface VbaProjectResult { ok: boolean; project: VbaProjectInfo | null; modules: VbaModule[]; designers: Array<{ formName: string; path: string; content: Uint8Array }>; diagnostics: VbaDiagnostic[] }
export function readVbaProject(input: Uint8Array | ArrayBuffer, options?: { maxModuleBytes?: number }): VbaProjectResult;
export function hasExecutableCode(source: string): boolean;
