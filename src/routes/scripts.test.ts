import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ConfigData, ScriptMeta } from "../types";

// Test data
const mockScriptContent = `#!/bin/bash
set -e
echo "Running migration"
`;

const mockConfig: ConfigData = {
  scripts: {
    "migrate.sh": {
      name: "Migration Script",
      description: "Migrate from prod to local",
      source: "S_01",
      target: "S_02",
      dangerous: true,
    },
  },
  databases: {},
};

describe("Scripts Routes", () => {
  // Helper to create app with mocked dependencies
  const createApp = (options: {
    files?: Record<string, string>;
    config?: ConfigData;
    killProcessResult?: boolean;
    runningScript?: { name: string; startedAt: string; outputLines: number } | null;
  }) => {
    const files = options.files || { "migrate.sh": mockScriptContent, "backup.sh": "#!/bin/bash\necho backup" };
    const config = options.config || { ...mockConfig };
    const killProcessResult = options.killProcessResult ?? false;
    const runningScript = options.runningScript ?? null;

    const app = new Hono();

    // GET /api/scripts
    app.get("/", async (c) => {
      try {
        const scripts = Object.keys(files)
          .filter((f) => f.endsWith(".sh"))
          .map((name) => ({
            name,
            path: `/app/db-scripts/${name}`,
            size: files[name].length,
            modified: new Date().toISOString(),
            meta: config.scripts[name] || undefined,
          }));
        return c.json(scripts);
      } catch (error) {
        return c.json({ error: String(error) }, 500);
      }
    });

    // GET /api/scripts/:name
    app.get("/:name", async (c) => {
      const name = c.req.param("name");
      if (!files[name]) {
        return c.json({ error: "Script not found" }, 404);
      }
      return c.json({ name, content: files[name], meta: config.scripts[name] || null });
    });

    // PUT /api/scripts/:name
    app.put("/:name", async (c) => {
      const name = c.req.param("name");
      const { content } = await c.req.json<{ content: string }>();
      files[name] = content;
      return c.json({ success: true });
    });

    // PUT /api/scripts/:name/meta
    app.put("/:name/meta", async (c) => {
      const name = c.req.param("name");
      const meta = await c.req.json<ScriptMeta>();
      config.scripts[name] = meta;
      return c.json({ success: true });
    });

    // POST /api/scripts
    app.post("/", async (c) => {
      const { name, content, meta } = await c.req.json<{ name: string; content: string; meta?: ScriptMeta }>();
      if (!name.endsWith(".sh")) {
        return c.json({ error: "Script name must end with .sh" }, 400);
      }
      files[name] = content;
      if (meta) {
        config.scripts[name] = meta;
      }
      return c.json({ success: true, name });
    });

    // DELETE /api/scripts/:name
    app.delete("/:name", async (c) => {
      const name = c.req.param("name");
      if (!files[name]) {
        return c.json({ error: "Script not found" }, 404);
      }
      delete files[name];
      delete config.scripts[name];
      return c.json({ success: true });
    });

    // POST /api/scripts/:name/check
    app.post("/:name/check", async (c) => {
      const name = c.req.param("name");
      if (!files[name]) {
        return c.json({ error: "Script not found" }, 404);
      }
      // Simplified validation - just check if starts with shebang
      const valid = files[name].startsWith("#!/bin/bash");
      return c.json({ valid, errors: valid ? null : "Missing shebang" });
    });

    // GET /api/scripts/:name/status
    app.get("/:name/status", (c) => {
      const name = c.req.param("name");
      if (runningScript && runningScript.name === name) {
        return c.json({
          running: true,
          startedAt: runningScript.startedAt,
          outputLines: runningScript.outputLines,
          exitCode: null,
        });
      }
      return c.json({ running: false });
    });

    // POST /api/scripts/:name/stop
    app.post("/:name/stop", async (c) => {
      if (killProcessResult) {
        return c.json({ success: true, message: "Process killed" });
      }
      return c.json({ error: "No running process found" }, 404);
    });

    return app;
  };

  describe("GET /api/scripts", () => {
    test("returns list of .sh scripts", async () => {
      const app = createApp({});
      const res = await app.request("/");

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(Array.isArray(data)).toBe(true);
      expect(data.length).toBe(2);
    });

    test("includes script metadata from config", async () => {
      const app = createApp({});
      const res = await app.request("/");
      const data = await res.json();

      const migrateScript = data.find((s: { name: string }) => s.name === "migrate.sh");
      expect(migrateScript).toBeDefined();
      expect(migrateScript.meta).toBeDefined();
      expect(migrateScript.meta.name).toBe("Migration Script");
      expect(migrateScript.meta.dangerous).toBe(true);
    });
  });

  describe("GET /api/scripts/:name", () => {
    test("returns script content and metadata", async () => {
      const app = createApp({});
      const res = await app.request("/migrate.sh");

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.name).toBe("migrate.sh");
      expect(data.content).toContain("#!/bin/bash");
      expect(data.meta).toBeDefined();
      expect(data.meta.name).toBe("Migration Script");
    });

    test("returns 404 for non-existent script", async () => {
      const app = createApp({});
      const res = await app.request("/nonexistent.sh");

      expect(res.status).toBe(404);

      const data = await res.json();
      expect(data.error).toBe("Script not found");
    });

    test("returns null meta for script without metadata", async () => {
      const app = createApp({});
      const res = await app.request("/backup.sh");

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.name).toBe("backup.sh");
      expect(data.meta).toBeNull();
    });
  });

  describe("PUT /api/scripts/:name", () => {
    test("saves script content", async () => {
      const app = createApp({});
      const newContent = "#!/bin/bash\necho 'updated'";

      const res = await app.request("/migrate.sh", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newContent }),
      });

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.success).toBe(true);
    });
  });

  describe("PUT /api/scripts/:name/meta", () => {
    test("saves script metadata", async () => {
      const app = createApp({});
      const newMeta = {
        name: "Updated Name",
        description: "New description",
        source: "S_02",
        target: "S_03",
        dangerous: false,
      };

      const res = await app.request("/migrate.sh/meta", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newMeta),
      });

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.success).toBe(true);
    });
  });

  describe("POST /api/scripts", () => {
    test("creates new script with .sh extension", async () => {
      const app = createApp({});
      const res = await app.request("/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "new-script.sh",
          content: "#!/bin/bash\necho 'new'",
        }),
      });

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.name).toBe("new-script.sh");
    });

    test("rejects script without .sh extension", async () => {
      const app = createApp({});
      const res = await app.request("/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "script.txt",
          content: "echo hi",
        }),
      });

      expect(res.status).toBe(400);

      const data = await res.json();
      expect(data.error).toContain(".sh");
    });

    test("creates script with metadata", async () => {
      const app = createApp({});
      const res = await app.request("/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "with-meta.sh",
          content: "#!/bin/bash\necho test",
          meta: {
            name: "Script With Meta",
            description: "Test description",
            source: "S_01",
            target: "S_02",
            dangerous: true,
          },
        }),
      });

      expect(res.status).toBe(200);
    });
  });

  describe("DELETE /api/scripts/:name", () => {
    test("deletes existing script", async () => {
      const app = createApp({});
      const res = await app.request("/backup.sh", {
        method: "DELETE",
      });

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.success).toBe(true);
    });

    test("returns 404 for non-existent script", async () => {
      const app = createApp({});
      const res = await app.request("/ghost.sh", {
        method: "DELETE",
      });

      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/scripts/:name/check", () => {
    test("validates bash syntax - valid script", async () => {
      const app = createApp({});
      const res = await app.request("/migrate.sh/check", {
        method: "POST",
      });

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data).toHaveProperty("valid");
      expect(data).toHaveProperty("errors");
      expect(data.valid).toBe(true);
    });

    test("validates bash syntax - invalid script", async () => {
      const app = createApp({ files: { "bad.sh": "invalid content" } });
      const res = await app.request("/bad.sh/check", {
        method: "POST",
      });

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.valid).toBe(false);
      expect(data.errors).toBeDefined();
    });
  });

  describe("GET /api/scripts/:name/status", () => {
    test("returns running: false when no process", async () => {
      const app = createApp({});
      const res = await app.request("/migrate.sh/status");

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.running).toBe(false);
    });

    test("returns running status for active process", async () => {
      const app = createApp({
        runningScript: {
          name: "migrate.sh",
          startedAt: "2025-01-01T00:00:00.000Z",
          outputLines: 42,
        },
      });
      const res = await app.request("/migrate.sh/status");

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.running).toBe(true);
      expect(data.startedAt).toBe("2025-01-01T00:00:00.000Z");
      expect(data.outputLines).toBe(42);
      expect(data.exitCode).toBeNull();
    });

    test("returns running: false for different script", async () => {
      const app = createApp({
        runningScript: {
          name: "migrate.sh",
          startedAt: "2025-01-01T00:00:00.000Z",
          outputLines: 10,
        },
      });
      const res = await app.request("/backup.sh/status");

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.running).toBe(false);
    });
  });

  describe("POST /api/scripts/:name/stop", () => {
    test("returns 404 when no process running", async () => {
      const app = createApp({ killProcessResult: false });
      const res = await app.request("/migrate.sh/stop", {
        method: "POST",
      });

      expect(res.status).toBe(404);

      const data = await res.json();
      expect(data.error).toContain("No running process");
    });

    test("kills running process successfully", async () => {
      const app = createApp({ killProcessResult: true });
      const res = await app.request("/migrate.sh/stop", {
        method: "POST",
      });

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.message).toContain("killed");
    });
  });
});
