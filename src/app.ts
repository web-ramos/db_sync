/**
 * Hono application setup with all routes
 */

import { readFile } from "node:fs/promises";
import { Hono } from "hono";
import { configRoutes } from "./routes/config";
import { dumpsRoutes } from "./routes/dumps";
import { scriptsRoutes } from "./routes/scripts";

const app = new Hono();

// Mount API routes
app.route("/api/config", configRoutes);
app.route("/api/scripts", scriptsRoutes);
app.route("/api/dumps", dumpsRoutes);

// Serve static HTML
app.get("/", async (c) => {
  const html = await readFile("./src/views/index.html", "utf-8");
  return c.html(html);
});

export { app };
