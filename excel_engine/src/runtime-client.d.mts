export class RunAppRuntimeError extends Error {
  status: number; payload: unknown;
}
export class RunAppRuntimeClient {
  constructor(options?: Record<string, any>);
  static cloud(options?: Record<string, any>): RunAppRuntimeClient;
  static local(options: {url: string; runnerToken: string; [key: string]: any}): RunAppRuntimeClient;
  createPackage(file: File | Blob, options?: {title?: string}): Promise<Blob>;
  createSession(file: File | Blob): Promise<any>;
  attachCloudSession(sessionId: string): Promise<any>;
  attachLocalRunner(options: {url: string; runnerToken: string}): Promise<any>;
  state(): Promise<any>;
  recalculate(edits?: Record<string, unknown>): Promise<any>;
  executeMacro(macro: string, options?: Record<string, any>): Promise<any>;
  executeAction(action: Record<string, any>, options?: Record<string, any>): Promise<any>;
  formEvent(form: string, proc: string, options?: Record<string, any>): Promise<any>;
  close(): Promise<void>;
}
export function createRunAppRuntimeClient(options?: Record<string, any>): RunAppRuntimeClient;
