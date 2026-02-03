import { describe, expect, test } from "bun:test";
import { Hono } from "hono";

describe("Dumps Routes", () => {
  // Helper to create app with mocked file data
  const createApp = (options?: {
    files?: Record<string, { content: string; size: number; mtime: Date }>;
  }) => {
    const files = options?.files || {
      "dump_20240101.sql": {
        content: "-- SQL dump\nCREATE TABLE test;",
        size: 1024,
        mtime: new Date("2024-01-01T10:00:00Z"),
      },
      "dump_20240115.sql": {
        content: "-- Another dump",
        size: 2048,
        mtime: new Date("2024-01-15T12:00:00Z"),
      },
      "migrate.sh": {
        content: "#!/bin/bash",
        size: 100,
        mtime: new Date("2024-01-10T08:00:00Z"),
      },
    };

    const app = new Hono();

    // GET /api/dumps
    app.get("/", async (c) => {
      try {
        const dumps = Object.entries(files)
          .filter(([name]) => name.endsWith(".sql"))
          .map(([name, data]) => ({
            name,
            path: `/app/db-scripts/${name}`,
            size: data.size,
            modified: data.mtime.toISOString(),
          }))
          .sort((a, b) => new Date(b.modified).getTime() - new Date(a.modified).getTime());

        return c.json(dumps);
      } catch (error) {
        return c.json({ error: String(error) }, 500);
      }
    });

    // DELETE /api/dumps/:name
    app.delete("/:name", async (c) => {
      const name = c.req.param("name");

      if (!name.endsWith(".sql")) {
        return c.json({ error: "Only .sql files can be deleted" }, 400);
      }

      if (!files[name]) {
        return c.json({ error: "File not found" }, 404);
      }

      delete files[name];
      return c.json({ success: true });
    });

    // GET /api/dumps/:name/download
    app.get("/:name/download", async (c) => {
      const name = c.req.param("name");

      if (!name.endsWith(".sql")) {
        return c.json({ error: "Only .sql files can be downloaded" }, 400);
      }

      const file = files[name];
      if (!file) {
        return c.json({ error: "File not found" }, 404);
      }

      return new Response(file.content, {
        headers: {
          "Content-Type": "application/sql",
          "Content-Disposition": `attachment; filename="${name}"`,
        },
      });
    });

    return app;
  };

  describe("GET /api/dumps", () => {
    test("returns only .sql files", async () => {
      const app = createApp();
      const res = await app.request("/");

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(Array.isArray(data)).toBe(true);
      expect(data.length).toBe(2);

      // Should not include .sh files
      const names = data.map((d: { name: string }) => d.name);
      expect(names).not.toContain("migrate.sh");
      expect(names).toContain("dump_20240101.sql");
      expect(names).toContain("dump_20240115.sql");
    });

    test("returns dumps sorted by date (newest first)", async () => {
      const app = createApp();
      const res = await app.request("/");
      const data = await res.json();

      // dump_20240115 is newer, should be first
      expect(data[0].name).toBe("dump_20240115.sql");
      expect(data[1].name).toBe("dump_20240101.sql");
    });

    test("includes file metadata", async () => {
      const app = createApp();
      const res = await app.request("/");
      const data = await res.json();

      const dump = data.find((d: { name: string }) => d.name === "dump_20240101.sql");
      expect(dump).toBeDefined();
      expect(dump).toHaveProperty("name");
      expect(dump).toHaveProperty("path");
      expect(dump).toHaveProperty("size");
      expect(dump).toHaveProperty("modified");
      expect(dump.size).toBe(1024);
    });

    test("returns empty array when no dumps", async () => {
      const app = createApp({ files: { "script.sh": { content: "", size: 0, mtime: new Date() } } });
      const res = await app.request("/");
      const data = await res.json();

      expect(data).toEqual([]);
    });
  });

  describe("DELETE /api/dumps/:name", () => {
    test("deletes .sql file successfully", async () => {
      const app = createApp();
      const res = await app.request("/dump_20240101.sql", {
        method: "DELETE",
      });

      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.success).toBe(true);
    });

    test("rejects deletion of non-.sql files", async () => {
      const app = createApp();
      const res = await app.request("/migrate.sh", {
        method: "DELETE",
      });

      expect(res.status).toBe(400);

      const data = await res.json();
      expect(data.error).toContain(".sql");
    });

    test("returns 404 for non-existent file", async () => {
      const app = createApp();
      const res = await app.request("/ghost.sql", {
        method: "DELETE",
      });

      expect(res.status).toBe(404);

      const data = await res.json();
      expect(data.error).toContain("not found");
    });
  });

  describe("GET /api/dumps/:name/download", () => {
    test("downloads .sql file with correct headers", async () => {
      const app = createApp();
      const res = await app.request("/dump_20240101.sql/download");

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("application/sql");
      expect(res.headers.get("Content-Disposition")).toContain("dump_20240101.sql");
    });

    test("rejects download of non-.sql files", async () => {
      const app = createApp();
      const res = await app.request("/migrate.sh/download");

      expect(res.status).toBe(400);

      const data = await res.json();
      expect(data.error).toContain(".sql");
    });

    test("returns file content", async () => {
      const app = createApp();
      const res = await app.request("/dump_20240101.sql/download");

      const content = await res.text();
      expect(content).toContain("SQL dump");
      expect(content).toContain("CREATE TABLE");
    });

    test("returns 404 for non-existent file", async () => {
      const app = createApp();
      const res = await app.request("/missing.sql/download");

      expect(res.status).toBe(404);
    });
  });
});
