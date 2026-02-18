/**
 * Databases API routes - CRUD for database credentials
 */

import { Hono } from "hono";
import {
  createDatabase,
  deleteDatabase,
  getAllDatabases,
  getDatabase,
  updateDatabase,
} from "../services/database";
import { DatabaseSchema, DatabaseUpdateSchema } from "../services/schema";

const databasesRoutes = new Hono();

// List all databases
databasesRoutes.get("/", (c) => {
  const databases = getAllDatabases();
  return c.json(databases);
});

// Get single database
databasesRoutes.get("/:id", (c) => {
  const id = c.req.param("id");
  const db = getDatabase(id);
  if (!db) {
    return c.json({ error: "Database not found" }, 404);
  }
  return c.json(db);
});

// Create database
databasesRoutes.post("/", async (c) => {
  const body = await c.req.json();
  const parsed = DatabaseSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues }, 400);
  }

  const existing = getDatabase(parsed.data.id);
  if (existing) {
    return c.json({ error: `Database ${parsed.data.id} already exists` }, 409);
  }

  createDatabase(parsed.data);
  return c.json({ success: true, id: parsed.data.id });
});

// Update database
databasesRoutes.put("/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const parsed = DatabaseUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues }, 400);
  }

  const existing = getDatabase(id);
  if (!existing) {
    return c.json({ error: "Database not found" }, 404);
  }

  updateDatabase(id, parsed.data);
  return c.json({ success: true });
});

// Test database connection
databasesRoutes.post("/:id/test", async (c) => {
  const id = c.req.param("id");
  const db = getDatabase(id);
  if (!db) {
    return c.json({ error: "Database not found" }, 404);
  }

  try {
    const args = [
      "mysql",
      `-h${db.host}`,
      `-u${db.user}`,
      `-p${db.password}`,
      ...(db.port ? [`-P${db.port}`] : []),
      ...(db.database ? [db.database] : []),
      "-e",
      "SELECT 1",
    ];

    const proc = Bun.spawn(args, {
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env },
    });

    const exitCode = await proc.exited;
    const stderr = await new Response(proc.stderr).text();

    if (exitCode === 0) {
      return c.json({ success: true, message: "Connection successful" });
    }
    return c.json({ success: false, error: stderr.trim() || `Exit code: ${exitCode}` }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return c.json({ success: false, error: message }, 500);
  }
});

// Delete database
databasesRoutes.delete("/:id", (c) => {
  const id = c.req.param("id");
  if (deleteDatabase(id)) {
    return c.json({ success: true });
  }
  return c.json({ error: "Database not found" }, 404);
});

export { databasesRoutes };
