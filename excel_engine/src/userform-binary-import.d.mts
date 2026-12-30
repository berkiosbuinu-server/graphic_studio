import type { OFormsDesigner } from './msforms-designer.mjs';
import type { ParsedUserForm } from './userform-parser.mjs';
import type { VbaProjectResult } from './vba-project-reader.mjs';

export interface BinaryUserFormDiagnostic { severity?: 'info' | 'warning' | 'error'; code?: string; message?: string; form?: string; [key: string]: unknown }
export interface BinaryUserFormEntry {
  /** Formulaire reconstruit (même forme que `parseUserForm`), ou null si le designer n'a pas pu être lu. */
  parsed: (ParsedUserForm & { origin?: string; designerPresent?: boolean; designerDecoded?: boolean; designerComplete?: boolean; backgroundPicture?: { format: string; width: number | null; height: number | null; byteLength: number } }) | null;
  decoded: OFormsDesigner;
  /** Vrai seulement si tous les contrôles sont décodés et qu'aucun avertissement ne subsiste. */
  complete: boolean;
  emitted: string[];
  skipped: Array<{ index: number; name: string | null; type: string }>;
  diagnostics: BinaryUserFormDiagnostic[];
}
export interface BinaryUserFormSummary { name: string; decoded: boolean; complete: boolean; controlsRebuilt: number; controlsSkipped: number }
export function decodeBinaryUserForms(vbaExtraction: Pick<VbaProjectResult, 'designers' | 'modules'> & { project?: { codepage?: number } | null; ok?: boolean }): {
  /** Clé : nom du formulaire en minuscules. */
  forms: Map<string, BinaryUserFormEntry>;
  /** Avertissements/erreurs seulement (les infos restent dans chaque entrée). */
  diagnostics: BinaryUserFormDiagnostic[];
  summary: BinaryUserFormSummary[];
};
