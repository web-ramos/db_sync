/**
 * Zod schemas for data validation and type inference
 */

import * as z from "zod";

// === Enums ===

export const DatabaseType = z.enum(["PROD", "LOCAL"]);
export const DatabaseStatus = z.enum(["ACTIVE", "DEACTIVATED"]);
export const PhaseType = z.enum(["dump", "backup", "import", "transform", "custom"]);
export const RunStatus = z.enum(["running", "completed", "failed", "killed"]);
export const PhaseRunStatus = z.enum(["pending", "running", "completed", "failed", "skipped", "killed"]);

// === Database (credentials) ===

export const DatabaseSchema = z.object({
  id: z.string().min(1).regex(/^[A-Z][A-Z0-9_]*$/, "UPPER_SNAKE_CASE required"),
  name: z.string().min(1),
  type: DatabaseType,
  status: DatabaseStatus.default("ACTIVE"),
  host: z.string().min(1),
  port: z.number().int().positive().nullable().default(null),
  user: z.string().min(1),
  password: z.string(),
  database: z.string().nullable().default(null),
  databases: z.string().nullable().default(null),
});

export const DatabaseUpdateSchema = DatabaseSchema.omit({ id: true }).partial();

// === Script ===

export const ScriptSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
  source_db: z.string().nullable().default(null),
  target_db: z.string().nullable().default(null),
  dangerous: z.boolean().default(false),
  sort_order: z.number().int().default(0),
});

export const ScriptUpdateSchema = ScriptSchema.partial();

// === Phase ===

export const PhaseSchema = z.object({
  phase_order: z.number().int().positive(),
  phase_type: PhaseType,
  name: z.string().min(1),
  content: z.string().default(""),
  enabled: z.boolean().default(true),
});

export const PhaseUpdateSchema = PhaseSchema.partial();

// === Variables ===

export const ScriptVariableSchema = z.object({
  var_name: z.string().min(1).regex(/^[A-Z_][A-Z0-9_]*$/, "UPPER_SNAKE_CASE required"),
  var_value: z.string().default(""),
  description: z.string().default(""),
  sensitive: z.boolean().default(false),
});

export const GlobalVariableSchema = ScriptVariableSchema;

// === Batch operations ===

export const VariablesBatchSchema = z.array(ScriptVariableSchema);
export const PhaseReorderSchema = z.array(
  z.object({
    id: z.number().int().positive(),
    phase_order: z.number().int().positive(),
  }),
);

// === Inferred types ===

export type DatabaseInput = z.infer<typeof DatabaseSchema>;
export type DatabaseUpdateInput = z.infer<typeof DatabaseUpdateSchema>;
export type ScriptInput = z.infer<typeof ScriptSchema>;
export type ScriptUpdateInput = z.infer<typeof ScriptUpdateSchema>;
export type PhaseInput = z.infer<typeof PhaseSchema>;
export type PhaseUpdateInput = z.infer<typeof PhaseUpdateSchema>;
export type ScriptVariableInput = z.infer<typeof ScriptVariableSchema>;
export type GlobalVariableInput = z.infer<typeof GlobalVariableSchema>;
