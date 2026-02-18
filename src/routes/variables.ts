/**
 * Variables API routes - global and script-level variables
 */

import { Hono } from "hono";
import { getGlobalVariables, saveGlobalVariables } from "../services/database";
import { VariablesBatchSchema } from "../services/schema";

const variablesRoutes = new Hono();

// Get global variables
variablesRoutes.get("/", (c) => {
  return c.json(getGlobalVariables());
});

// Save global variables (batch replace)
variablesRoutes.put("/", async (c) => {
  const body = await c.req.json();
  const parsed = VariablesBatchSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues }, 400);
  }

  saveGlobalVariables(parsed.data);
  return c.json({ success: true });
});

export { variablesRoutes };
