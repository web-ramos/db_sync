/**
 * WebSocket handlers for script execution
 */

import { join } from "node:path";
import { SCRIPTS_DIR } from "./config";
import { databasesToEnv, loadConfig } from "./services/config";
import { appendOutput, deleteProcess, getProcess, killProcess, setProcess } from "./services/process";
import type { OutputLine, WebSocketData } from "./types";

/**
 * Send a message via WebSocket and buffer it for reconnect
 */
function sendAndBuffer(ws: { send: (data: string) => void }, scriptName: string, line: OutputLine): void {
  appendOutput(scriptName, line);
  ws.send(JSON.stringify(line));
}

/**
 * WebSocket handler configuration for Bun.serve
 */
export const websocketHandlers = {
  async open(ws: { data: WebSocketData; send: (data: string) => void; close: () => void }) {
    const { scriptName } = ws.data;

    // Check if script is already running (reconnect scenario)
    const existing = getProcess(scriptName);
    if (existing) {
      // Send buffered output history
      ws.send(JSON.stringify({ type: "history", lines: existing.output }));

      // If process already exited, send exit code
      if (existing.exitCode !== undefined) {
        ws.send(JSON.stringify({ type: "exit", code: existing.exitCode }));
        ws.close();
      }
      return;
    }

    const infoLine: OutputLine = { type: "info", data: `Starting: ${scriptName}`, timestamp: Date.now() };
    ws.send(JSON.stringify(infoLine));

    const scriptPath = join(SCRIPTS_DIR, scriptName);

    // Load config and convert databases to env vars
    let envVars: Record<string, string> = { ...process.env } as Record<string, string>;

    try {
      const config = await loadConfig();
      const dbEnv = databasesToEnv(config.databases);
      envVars = { ...envVars, ...dbEnv };
    } catch (error) {
      sendAndBuffer(ws, scriptName, {
        type: "stderr",
        data: `Warning: Could not load config: ${error}\n`,
        timestamp: Date.now(),
      });
    }

    const proc = Bun.spawn(["bash", scriptPath], {
      env: envVars,
      cwd: SCRIPTS_DIR,
      stdout: "pipe",
      stderr: "pipe",
    });

    setProcess(scriptName, {
      proc,
      script: scriptName,
      startedAt: new Date(),
      output: [infoLine],
    });

    // Stream stdout
    (async () => {
      const reader = proc.stdout.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sendAndBuffer(ws, scriptName, {
          type: "stdout",
          data: decoder.decode(value),
          timestamp: Date.now(),
        });
      }
    })();

    // Stream stderr
    (async () => {
      const reader = proc.stderr.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sendAndBuffer(ws, scriptName, {
          type: "stderr",
          data: decoder.decode(value),
          timestamp: Date.now(),
        });
      }
    })();

    // Handle process exit
    proc.exited.then((code) => {
      const proc = getProcess(scriptName);
      if (proc) {
        proc.exitCode = code;
        appendOutput(scriptName, { type: "exit", data: String(code), timestamp: Date.now() });
      }
      ws.send(JSON.stringify({ type: "exit", code }));
      ws.close();
      // Keep process in map for 60s so reconnecting clients can see the result
      setTimeout(() => deleteProcess(scriptName), 60_000);
    });
  },

  message(ws: { data: WebSocketData; send: (data: string) => void }, message: string | Buffer) {
    const { scriptName } = ws.data;
    const data = JSON.parse(String(message));

    if (data.action === "kill") {
      if (killProcess(scriptName)) {
        ws.send(JSON.stringify({ type: "info", data: "Process killed", timestamp: Date.now() }));
      }
    }
  },

  close(_ws: { data: WebSocketData }) {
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
    const scriptName = url.pathname.replace("/ws/run/", "");
    return server.upgrade(req, { data: { scriptName } });
  }

  return false;
}
