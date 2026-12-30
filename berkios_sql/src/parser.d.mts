export interface BerkiosSqlCommand {
  action: string;
  object: string;
  name?: string;
  database?: string | null;
  sql: string;
}
export interface BerkiosModelColumn {
  name: string;
  sqlType: string;
  type: "number" | "string" | "boolean" | "unknown";
  nullable: boolean;
  primaryKey: boolean;
  unique: boolean;
  default: string | null;
  reference: { table: string; column: string; onDelete: string | null } | null;
}
export interface BerkiosModel {
  name: string;
  database: string | null;
  columns: BerkiosModelColumn[];
  foreignKeys: Array<{ local: string[]; table: string; remote: string[]; onDelete: string | null }>;
}
export interface BerkiosModelsDocument {
  format: "berkios-models/v1";
  generatedAt: string;
  models: BerkiosModel[];
  typescript: string;
}
export function parse(source: string): any[];
export function compile(source: string): BerkiosSqlCommand[];
export function generateModels(source: string): BerkiosModelsDocument;
export function migrationChecksum(source: string): string;
export function applyMigration(args: { id: string; source: string; connection?: Record<string, unknown>; Client?: unknown }): Promise<{ id: string; checksum: string; alreadyApplied: boolean; statements: number }>;
