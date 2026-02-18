import { beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { setDb } from "./services/database";
import { handleWebSocketUpgrade } from "./websocket";

describe("WebSocket", () => {
  describe("handleWebSocketUpgrade", () => {
    test("upgrades /ws/run/:id requests", () => {
      let upgradedData: unknown = null;
      const req = new Request("http://localhost:3000/ws/run/42");
      const server = {
        upgrade: (_req: Request, opts: { data: unknown }) => {
          upgradedData = opts.data;
          return true;
        },
      };

      const result = handleWebSocketUpgrade(req, server);

      expect(result).toBe(true);
      expect(upgradedData).toEqual({ scriptId: "42", phases: undefined });
    });

    test("passes phases query param to WebSocket data", () => {
      let upgradedData: unknown = null;
      const req = new Request("http://localhost:3000/ws/run/7?phases=1,3,5");
      const server = {
        upgrade: (_req: Request, opts: { data: unknown }) => {
          upgradedData = opts.data;
          return true;
        },
      };

      const result = handleWebSocketUpgrade(req, server);

      expect(result).toBe(true);
      expect(upgradedData).toEqual({ scriptId: "7", phases: "1,3,5" });
    });

    test("returns false for non-websocket paths", () => {
      const req = new Request("http://localhost:3000/api/scripts");
      const server = {
        upgrade: () => true,
      };

      const result = handleWebSocketUpgrade(req, server);

      expect(result).toBe(false);
    });

    test("returns false for root path", () => {
      const req = new Request("http://localhost:3000/");
      const server = {
        upgrade: () => true,
      };

      const result = handleWebSocketUpgrade(req, server);

      expect(result).toBe(false);
    });

    test("handles numeric script ids", () => {
      let upgradedData: unknown = null;
      const req = new Request("http://localhost:3000/ws/run/123");
      const server = {
        upgrade: (_req: Request, opts: { data: unknown }) => {
          upgradedData = opts.data;
          return true;
        },
      };

      const result = handleWebSocketUpgrade(req, server);

      expect(result).toBe(true);
      expect(upgradedData).toEqual({ scriptId: "123", phases: undefined });
    });

    test("handles empty phases param", () => {
      let upgradedData: unknown = null;
      const req = new Request("http://localhost:3000/ws/run/5?phases=");
      const server = {
        upgrade: (_req: Request, opts: { data: unknown }) => {
          upgradedData = opts.data;
          return true;
        },
      };

      const result = handleWebSocketUpgrade(req, server);

      expect(result).toBe(true);
      expect(upgradedData).toEqual({ scriptId: "5", phases: undefined });
    });
  });

  describe("websocketHandlers.open - script not found", () => {
    beforeEach(() => {
      const db = new Database(":memory:");
      db.run("PRAGMA foreign_keys = ON;");
      setDb(db);
    });

    test("sends error when script not found", async () => {
      const { websocketHandlers } = await import("./websocket");
      const sent: string[] = [];
      let closed = false;

      const ws = {
        data: { scriptId: "999" },
        send: (data: string) => sent.push(data),
        close: () => { closed = true; },
      };

      await websocketHandlers.open(ws);

      expect(sent.length).toBe(1);
      const msg = JSON.parse(sent[0]);
      expect(msg.type).toBe("stderr");
      expect(msg.data).toContain("Script not found");
      expect(closed).toBe(true);
    });
  });

  describe("websocketHandlers.open - no phases", () => {
    beforeEach(() => {
      const db = new Database(":memory:");
      db.run("PRAGMA foreign_keys = ON;");
      setDb(db);
    });

    test("sends error when script has no phases", async () => {
      const { websocketHandlers } = await import("./websocket");

      const { createScript } = await import("./services/database");
      const id = createScript({ name: "Empty Script" });

      const sent: string[] = [];
      let closed = false;

      const ws = {
        data: { scriptId: String(id) },
        send: (data: string) => sent.push(data),
        close: () => { closed = true; },
      };

      await websocketHandlers.open(ws);

      expect(sent.length).toBe(1);
      const msg = JSON.parse(sent[0]);
      expect(msg.type).toBe("stderr");
      expect(msg.data).toContain("No phases");
      expect(closed).toBe(true);
    });
  });

  describe("websocketHandlers.message", () => {
    test("handles kill action", async () => {
      const { websocketHandlers } = await import("./websocket");
      const sent: string[] = [];

      const ws = {
        data: { scriptId: "999" },
        send: (data: string) => sent.push(data),
        close: () => {},
      };

      websocketHandlers.message(ws, JSON.stringify({ action: "kill" }));

      expect(sent.length).toBe(0);
    });
  });
});
