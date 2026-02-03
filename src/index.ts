/**
 * DB Sync UI - Entry point
 * Bun server with Hono HTTP and WebSocket support
 */

import { app } from "./app";
import { PORT } from "./config";
import type { WebSocketData } from "./types";
import { handleWebSocketUpgrade, websocketHandlers } from "./websocket";

Bun.serve<WebSocketData>({
  port: PORT,
  fetch(req, server) {
    // WebSocket upgrade for script execution
    if (handleWebSocketUpgrade(req, server)) {
      return undefined;
    }

    // Handle regular HTTP requests via Hono
    return app.fetch(req, { ip: server.requestIP(req) });
  },
  websocket: websocketHandlers,
});

console.log(`DB Sync UI running at http://localhost:${PORT}`);
