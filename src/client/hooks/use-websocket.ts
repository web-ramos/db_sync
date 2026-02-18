/** WebSocket hook for script execution */

import { appendLine, clearTerminal, running, setLines } from "../store/scripts";
import type { OutputLine } from "../types";

let ws: WebSocket | null = null;

export function connectWebSocket(scriptId: number, phaseIds: number[], dumpId?: number): void {
  disconnect();
  clearTerminal();
  running.value = true;

  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const params = new URLSearchParams();
  if (phaseIds.length > 0) params.set("phases", phaseIds.join(","));
  if (dumpId) params.set("dumpId", String(dumpId));
  const qs = params.toString() ? `?${params.toString()}` : "";
  ws = new WebSocket(`${protocol}//${location.host}/ws/run/${scriptId}${qs}`);

  ws.onmessage = (ev) => {
    try {
      const msg: OutputLine = JSON.parse(ev.data);
      if (msg.type === "history" && msg.lines) {
        setLines(msg.lines);
      } else if (msg.type === "exit") {
        running.value = false;
      } else {
        appendLine(msg);
      }
    } catch {
      // ignore non-JSON messages
    }
  };

  ws.onclose = () => {
    running.value = false;
    ws = null;
  };

  ws.onerror = () => {
    running.value = false;
  };
}

export function disconnect(): void {
  if (ws) {
    ws.close();
    ws = null;
  }
}

export function sendKill(): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ action: "kill" }));
  }
}
