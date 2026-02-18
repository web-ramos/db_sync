/**
 * Type definitions for DB Sync UI
 */

// === Legacy types (kept for migration compatibility) ===

export interface Script {
  name: string;
  path: string;
  size: number;
  modified: string;
  meta?: ScriptMeta;
}

export interface ScriptMeta {
  name: string;
  description: string;
  source: string | null;
  target: string | null;
  dangerous: boolean;
}

export interface DatabaseConfig {
  name: string;
  type: "PROD" | "LOCAL";
  status: "ACTIVE" | "DEACTIVATED";
  host: string;
  port?: number;
  user: string;
  password: string;
  database?: string;
  databases?: string;
}

export interface ConfigData {
  scripts: Record<string, ScriptMeta>;
  databases: Record<string, DatabaseConfig>;
}

// === WebSocket / Process types ===

export interface OutputLine {
  type: "stdout" | "stderr" | "info" | "exit" | "phase_start" | "phase_end";
  data: string;
  timestamp: number;
  phaseId?: number;
  phaseName?: string;
  exitCode?: number;
}

export interface RunningProcess {
  proc: ReturnType<typeof Bun.spawn>;
  script: string;
  startedAt: Date;
  output: OutputLine[];
  exitCode?: number;
  runId?: number;
}

export interface WebSocketData {
  scriptId: string;
  phases?: string;
  dumpId?: string;
}

export interface DumpFile {
  name: string;
  path: string;
  size: number;
  modified: string;
  dump_id?: number;
  script_id?: number;
  script_name?: string;
  source_db?: string;
  run_id?: number;
}

// === SQLite record types ===

export interface DatabaseRecord {
  id: string;
  name: string;
  type: "PROD" | "LOCAL";
  status: "ACTIVE" | "DEACTIVATED";
  host: string;
  port: number | null;
  user: string;
  password: string;
  database: string | null;
  databases: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScriptRecord {
  id: number;
  name: string;
  description: string;
  source_db: string | null;
  target_db: string | null;
  dangerous: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PhaseRecord {
  id: number;
  script_id: number;
  phase_order: number;
  phase_type: "dump" | "backup" | "import" | "transform" | "custom";
  name: string;
  content: string;
  enabled: number;
  created_at: string;
  updated_at: string;
}

export interface ScriptVariableRecord {
  id: number;
  script_id?: number;
  var_name: string;
  var_value: string;
  description: string;
  sensitive: number;
}

export interface ScriptWithPhases extends ScriptRecord {
  phases: PhaseRecord[];
  variables: ScriptVariableRecord[];
}

export interface RunRecord {
  id: number;
  script_id: number;
  started_at: string;
  finished_at: string | null;
  exit_code: number | null;
  status: "running" | "completed" | "failed" | "killed";
  phases_run: string | null;
  triggered_by: string;
}

export interface PhaseRunRecord {
  id: number;
  run_id: number;
  phase_id: number;
  phase_order: number;
  started_at: string;
  finished_at: string | null;
  exit_code: number | null;
  status: "pending" | "running" | "completed" | "failed" | "skipped" | "killed";
}

export interface DumpRecord {
  id: number;
  filename: string;
  filepath: string;
  source_db: string | null;
  script_id: number | null;
  run_id: number | null;
  phase_id: number | null;
  size_bytes: number | null;
  created_at: string;
  deleted_at: string | null;
}

export interface BackupRecord {
  id: number;
  filename: string;
  filepath: string;
  target_db: string | null;
  script_id: number | null;
  run_id: number | null;
  size_bytes: number | null;
  created_at: string;
  superseded_by: number | null;
}
