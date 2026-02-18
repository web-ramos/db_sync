/**
 * SQLite database service - single source of truth for all data
 */

import { Database } from "bun:sqlite";
import { DB_FILE } from "../config";
import type {
  BackupRecord,
  DatabaseRecord,
  DumpRecord,
  PhaseRecord,
  PhaseRunRecord,
  RunRecord,
  ScriptRecord,
  ScriptVariableRecord,
  ScriptWithPhases,
} from "../types";

/** Singleton database instance */
let _db: Database | null = null;

/** Get or create the singleton Database instance */
export function getDb(): Database {
  if (!_db) {
    _db = new Database(DB_FILE);
    _db.run("PRAGMA journal_mode = WAL;");
    _db.run("PRAGMA foreign_keys = ON;");
    initSchema(_db);
  }
  return _db;
}

/** Initialize with an external database (for testing with :memory:) */
export function setDb(db: Database): void {
  _db?.close();
  _db = db;
  _db.run("PRAGMA foreign_keys = ON;");
  initSchema(_db);
}

/** Close database (for graceful shutdown) */
export function closeDb(): void {
  _db?.close();
  _db = null;
}

/** Initialize schema (idempotent via IF NOT EXISTS) */
function initSchema(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version     INTEGER PRIMARY KEY,
      applied_at  TEXT NOT NULL DEFAULT (datetime('now')),
      description TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS databases (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      type       TEXT NOT NULL CHECK(type IN ('PROD', 'LOCAL')),
      status     TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'DEACTIVATED')),
      host       TEXT NOT NULL,
      port       INTEGER,
      user       TEXT NOT NULL,
      password   TEXT NOT NULL,
      database   TEXT,
      databases  TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS scripts (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      source_db   TEXT REFERENCES databases(id) ON UPDATE CASCADE,
      target_db   TEXT REFERENCES databases(id) ON UPDATE CASCADE,
      dangerous   INTEGER NOT NULL DEFAULT 0,
      sort_order  INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS script_phases (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      script_id   INTEGER NOT NULL REFERENCES scripts(id) ON DELETE CASCADE,
      phase_order INTEGER NOT NULL,
      phase_type  TEXT NOT NULL CHECK(phase_type IN ('dump', 'backup', 'import', 'transform', 'custom')),
      name        TEXT NOT NULL,
      content     TEXT NOT NULL DEFAULT '',
      enabled     INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(script_id, phase_order)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS script_variables (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      script_id   INTEGER NOT NULL REFERENCES scripts(id) ON DELETE CASCADE,
      var_name    TEXT NOT NULL,
      var_value   TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      sensitive   INTEGER NOT NULL DEFAULT 0,
      UNIQUE(script_id, var_name)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS global_variables (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      var_name    TEXT NOT NULL UNIQUE,
      var_value   TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      sensitive   INTEGER NOT NULL DEFAULT 0
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS runs (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      script_id    INTEGER NOT NULL REFERENCES scripts(id),
      started_at   TEXT NOT NULL DEFAULT (datetime('now')),
      finished_at  TEXT,
      exit_code    INTEGER,
      status       TEXT NOT NULL DEFAULT 'running' CHECK(status IN ('running', 'completed', 'failed', 'killed')),
      phases_run   TEXT,
      triggered_by TEXT NOT NULL DEFAULT 'manual'
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS phase_runs (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id      INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
      phase_id    INTEGER NOT NULL REFERENCES script_phases(id),
      phase_order INTEGER NOT NULL,
      started_at  TEXT NOT NULL DEFAULT (datetime('now')),
      finished_at TEXT,
      exit_code   INTEGER,
      status      TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'running', 'completed', 'failed', 'skipped', 'killed'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS dumps (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      filename    TEXT NOT NULL,
      filepath    TEXT NOT NULL,
      source_db   TEXT REFERENCES databases(id),
      script_id   INTEGER REFERENCES scripts(id),
      run_id      INTEGER REFERENCES runs(id),
      phase_id    INTEGER REFERENCES script_phases(id),
      size_bytes  INTEGER,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at  TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS backups (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      filename      TEXT NOT NULL,
      filepath      TEXT NOT NULL,
      target_db     TEXT REFERENCES databases(id),
      script_id     INTEGER REFERENCES scripts(id),
      run_id        INTEGER REFERENCES runs(id),
      size_bytes    INTEGER,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      superseded_by INTEGER REFERENCES backups(id)
    )
  `);

  // Indexes
  db.run("CREATE INDEX IF NOT EXISTS idx_phases_script ON script_phases(script_id, phase_order)");
  db.run("CREATE INDEX IF NOT EXISTS idx_vars_script ON script_variables(script_id)");
  db.run("CREATE INDEX IF NOT EXISTS idx_runs_script ON runs(script_id)");
  db.run("CREATE INDEX IF NOT EXISTS idx_runs_started ON runs(started_at DESC)");
  db.run("CREATE INDEX IF NOT EXISTS idx_phase_runs_run ON phase_runs(run_id, phase_order)");
  db.run("CREATE INDEX IF NOT EXISTS idx_dumps_source ON dumps(source_db)");
  db.run("CREATE INDEX IF NOT EXISTS idx_dumps_created ON dumps(created_at DESC)");
  db.run("CREATE INDEX IF NOT EXISTS idx_backups_target ON backups(target_db)");

  // Record schema version
  const current = db.query<{ v: number | null }, []>("SELECT MAX(version) as v FROM schema_version").get();
  if (!current || current.v === null || current.v < 1) {
    db.run("INSERT INTO schema_version (version, description) VALUES (1, 'Initial SQLite schema')");
  }

  // Migration v2: drop slug column from scripts (recreate table)
  const version = current?.v ?? 0;
  if (version < 2) {
    const cols = db.query<{ name: string }, []>("PRAGMA table_info(scripts)").all();
    if (cols.some((c) => c.name === "slug")) {
      db.run("ALTER TABLE scripts RENAME TO _scripts_old");
      db.run(`
        CREATE TABLE scripts (
          id          INTEGER PRIMARY KEY AUTOINCREMENT,
          name        TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          source_db   TEXT REFERENCES databases(id) ON UPDATE CASCADE,
          target_db   TEXT REFERENCES databases(id) ON UPDATE CASCADE,
          dangerous   INTEGER NOT NULL DEFAULT 0,
          sort_order  INTEGER NOT NULL DEFAULT 0,
          created_at  TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `);
      db.run(`
        INSERT INTO scripts (id, name, description, source_db, target_db, dangerous, sort_order, created_at, updated_at)
        SELECT id, name, description, source_db, target_db, dangerous, sort_order, created_at, updated_at
        FROM _scripts_old
      `);
      db.run("DROP TABLE _scripts_old");
    }
    db.run("INSERT INTO schema_version (version, description) VALUES (2, 'Drop slug column from scripts')");
  }
}

// ===========================
// Database (credentials) CRUD
// ===========================

export function getAllDatabases(): DatabaseRecord[] {
  return getDb().query<DatabaseRecord, []>("SELECT * FROM databases ORDER BY id").all();
}

export function getDatabase(id: string): DatabaseRecord | null {
  return getDb().query<DatabaseRecord, [string]>("SELECT * FROM databases WHERE id = ?").get(id) ?? null;
}

export function createDatabase(data: {
  id: string;
  name: string;
  type: string;
  status?: string;
  host: string;
  port?: number | null;
  user: string;
  password: string;
  database?: string | null;
  databases?: string | null;
}): void {
  getDb()
    .query(
      `INSERT INTO databases (id, name, type, status, host, port, user, password, database, databases)
     VALUES ($id, $name, $type, $status, $host, $port, $user, $password, $database, $databases)`,
    )
    .run({
      $id: data.id,
      $name: data.name,
      $type: data.type,
      $status: data.status || "ACTIVE",
      $host: data.host,
      $port: data.port || null,
      $user: data.user,
      $password: data.password,
      $database: data.database || null,
      $databases: data.databases || null,
    });
}

export function updateDatabase(
  id: string,
  data: Partial<Omit<DatabaseRecord, "id" | "created_at">>,
): boolean {
  const fields: string[] = [];
  const values: Record<string, unknown> = { $id: id };

  for (const [key, value] of Object.entries(data)) {
    if (key === "updated_at") continue;
    fields.push(`${key} = $${key}`);
    values[`$${key}`] = value;
  }

  if (fields.length === 0) return false;
  fields.push("updated_at = datetime('now')");

  const result = getDb()
    .prepare(`UPDATE databases SET ${fields.join(", ")} WHERE id = $id`)
    .run(values as Record<string, string | number | null>);
  return result.changes > 0;
}

export function deleteDatabase(id: string): boolean {
  const result = getDb().query("DELETE FROM databases WHERE id = ?").run(id);
  return result.changes > 0;
}

// ===========================
// Scripts CRUD
// ===========================

export function getAllScripts(): (ScriptRecord & { phase_count: number })[] {
  return getDb()
    .query<ScriptRecord & { phase_count: number }, []>(
      `SELECT s.*, COUNT(sp.id) as phase_count
     FROM scripts s
     LEFT JOIN script_phases sp ON sp.script_id = s.id
     GROUP BY s.id
     ORDER BY s.sort_order, s.name`,
    )
    .all();
}

export function getScript(id: number): ScriptRecord | null {
  return getDb().query<ScriptRecord, [number]>("SELECT * FROM scripts WHERE id = ?").get(id) ?? null;
}

export function getScriptWithPhases(id: number): ScriptWithPhases | null {
  const db = getDb();
  const script = db.query<ScriptRecord, [number]>("SELECT * FROM scripts WHERE id = ?").get(id);
  if (!script) return null;

  const phases = db
    .query<PhaseRecord, [number]>(
      "SELECT * FROM script_phases WHERE script_id = ? ORDER BY phase_order",
    )
    .all(script.id);

  const variables = db
    .query<ScriptVariableRecord, [number]>(
      "SELECT * FROM script_variables WHERE script_id = ? ORDER BY var_name",
    )
    .all(script.id);

  return { ...script, phases, variables };
}

export function createScript(data: {
  name: string;
  description?: string;
  source_db?: string | null;
  target_db?: string | null;
  dangerous?: boolean;
  sort_order?: number;
}): number {
  const result = getDb()
    .query(
      `INSERT INTO scripts (name, description, source_db, target_db, dangerous, sort_order)
     VALUES ($name, $description, $source_db, $target_db, $dangerous, $sort_order)`,
    )
    .run({
      $name: data.name,
      $description: data.description || "",
      $source_db: data.source_db || null,
      $target_db: data.target_db || null,
      $dangerous: data.dangerous ? 1 : 0,
      $sort_order: data.sort_order || 0,
    });
  return Number(result.lastInsertRowid);
}

export function updateScript(id: number, data: Record<string, unknown>): boolean {
  const fields: string[] = [];
  const values: Record<string, unknown> = { $id: id };

  for (const [key, value] of Object.entries(data)) {
    if (key === "id" || key === "created_at" || key === "updated_at") continue;
    const dbValue = typeof value === "boolean" ? (value ? 1 : 0) : value;
    fields.push(`${key} = $${key}`);
    values[`$${key}`] = dbValue;
  }

  if (fields.length === 0) return false;
  fields.push("updated_at = datetime('now')");

  const result = getDb()
    .prepare(`UPDATE scripts SET ${fields.join(", ")} WHERE id = $id`)
    .run(values as Record<string, string | number | null>);
  return result.changes > 0;
}

export function deleteScript(id: number): boolean {
  const result = getDb().query("DELETE FROM scripts WHERE id = ?").run(id);
  return result.changes > 0;
}

// ===========================
// Phases CRUD
// ===========================

export function getPhases(scriptId: number): PhaseRecord[] {
  return getDb()
    .query<PhaseRecord, [number]>(
      "SELECT * FROM script_phases WHERE script_id = ? ORDER BY phase_order",
    )
    .all(scriptId);
}

export function getPhase(id: number): PhaseRecord | null {
  return getDb().query<PhaseRecord, [number]>("SELECT * FROM script_phases WHERE id = ?").get(id) ?? null;
}

export function createPhase(scriptId: number, data: {
  phase_order: number;
  phase_type: string;
  name: string;
  content?: string;
  enabled?: boolean;
}): number {
  const result = getDb()
    .query(
      `INSERT INTO script_phases (script_id, phase_order, phase_type, name, content, enabled)
     VALUES ($script_id, $phase_order, $phase_type, $name, $content, $enabled)`,
    )
    .run({
      $script_id: scriptId,
      $phase_order: data.phase_order,
      $phase_type: data.phase_type,
      $name: data.name,
      $content: data.content || "",
      $enabled: data.enabled !== false ? 1 : 0,
    });
  return Number(result.lastInsertRowid);
}

export function updatePhase(id: number, data: Record<string, unknown>): boolean {
  const fields: string[] = [];
  const values: Record<string, unknown> = { $id: id };

  for (const [key, value] of Object.entries(data)) {
    if (key === "id" || key === "script_id" || key === "created_at" || key === "updated_at") continue;
    const dbValue = typeof value === "boolean" ? (value ? 1 : 0) : value;
    fields.push(`${key} = $${key}`);
    values[`$${key}`] = dbValue;
  }

  if (fields.length === 0) return false;
  fields.push("updated_at = datetime('now')");

  const result = getDb()
    .prepare(`UPDATE script_phases SET ${fields.join(", ")} WHERE id = $id`)
    .run(values as Record<string, string | number | null>);
  return result.changes > 0;
}

export function deletePhase(id: number): boolean {
  const result = getDb().query("DELETE FROM script_phases WHERE id = ?").run(id);
  return result.changes > 0;
}

export function reorderPhases(phases: { id: number; phase_order: number }[]): void {
  const db = getDb();
  const offset = db.query("UPDATE script_phases SET phase_order = phase_order + 10000 WHERE id = $id");
  const reorder = db.query("UPDATE script_phases SET phase_order = $order, updated_at = datetime('now') WHERE id = $id");
  const tx = db.transaction(() => {
    // First move all to temp offsets to avoid UNIQUE constraint
    for (const p of phases) {
      offset.run({ $id: p.id });
    }
    // Then set final order
    for (const p of phases) {
      reorder.run({ $id: p.id, $order: p.phase_order });
    }
  });
  tx();
}

// ===========================
// Variables CRUD
// ===========================

export function getScriptVariables(scriptId: number): ScriptVariableRecord[] {
  return getDb()
    .query<ScriptVariableRecord, [number]>(
      "SELECT * FROM script_variables WHERE script_id = ? ORDER BY var_name",
    )
    .all(scriptId);
}

export function saveScriptVariables(
  scriptId: number,
  variables: { var_name: string; var_value: string; description?: string; sensitive?: boolean }[],
): void {
  const db = getDb();
  const tx = db.transaction(() => {
    db.query("DELETE FROM script_variables WHERE script_id = ?").run(scriptId);
    const insert = db.query(
      `INSERT INTO script_variables (script_id, var_name, var_value, description, sensitive)
       VALUES ($script_id, $var_name, $var_value, $description, $sensitive)`,
    );
    for (const v of variables) {
      insert.run({
        $script_id: scriptId,
        $var_name: v.var_name,
        $var_value: v.var_value,
        $description: v.description || "",
        $sensitive: v.sensitive ? 1 : 0,
      });
    }
  });
  tx();
}

export function getGlobalVariables(): ScriptVariableRecord[] {
  return getDb()
    .query<ScriptVariableRecord, []>("SELECT * FROM global_variables ORDER BY var_name")
    .all();
}

export function saveGlobalVariables(
  variables: { var_name: string; var_value: string; description?: string; sensitive?: boolean }[],
): void {
  const db = getDb();
  const tx = db.transaction(() => {
    db.query("DELETE FROM global_variables").run();
    const insert = db.query(
      `INSERT INTO global_variables (var_name, var_value, description, sensitive)
       VALUES ($var_name, $var_value, $description, $sensitive)`,
    );
    for (const v of variables) {
      insert.run({
        $var_name: v.var_name,
        $var_value: v.var_value,
        $description: v.description || "",
        $sensitive: v.sensitive ? 1 : 0,
      });
    }
  });
  tx();
}

// ===========================
// Env builder (replaces databasesToEnv)
// ===========================

export function buildScriptEnv(scriptId: number): Record<string, string> {
  const db = getDb();

  // Database credentials
  const env: Record<string, string> = {};
  const dbs = getAllDatabases();
  for (const dbRec of dbs) {
    if (dbRec.status === "DEACTIVATED") continue;
    env[`${dbRec.id}_HOST`] = dbRec.host;
    env[`${dbRec.id}_USER`] = dbRec.user;
    env[`${dbRec.id}_PASSWORD`] = dbRec.password;
    if (dbRec.database) env[`${dbRec.id}_DATABASE`] = dbRec.database;
    if (dbRec.databases) env[`${dbRec.id}_DATABASES`] = dbRec.databases;
    if (dbRec.port) env[`${dbRec.id}_PORT`] = String(dbRec.port);
  }

  // Global variables
  const globals = db
    .query<{ var_name: string; var_value: string }, []>(
      "SELECT var_name, var_value FROM global_variables",
    )
    .all();
  for (const g of globals) env[g.var_name] = g.var_value;

  // Script-level variables (override globals)
  const scriptVars = db
    .query<{ var_name: string; var_value: string }, [number]>(
      "SELECT var_name, var_value FROM script_variables WHERE script_id = ?",
    )
    .all(scriptId);
  for (const v of scriptVars) env[v.var_name] = v.var_value;

  return env;
}

/** Build env from databases only (for backward compat) */
export function databasesToEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  const dbs = getAllDatabases();
  for (const dbRec of dbs) {
    if (dbRec.status === "DEACTIVATED") continue;
    env[`${dbRec.id}_HOST`] = dbRec.host;
    env[`${dbRec.id}_USER`] = dbRec.user;
    env[`${dbRec.id}_PASSWORD`] = dbRec.password;
    if (dbRec.database) env[`${dbRec.id}_DATABASE`] = dbRec.database;
    if (dbRec.databases) env[`${dbRec.id}_DATABASES`] = dbRec.databases;
    if (dbRec.port) env[`${dbRec.id}_PORT`] = String(dbRec.port);
  }
  return env;
}

// ===========================
// Runs CRUD
// ===========================

export function startRun(scriptId: number, phaseIds: number[]): number {
  const result = getDb()
    .query(
      "INSERT INTO runs (script_id, phases_run) VALUES ($scriptId, $phases)",
    )
    .run({ $scriptId: scriptId, $phases: JSON.stringify(phaseIds) });
  return Number(result.lastInsertRowid);
}

export function finishRun(runId: number, exitCode: number, status: string): void {
  getDb()
    .query("UPDATE runs SET finished_at = datetime('now'), exit_code = $code, status = $status WHERE id = $id")
    .run({ $id: runId, $code: exitCode, $status: status });
}

export function getRuns(limit = 50, offset = 0): RunRecord[] {
  return getDb()
    .query<RunRecord, [number, number]>(
      "SELECT * FROM runs ORDER BY started_at DESC LIMIT ? OFFSET ?",
    )
    .all(limit, offset);
}

export function getRunsByScript(scriptId: number, limit = 20): RunRecord[] {
  return getDb()
    .query<RunRecord, [number, number]>(
      "SELECT * FROM runs WHERE script_id = ? ORDER BY started_at DESC LIMIT ?",
    )
    .all(scriptId, limit);
}

export function getRun(id: number): (RunRecord & { phase_runs: PhaseRunRecord[] }) | null {
  const db = getDb();
  const run = db.query<RunRecord, [number]>("SELECT * FROM runs WHERE id = ?").get(id);
  if (!run) return null;

  const phaseRuns = db
    .query<PhaseRunRecord, [number]>(
      "SELECT * FROM phase_runs WHERE run_id = ? ORDER BY phase_order",
    )
    .all(id);

  return { ...run, phase_runs: phaseRuns };
}

// Phase runs
export function createPhaseRun(runId: number, phaseId: number, phaseOrder: number): number {
  const result = getDb()
    .query(
      "INSERT INTO phase_runs (run_id, phase_id, phase_order) VALUES ($runId, $phaseId, $order)",
    )
    .run({ $runId: runId, $phaseId: phaseId, $order: phaseOrder });
  return Number(result.lastInsertRowid);
}

export function updatePhaseRun(id: number, data: { status: string; exit_code?: number | null; finished_at?: string }): void {
  const db = getDb();
  if (data.finished_at) {
    db.query(
      "UPDATE phase_runs SET status = $status, exit_code = $code, finished_at = $at WHERE id = $id",
    ).run({ $id: id, $status: data.status, $code: data.exit_code ?? null, $at: data.finished_at });
  } else {
    db.query("UPDATE phase_runs SET status = $status WHERE id = $id")
      .run({ $id: id, $status: data.status });
  }
}

// ===========================
// Dumps CRUD
// ===========================

export function createDump(data: {
  filename: string;
  filepath: string;
  source_db: string | null;
  script_id: number | null;
  run_id: number | null;
  phase_id: number | null;
  size_bytes: number | null;
}): number {
  const result = getDb()
    .query(
      `INSERT INTO dumps (filename, filepath, source_db, script_id, run_id, phase_id, size_bytes)
       VALUES ($filename, $filepath, $source_db, $script_id, $run_id, $phase_id, $size_bytes)`,
    )
    .run({
      $filename: data.filename,
      $filepath: data.filepath,
      $source_db: data.source_db,
      $script_id: data.script_id,
      $run_id: data.run_id,
      $phase_id: data.phase_id,
      $size_bytes: data.size_bytes,
    });
  return Number(result.lastInsertRowid);
}

export function getAllDumps(): DumpRecord[] {
  return getDb()
    .query<DumpRecord, []>("SELECT * FROM dumps WHERE deleted_at IS NULL ORDER BY created_at DESC")
    .all();
}

export function getDump(id: number): DumpRecord | null {
  return getDb()
    .query<DumpRecord, [number]>("SELECT * FROM dumps WHERE id = ? AND deleted_at IS NULL")
    .get(id) ?? null;
}

export function getDumpsByScript(scriptId: number): DumpRecord[] {
  return getDb()
    .query<DumpRecord, [number]>(
      "SELECT * FROM dumps WHERE script_id = ? AND deleted_at IS NULL ORDER BY created_at DESC",
    )
    .all(scriptId);
}

export function softDeleteDump(id: number): boolean {
  const result = getDb()
    .query("UPDATE dumps SET deleted_at = datetime('now') WHERE id = ? AND deleted_at IS NULL")
    .run(id);
  return result.changes > 0;
}
