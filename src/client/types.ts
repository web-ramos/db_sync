/** Frontend API types */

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
  phase_count?: number;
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
  script_name?: string;
  started_at: string;
  finished_at: string | null;
  exit_code: number | null;
  status: "running" | "completed" | "failed" | "killed";
  phases_run: string | null;
  triggered_by: string;
  phase_runs?: PhaseRunRecord[];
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

export interface OutputLine {
  type: "stdout" | "stderr" | "info" | "exit" | "phase_start" | "phase_end" | "history";
  data: string;
  timestamp: number;
  phaseId?: number;
  phaseName?: string;
  exitCode?: number;
  lines?: OutputLine[];
}

export type Tab = "scripts" | "editor" | "credentials" | "runs" | "dumps";
