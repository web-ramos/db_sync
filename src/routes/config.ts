/**
 * Config API routes
 */

import { Hono } from "hono";
import { loadConfig, saveConfig } from "../services/config";
import type { ConfigData } from "../types";

const configRoutes = new Hono();

// Get full config
configRoutes.get("/", async (c) => {
  try {
    const config = await loadConfig();
    return c.json(config);
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// Save full config
configRoutes.put("/", async (c) => {
  const data = await c.req.json<ConfigData>();

  try {
    await saveConfig(data);
    return c.json({ success: true });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

export { configRoutes };
