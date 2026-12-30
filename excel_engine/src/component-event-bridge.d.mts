/** Déclarations du pont événements Excel <-> composants (voir component-event-bridge.mjs). */
export interface ComponentLike { id: string; name?: string; text?: string; visible?: boolean; disabled?: boolean; props?: Record<string, unknown>; [key: string]: unknown }
export interface InterfaceLike { id?: string; name?: string; sourceForm?: string; widgets?: ComponentLike[]; [key: string]: unknown }
export interface ComponentInteraction { componentId: string; event: "click" | "change" | "input" | (string & {}); value?: unknown }
export interface ComponentChange { componentId: string; property: string; from: unknown; to: unknown }
export interface ComponentEventResult {
  status: "ok" | "ignored" | "invalid";
  trigger?: string;
  reason?: string;
  validation?: unknown;
  write?: { sheet: string; cell: string; previous: unknown; value: unknown } | null;
  changes: ComponentChange[];
  messages: string[];
  dispatches: unknown[];
  pending: Array<string | null>;
}
export function handleComponentEvent(project: object, source: object | InterfaceLike[], interaction: ComponentInteraction, options?: { recalculateAfterEvent?: boolean }): ComponentEventResult;
export function linkExcelEventsToComponents(project: object, source?: object): { resolved: number; unresolved: number; ambiguous: number; skipped: number; diagnostics: Array<{ code: string; message: string; eventId: string | null }> };
export function bindExcelEventToComponent(project: object, eventId: string, componentId: string, source?: object): unknown;
export function describeExcelEventLinks(project: object): Array<Record<string, unknown>>;
export function collectInterfaceComponents(source: object | InterfaceLike[]): ComponentLike[];
export function normalizeComponentName(value: unknown): string;
