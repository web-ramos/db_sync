/**
 * SQL Dumps API routes
 */

import { readdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { Hono } from "hono";
import { SCRIPTS_DIR } from "../config";
import type { DumpFile } from "../types";

const dumpsRoutes = new Hono();

// List SQL dump files
dumpsRoutes.get("/", async (c) => {
  try {
    const files = await readdir(SCRIPTS_DIR);
    const dumps: DumpFile[] = [];

    for (const file of files) {
      if (file.endsWith(".sql")) {
        const filePath = join(SCRIPTS_DIR, file);
        const stat = await Bun.file(filePath).stat();
        dumps.push({
          name: file,
          path: filePath,
          size: stat?.size || 0,
          modified: stat?.mtime?.toISOString() || "",
        });
      }
    }

    // Sort by modified date descending (newest first)
    dumps.sort((a, b) => new Date(b.modified).getTime() - new Date(a.modified).getTime());

    return c.json(dumps);
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// Delete SQL dump file
dumpsRoutes.delete("/:name", async (c) => {
  const name = c.req.param("name");

  if (!name.endsWith(".sql")) {
    return c.json({ error: "Only .sql files can be deleted" }, 400);
  }

  const filePath = join(SCRIPTS_DIR, name);

  try {
    await unlink(filePath);
    return c.json({ success: true });
  } catch {
    return c.json({ error: "File not found" }, 404);
  }
});

// Download SQL dump file
dumpsRoutes.get("/:name/download", async (c) => {
  const name = c.req.param("name");

  if (!name.endsWith(".sql")) {
    return c.json({ error: "Only .sql files can be downloaded" }, 400);
  }

  const filePath = join(SCRIPTS_DIR, name);

  try {
    const file = Bun.file(filePath);
    const content = await file.arrayBuffer();

    return new Response(content, {
      headers: {
        "Content-Type": "application/sql",
        "Content-Disposition": `attachment; filename="${name}"`,
      },
    });
  } catch {
    return c.json({ error: "File not found" }, 404);
  }
});

export { dumpsRoutes };
