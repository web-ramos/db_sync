/**
 * WebSocket handlers for script execution
 */

import { join } from "node:path";
import { SCRIPTS_DIR } from "./config";
import { databasesToEnv, loadConfig } from "./services/config";
import { deleteProcess, killProcess, setProcess } from "./services/process";
import type { WebSocketData } from "./types";

/**
 * WebSocket handler configuration for Bun.serve
 */
export const websocketHandlers = {
  async open(ws: { data: WebSocketData; send: (data: string) => void; close: () => void }) {
    const { scriptName } = ws.data;
    ws.send(JSON.stringify({ type: "info", message: `Starting: ${scriptName}` }));

    const scriptPath = join(SCRIPTS_DIR, scriptName);

    // Load config and convert databases to env vars
    let envVars: Record<string, string> = { ...process.env } as Record<string, string>;

    try {
      const config = await loadConfig();
      const dbEnv = databasesToEnv(config.databases);
      envVars = { ...envVars, ...dbEnv };
    } catch (error) {
      ws.send(JSON.stringify({ type: "stderr", data: `Warning: Could not load config: ${error}\n` }));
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
    });

    // Stream stdout
    (async () => {
      const reader = proc.stdout.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        ws.send(JSON.stringify({ type: "stdout", data: decoder.decode(value) }));
      }
    })();

    // Stream stderr
    (async () => {
      const reader = proc.stderr.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        ws.send(JSON.stringify({ type: "stderr", data: decoder.decode(value) }));
      }
    })();

    // Handle process exit
    proc.exited.then((code) => {
      deleteProcess(scriptName);
      ws.send(JSON.stringify({ type: "exit", code }));
      ws.close();
    });
  },

  message(ws: { data: WebSocketData; send: (data: string) => void }, message: string | Buffer) {
    const { scriptName } = ws.data;
    const data = JSON.parse(String(message));

    if (data.action === "kill") {
      if (killProcess(scriptName)) {
        ws.send(JSON.stringify({ type: "info", message: "Process killed" }));
      }
    }
  },

  close(ws: { data: WebSocketData }) {
    const { scriptName } = ws.data;
    killProcess(scriptName);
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
