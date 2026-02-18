/**
 * SQL Dumps API routes
 */

import { readdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { Hono } from "hono";
import { SCRIPTS_DIR } from "../config";
import { getAllDumps, getScript, softDeleteDump } from "../services/database";
import type { DumpFile } from "../types";

const dumpsRoutes = new Hono();

// List SQL dump files (filesystem + DB metadata merge)
dumpsRoutes.get("/", async (c) => {
  try {
    const files = await readdir(SCRIPTS_DIR);
    const dbDumps = getAllDumps();

    // Index DB records by filename for fast lookup
    const dbByFilename = new Map<string, (typeof dbDumps)[0]>();
    for (const d of dbDumps) {
      dbByFilename.set(d.filename, d);
    }

    const dumps: DumpFile[] = [];

    for (const file of files) {
      if (file.endsWith(".sql")) {
        const filePath = join(SCRIPTS_DIR, file);
        const stat = await Bun.file(filePath).stat();
        const dbRecord = dbByFilename.get(file);

        const entry: DumpFile = {
          name: file,
          path: filePath,
          size: stat?.size || 0,
          modified: stat?.mtime?.toISOString() || "",
        };

        // Enrich with DB metadata if tracked
        if (dbRecord) {
          entry.dump_id = dbRecord.id;
          entry.script_id = dbRecord.script_id ?? undefined;
          entry.source_db = dbRecord.source_db ?? undefined;
          entry.run_id = dbRecord.run_id ?? undefined;

          // Resolve script name
          if (dbRecord.script_id) {
            const script = getScript(dbRecord.script_id);
            if (script) entry.script_name = script.name;
          }
        }

        dumps.push(entry);
      }
    }

    // Sort by modified date descending (newest first)
    dumps.sort((a, b) => new Date(b.modified).getTime() - new Date(a.modified).getTime());

    return c.json(dumps);
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// List tracked dumps from DB only (with metadata)
dumpsRoutes.get("/tracked", (c) => {
  const dbDumps = getAllDumps();
  const enriched = dbDumps.map((d) => {
    let script_name: string | undefined;
    if (d.script_id) {
      const script = getScript(d.script_id);
      if (script) script_name = script.name;
    }
    return { ...d, script_name };
  });
  return c.json(enriched);
});

// Delete SQL dump file + soft delete in DB
dumpsRoutes.delete("/:name", async (c) => {
  const name = c.req.param("name");

  if (!name.endsWith(".sql")) {
    return c.json({ error: "Only .sql files can be deleted" }, 400);
  }

  // Soft delete matching DB record
  const dbDumps = getAllDumps();
  const dbRecord = dbDumps.find((d) => d.filename === name);
  if (dbRecord) {
    softDeleteDump(dbRecord.id);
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
