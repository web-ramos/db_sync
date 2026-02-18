/**
 * Migration route - one-time import from config.json + .sh files
 */

import { Hono } from "hono";
import { CONFIG_FILE, SCRIPTS_DIR } from "../config";
import { migrateFromJson } from "../services/migrate";

const migrateRoutes = new Hono();

// Run migration from config.json + .sh files into SQLite
migrateRoutes.post("/", (c) => {
  try {
    const result = migrateFromJson(CONFIG_FILE, SCRIPTS_DIR);
    return c.json({
      success: true,
      migrated: result,
    });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

export { migrateRoutes };
