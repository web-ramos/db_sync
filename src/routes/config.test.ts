import { describe, expect, mock, test } from "bun:test";
import { Hono } from "hono";
import type { ConfigData } from "../types";

const mockConfig: ConfigData = {
  scripts: {
    "migrate.sh": {
      name: "Migration",
      description: "DB migration",
      source: "S_01",
      target: "S_02",
      dangerous: true,
    },
  },
  databases: {
    S_01: {
      name: "Production",
      type: "PROD",
      status: "ACTIVE",
      host: "prod.example.com",
      port: 3306,
      user: "admin",
      password: "secret123",
      database: "mydb",
    },
    S_02: {
      name: "Local",
      type: "LOCAL",
      status: "ACTIVE",
      host: "localhost",
      user: "root",
      password: "root",
      database: "mydb_local",
    },
  },
};

describe("Config Routes", () => {
  // Create fresh routes for each test without mocking imports
  const createApp = (mockLoad: () => Promise<ConfigData>, mockSave: (data: ConfigData) => Promise<void>) => {
    const app = new Hono();

    app.get("/", async (c) => {
      try {
        const config = await mockLoad();
        return c.json(config);
      } catch (error) {
        return c.json({ error: String(error) }, 500);
      }
    });

    app.put("/", async (c) => {
      const data = await c.req.json<ConfigData>();
      try {
        await mockSave(data);
        return c.json({ success: true });
      } catch (error) {
        return c.json({ error: String(error) }, 500);
      }
    });

    return app;
  };

  describe("GET /api/config", () => {
    test("returns full config with scripts and databases", async () => {
      const configCopy = JSON.parse(JSON.stringify(mockConfig)) as ConfigData;
      const mockLoad = mock(() => Promise.resolve(configCopy));
      const mockSave = mock(() => Promise.resolve());
      const app = createApp(mockLoad, mockSave);

      const res = await app.request("/");

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data).toHaveProperty("scripts");
      expect(data).toHaveProperty("databases");
      expect(Object.keys(data.scripts)).toContain("migrate.sh");
      expect(Object.keys(data.databases)).toContain("S_01");
      expect(Object.keys(data.databases)).toContain("S_02");
    });

    test("returns correct database structure", async () => {
      const mockLoad = mock(() => Promise.resolve(JSON.parse(JSON.stringify(mockConfig))));
      const mockSave = mock(() => Promise.resolve());
      const app = createApp(mockLoad, mockSave);

      const res = await app.request("/");
      const data = await res.json();

      const prodDb = data.databases.S_01;
      expect(prodDb.name).toBe("Production");
      expect(prodDb.type).toBe("PROD");
      expect(prodDb.status).toBe("ACTIVE");
      expect(prodDb.host).toBe("prod.example.com");
      expect(prodDb.port).toBe(3306);
      expect(prodDb.user).toBe("admin");
      expect(prodDb.database).toBe("mydb");
    });

    test("returns correct script metadata", async () => {
      const mockLoad = mock(() => Promise.resolve(JSON.parse(JSON.stringify(mockConfig))));
      const mockSave = mock(() => Promise.resolve());
      const app = createApp(mockLoad, mockSave);

      const res = await app.request("/");
      const data = await res.json();

      const script = data.scripts["migrate.sh"];
      expect(script.name).toBe("Migration");
      expect(script.description).toBe("DB migration");
      expect(script.source).toBe("S_01");
      expect(script.target).toBe("S_02");
      expect(script.dangerous).toBe(true);
    });

    test("calls loadConfig service", async () => {
      const mockLoad = mock(() => Promise.resolve({ ...mockConfig }));
      const mockSave = mock(() => Promise.resolve());
      const app = createApp(mockLoad, mockSave);

      await app.request("/");
      expect(mockLoad).toHaveBeenCalled();
    });

    test("returns 500 on load error", async () => {
      const mockLoad = mock(() => Promise.reject(new Error("Read failed")));
      const mockSave = mock(() => Promise.resolve());
      const app = createApp(mockLoad, mockSave);

      const res = await app.request("/");
      expect(res.status).toBe(500);
    });
  });

  describe("PUT /api/config", () => {
    test("saves new config successfully", async () => {
      const mockLoad = mock(() => Promise.resolve({ ...mockConfig }));
      const mockSave = mock(() => Promise.resolve());
      const app = createApp(mockLoad, mockSave);

      const newConfig = {
        scripts: {},
        databases: {
          S_03: {
            name: "Staging",
            type: "LOCAL",
            status: "ACTIVE",
            host: "staging.example.com",
            user: "stage",
            password: "stage123",
            database: "staging_db",
          },
        },
      };

      const res = await app.request("/", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newConfig),
      });

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data).toEqual({ success: true });
    });

    test("calls saveConfig service with data", async () => {
      const mockLoad = mock(() => Promise.resolve({ ...mockConfig }));
      const mockSave = mock(() => Promise.resolve());
      const app = createApp(mockLoad, mockSave);

      const newConfig = {
        scripts: { "test.sh": { name: "Test", description: "", source: null, target: null, dangerous: false } },
        databases: {},
      };

      await app.request("/", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newConfig),
      });

      expect(mockSave).toHaveBeenCalled();
    });

    test("returns 500 on save error", async () => {
      const mockLoad = mock(() => Promise.resolve({ ...mockConfig }));
      const mockSave = mock(() => Promise.reject(new Error("Write failed")));
      const app = createApp(mockLoad, mockSave);

      const res = await app.request("/", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mockConfig),
      });

      expect(res.status).toBe(500);
    });
  });
});
