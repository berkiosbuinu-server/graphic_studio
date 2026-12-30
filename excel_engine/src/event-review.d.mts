export interface EventReviewRow {
  id: string | null; name: string; trigger: string; triggerLabel: string; status: string; sourceFile: string | null; sourceLine: number | null;
  componentName: string | null; componentId: string | null; componentStatus: string; needsComponent: boolean; componentOptions: Array<{ id: string; label: string }>;
  actions: string[]; invalidActions: number; diagnostics: string[]; note: string; canEnable: boolean; blockedReason: string; exportable: boolean; code: string;
}
export interface ProcedureReviewRow { name: string; status: string; sourceFile: string | null; sourceLine: number | null; actions: string[]; invalidActions: number; diagnostics: string[]; canEnable: boolean; blockedReason: string }
export interface EventReview { events: EventReviewRow[]; procedures: ProcedureReviewRow[]; summary: { events: number; enabled: number; needsReview: number; disabled: number; procedures: number; proceduresEnabled: number } }
export function describeAction(action: unknown): string;
export function buildEventReview(project: object, source?: object): EventReview;
export function setExcelEventState(project: object, eventId: string, state: "enabled" | "disabled"): { id: string; status: string };
export function setExcelProcedureState(project: object, name: string, state: "enabled" | "disabled"): { name: string; status: string };
export function associateExcelEvent(project: object, eventId: string, componentId: string, source?: object): unknown;
