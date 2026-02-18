/**
 * Hono application setup with all routes
 */

import { Hono } from "hono";
import { configRoutes } from "./routes/config";
import { databasesRoutes } from "./routes/databases";
import { dumpsRoutes } from "./routes/dumps";
import { migrateRoutes } from "./routes/migrate";
import { runsRoutes } from "./routes/runs";
import { scriptsRoutes } from "./routes/scripts";
import { variablesRoutes } from "./routes/variables";

const app = new Hono();

// Mount API routes
app.route("/api/config", configRoutes); // Legacy — keep for backward compat
app.route("/api/databases", databasesRoutes);
app.route("/api/scripts", scriptsRoutes);
app.route("/api/dumps", dumpsRoutes);
app.route("/api/runs", runsRoutes);
app.route("/api/global-variables", variablesRoutes);
app.route("/api/migrate", migrateRoutes);

// Static assets from public/
app.get("/public/*", async (c) => {
  const file = Bun.file(`.${c.req.path}`);
  if (!(await file.exists())) return c.notFound();
  return new Response(file);
});

// Serve HTML shell
app.get("/", async (c) => {
  return c.html(await Bun.file("./src/views/index.html").text());
});

export { app };
