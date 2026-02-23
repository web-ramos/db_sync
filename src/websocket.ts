/**
 * WebSocket handlers for phase-by-phase script execution
 */

import { readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SCRIPTS_DIR } from "./config";
import {
  buildScriptEnv,
  createDump,
  createPhaseRun,
  finishRun,
  getDump,
  getScriptWithPhases,
  startRun,
  updatePhaseRun,
} from "./services/database";
import { appendOutput, deleteProcess, getProcess, killProcess, setProcess } from "./services/process";
import type { OutputLine, PhaseRecord, WebSocketData } from "./types";

type WS = { data: WebSocketData; send: (data: string) => void; close: () => void };

/**
 * Send a message via WebSocket and buffer it for reconnect
 */
function sendAndBuffer(ws: WS, processKey: string, line: OutputLine): void {
  appendOutput(processKey, line);
  ws.send(JSON.stringify(line));
}

/**
 * Write phase content to a temp shell script and return the path.
 * Loads shared env from previous phases and saves env for next phases.
 */
function writeTempScript(scriptId: number, phaseOrder: number, content: string, sharedEnvPath: string): string {
  const tmpPath = join(tmpdir(), `phase_${scriptId}_${phaseOrder}_${Date.now()}.sh`);

  // Strip duplicate shebang/set -e if content already has them
  let body = content;
  body = body.replace(/^#!\/bin\/bash\s*\n/, "");
  body = body.replace(/^set -e\s*\n/, "");

  const script = [
    "#!/bin/bash",
    "set -e",
    "",
    `# Load shared env from previous phases`,
    `[ -f "${sharedEnvPath}" ] && source "${sharedEnvPath}"`,
    "",
    body,
    "",
    `# Export all shell variables, then save for next phases`,
    `for __v in $(compgen -v); do export "$__v" 2>/dev/null; done`,
    `export -p | grep -v ' _=' | grep -v ' SHLVL=' | grep -v ' PWD=' | grep -v ' __v=' | grep -v ' BASH' | grep -v ' FUNCNAME=' | grep -v ' GROUPS=' | grep -v ' EUID=' | grep -v ' UID=' | grep -v ' PPID=' | grep -v 'declare -[^ ]*r' > "${sharedEnvPath}" 2>/dev/null || true`,
  ].join("\n");

  writeFileSync(tmpPath, script, { mode: 0o755 });
  return tmpPath;
}

/**
 * Parse phase IDs from query parameter.
 * Returns null if no filter (run all enabled phases).
 */
function parsePhaseFilter(phasesParam: string | undefined): Set<number> | null {
  if (!phasesParam) return null;
  const ids = phasesParam
    .split(",")
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((n) => !Number.isNaN(n));
  return ids.length > 0 ? new Set(ids) : null;
}

/**
 * Snapshot .sql files in SCRIPTS_DIR for diff-based dump tracking
 */
function snapshotSqlFiles(): Set<string> {
  try {
    return new Set(readdirSync(SCRIPTS_DIR).filter((f) => f.endsWith(".sql")));
  } catch {
    return new Set();
  }
}

/**
 * Track newly created .sql files after a dump phase
 */
function trackNewDumps(
  ws: WS,
  processKey: string,
  before: Set<string>,
  scriptId: number,
  runId: number,
  phaseId: number,
  sourceDb: string | null,
): void {
  const after = snapshotSqlFiles();
  for (const file of after) {
    if (!before.has(file)) {
      const filepath = join(SCRIPTS_DIR, file);
      try {
        const stat = statSync(filepath);
        const dumpId = createDump({
          filename: file,
          filepath,
          source_db: sourceDb,
          script_id: scriptId,
          run_id: runId,
          phase_id: phaseId,
          size_bytes: stat.size,
        });
        sendAndBuffer(ws, processKey, {
          type: "info",
          data: `Dump registered: ${file} (id: ${dumpId})`,
          timestamp: Date.now(),
          phaseId,
        });
      } catch {
        // Ignore stat errors for disappeared files
      }
    }
  }
}

/**
 * Execute phases sequentially, recording results in SQLite
 */
async function executePhases(
  ws: WS,
  processKey: string,
  scriptId: number,
  phases: PhaseRecord[],
  env: Record<string, string>,
  runId: number,
  sourceDb: string | null,
): Promise<void> {
  let overallExitCode = 0;
  const sharedEnvPath = join(tmpdir(), `shared_env_${scriptId}_${Date.now()}.env`);

  for (const phase of phases) {
    // Check if process was killed
    const running = getProcess(processKey);
    if (!running || running.exitCode !== undefined) {
      break;
    }

    // Snapshot .sql files before dump phases
    const sqlBefore = phase.phase_type === "dump" ? snapshotSqlFiles() : null;

    const phaseRunId = createPhaseRun(runId, phase.id, phase.phase_order);
    updatePhaseRun(phaseRunId, { status: "running" });

    // Send phase_start
    sendAndBuffer(ws, processKey, {
      type: "phase_start",
      data: phase.name,
      timestamp: Date.now(),
      phaseId: phase.id,
      phaseName: phase.name,
    });

    const tmpPath = writeTempScript(scriptId, phase.phase_order, phase.content, sharedEnvPath);

    try {
      const proc = Bun.spawn(["bash", tmpPath], {
        env,
        cwd: SCRIPTS_DIR,
        stdout: "pipe",
        stderr: "pipe",
      });

      // Update running process reference with current subprocess
      const current = getProcess(processKey);
      if (current) {
        current.proc = proc;
      }

      // Stream stdout
      const stdoutDone = (async () => {
        const reader = proc.stdout.getReader();
        const decoder = new TextDecoder();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sendAndBuffer(ws, processKey, {
            type: "stdout",
            data: decoder.decode(value),
            timestamp: Date.now(),
            phaseId: phase.id,
          });
        }
      })();

      // Stream stderr
      const stderrDone = (async () => {
        const reader = proc.stderr.getReader();
        const decoder = new TextDecoder();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sendAndBuffer(ws, processKey, {
            type: "stderr",
            data: decoder.decode(value),
            timestamp: Date.now(),
            phaseId: phase.id,
          });
        }
      })();

      const exitCode = await proc.exited;
      await Promise.all([stdoutDone, stderrDone]);

      // Send phase_end
      sendAndBuffer(ws, processKey, {
        type: "phase_end",
        data: String(exitCode),
        timestamp: Date.now(),
        phaseId: phase.id,
        phaseName: phase.name,
        exitCode,
      });

      // Record phase result
      const phaseStatus = exitCode === 0 ? "completed" : "failed";
      updatePhaseRun(phaseRunId, {
        status: phaseStatus,
        exit_code: exitCode,
        finished_at: new Date().toISOString(),
      });

      // Track new dumps after successful dump phase
      if (sqlBefore && exitCode === 0) {
        trackNewDumps(ws, processKey, sqlBefore, scriptId, runId, phase.id, sourceDb);
      }

      if (exitCode !== 0) {
        overallExitCode = exitCode;
        break;
      }
    } catch (error) {
      sendAndBuffer(ws, processKey, {
        type: "stderr",
        data: `Phase error: ${error}\n`,
        timestamp: Date.now(),
        phaseId: phase.id,
      });

      updatePhaseRun(phaseRunId, {
        status: "failed",
        exit_code: 1,
        finished_at: new Date().toISOString(),
      });

      overallExitCode = 1;
      break;
    } finally {
      try {
        unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  // Cleanup shared env file
  try {
    unlinkSync(sharedEnvPath);
  } catch {
    // Ignore
  }

  // Finalize run
  const runStatus = overallExitCode === 0 ? "completed" : "failed";
  finishRun(runId, overallExitCode, runStatus);

  // Update process tracking
  const proc = getProcess(processKey);
  if (proc) {
    proc.exitCode = overallExitCode;
    appendOutput(processKey, {
      type: "exit",
      data: String(overallExitCode),
      timestamp: Date.now(),
    });
  }

  ws.send(JSON.stringify({ type: "exit", code: overallExitCode }));
  ws.close();

  // Keep process in map for 60s for reconnecting clients
  setTimeout(() => deleteProcess(processKey), 60_000);
}

/**
 * WebSocket handler configuration for Bun.serve
 */
export const websocketHandlers = {
  async open(ws: WS) {
    const { scriptId, phases: phasesParam, dumpId: dumpIdParam } = ws.data;

    // Process key for tracking (string id)
    const processKey = scriptId;

    // Check if script is already running (reconnect scenario)
    const existing = getProcess(processKey);
    if (existing) {
      ws.send(JSON.stringify({ type: "history", lines: existing.output }));

      if (existing.exitCode !== undefined) {
        ws.send(JSON.stringify({ type: "exit", code: existing.exitCode }));
        ws.close();
      }
      return;
    }

    // Look up script and phases from SQLite
    const id = Number.parseInt(scriptId, 10);
    if (Number.isNaN(id)) {
      ws.send(JSON.stringify({ type: "stderr", data: `Invalid script id: ${scriptId}\n`, timestamp: Date.now() }));
      ws.close();
      return;
    }

    const script = getScriptWithPhases(id);
    if (!script) {
      ws.send(JSON.stringify({ type: "stderr", data: `Script not found: ${scriptId}\n`, timestamp: Date.now() }));
      ws.close();
      return;
    }

    // Resolve dumpId — if provided, skip dump phases and inject DUMP_FILE
    const parsedDumpId = dumpIdParam ? Number.parseInt(dumpIdParam, 10) : null;
    const dumpRecord = parsedDumpId ? getDump(parsedDumpId) : null;
    if (dumpIdParam && !dumpRecord) {
      ws.send(JSON.stringify({ type: "stderr", data: `Dump not found: ${dumpIdParam}\n`, timestamp: Date.now() }));
      ws.close();
      return;
    }

    // Filter phases based on query param
    const phaseFilter = parsePhaseFilter(phasesParam);
    let enabledPhases = script.phases.filter((p) => {
      if (!p.enabled) return false;
      if (phaseFilter && !phaseFilter.has(p.id)) return false;
      return true;
    });

    // If using existing dump, skip dump phases
    if (dumpRecord) {
      enabledPhases = enabledPhases.filter((p) => p.phase_type !== "dump");
    }

    if (enabledPhases.length === 0) {
      ws.send(JSON.stringify({ type: "stderr", data: "No phases to execute\n", timestamp: Date.now() }));
      ws.close();
      return;
    }

    // Build env from databases + global vars + script vars
    const scriptEnv = buildScriptEnv(script.id);
    const env: Record<string, string> = {
      ...(process.env as Record<string, string>),
      ...scriptEnv,
    };

    // Inject DUMP_FILE from existing dump
    if (dumpRecord) {
      env.DUMP_FILE = dumpRecord.filepath;
    }

    // Record run in SQLite
    const phaseIds = enabledPhases.map((p) => p.id);
    const runId = startRun(script.id, phaseIds);

    // Send info
    const phaseNames = enabledPhases.map((p) => p.name).join(", ");
    let infoMsg = `Starting: ${script.name} [${enabledPhases.length} phases: ${phaseNames}]`;
    if (dumpRecord) {
      infoMsg += ` (using dump: ${dumpRecord.filename})`;
    }
    const infoLine: OutputLine = {
      type: "info",
      data: infoMsg,
      timestamp: Date.now(),
    };
    ws.send(JSON.stringify(infoLine));

    // Register process (placeholder proc, will be updated per phase)
    const placeholder = Bun.spawn(["true"], { stdout: "pipe", stderr: "pipe" });
    setProcess(processKey, {
      proc: placeholder,
      script: processKey,
      startedAt: new Date(),
      output: [infoLine],
      runId,
    });

    // Execute phases sequentially
    executePhases(ws, processKey, script.id, enabledPhases, env, runId, script.source_db);
  },

  message(ws: WS, message: string | Buffer) {
    const { scriptId } = ws.data;
    const data = JSON.parse(String(message));

    if (data.action === "kill") {
      const proc = getProcess(scriptId);
      if (proc?.runId) {
        finishRun(proc.runId, -1, "killed");
      }

      if (killProcess(scriptId)) {
        ws.send(JSON.stringify({ type: "info", data: "Process killed", timestamp: Date.now() }));
      }
    }
  },

  close(_ws: WS) {
    // Do NOT kill process on WebSocket close — allow reconnect
  },
};

/**
 * Handle WebSocket upgrade request
 * Returns true if upgrade was successful
 */
export function handleWebSocketUpgrade(
  req: Request,
  server: { upgrade: (req: Request, options: { data: WebSocketData }) => boolean },
): boolean {
  const url = new URL(req.url);

  if (url.pathname.startsWith("/ws/run/")) {
    const scriptId = url.pathname.replace("/ws/run/", "");
    const phases = url.searchParams.get("phases") || undefined;
    const dumpId = url.searchParams.get("dumpId") || undefined;
    return server.upgrade(req, { data: { scriptId, phases, dumpId } });
  }

  return false;
}
