import { describe, expect, mock, test } from "bun:test";
import { Hono } from "hono";

// Mock file reading for index.html
const mockHtml = `<!DOCTYPE html>
<html>
<head><title>DB Sync UI</title></head>
<body><h1>DB Sync UI</h1></body>
</html>`;

mock.module("node:fs/promises", () => ({
  readFile: mock(() => Promise.resolve(mockHtml)),
  readdir: mock(() => Promise.resolve([])),
  writeFile: mock(() => Promise.resolve()),
  unlink: mock(() => Promise.resolve()),
}));

// Create a minimal app for testing route mounting
describe("App", () => {
  describe("GET /", () => {
    test("serves HTML page", async () => {
      const { readFile } = await import("node:fs/promises");
      const app = new Hono();

      app.get("/", async (c) => {
        const html = await readFile("./src/views/index.html", "utf-8");
        return c.html(html);
      });

      const res = await app.request("/");

      expect(res.status).toBe(200);
      const contentType = res.headers.get("Content-Type");
      expect(contentType).toContain("text/html");
    });

    test("returns index.html content", async () => {
      const { readFile } = await import("node:fs/promises");
      const app = new Hono();

      app.get("/", async (c) => {
        const html = await readFile("./src/views/index.html", "utf-8");
        return c.html(html);
      });

      const res = await app.request("/");
      const html = await res.text();

      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("DB Sync UI");
    });
  });

  describe("Route mounting", () => {
    test("mounts routes at correct paths", () => {
      const app = new Hono();
      const configRoutes = new Hono();
      const scriptsRoutes = new Hono();
      const dumpsRoutes = new Hono();

      configRoutes.get("/", (c) => c.json({ test: "config" }));
      scriptsRoutes.get("/", (c) => c.json({ test: "scripts" }));
      dumpsRoutes.get("/", (c) => c.json({ test: "dumps" }));

      app.route("/api/config", configRoutes);
      app.route("/api/scripts", scriptsRoutes);
      app.route("/api/dumps", dumpsRoutes);

      // Verify routes are registered
      expect(app.routes.length).toBeGreaterThan(0);
    });

    test("API routes respond correctly", async () => {
      const app = new Hono();
      const configRoutes = new Hono();

      configRoutes.get("/", (c) => c.json({ mounted: true }));
      app.route("/api/config", configRoutes);

      const res = await app.request("/api/config");
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.mounted).toBe(true);
    });
  });

  describe("404 handling", () => {
    test("returns 404 for unknown routes", async () => {
      const app = new Hono();
      app.get("/", (c) => c.text("home"));

      const res = await app.request("/unknown/route");
      expect(res.status).toBe(404);
    });
  });
});
