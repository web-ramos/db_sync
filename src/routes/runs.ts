/**
 * Runs API routes - execution history
 */

import { Hono } from "hono";
import { getRun, getRuns, getRunsByScript, getScript } from "../services/database";

const runsRoutes = new Hono();

// List all runs (with pagination)
runsRoutes.get("/", (c) => {
  const limit = Number(c.req.query("limit") || "50");
  const offset = Number(c.req.query("offset") || "0");
  const runs = getRuns(limit, offset);
  return c.json(runs);
});

// Get single run with phase details
runsRoutes.get("/:id", (c) => {
  const id = Number(c.req.param("id"));
  const run = getRun(id);
  if (!run) {
    return c.json({ error: "Run not found" }, 404);
  }
  return c.json(run);
});

export { runsRoutes };
