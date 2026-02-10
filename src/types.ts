/**
 * Type definitions for DB Sync UI
 */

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

export interface OutputLine {
  type: "stdout" | "stderr" | "info" | "exit";
  data: string;
  timestamp: number;
}

export interface RunningProcess {
  proc: ReturnType<typeof Bun.spawn>;
  script: string;
  startedAt: Date;
  output: OutputLine[];
  exitCode?: number;
}

export interface WebSocketData {
  scriptName: string;
}

export interface DumpFile {
  name: string;
  path: string;
  size: number;
  modified: string;
}
