/**
 * Scripts API routes
 */

import { readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Hono } from "hono";
import { SCRIPTS_DIR } from "../config";
import { loadConfig, saveConfig } from "../services/config";
import { getOutput, getProcess, killProcess } from "../services/process";
import type { Script, ScriptMeta } from "../types";

const scriptsRoutes = new Hono();

// List scripts (with metadata from config)
scriptsRoutes.get("/", async (c) => {
  try {
    const files = await readdir(SCRIPTS_DIR);
    const config = await loadConfig();
    const scripts: Script[] = [];

    for (const file of files) {
      if (file.endsWith(".sh")) {
        const filePath = join(SCRIPTS_DIR, file);
        const stat = await Bun.file(filePath).stat();
        scripts.push({
          name: file,
          path: filePath,
          size: stat?.size || 0,
          modified: stat?.mtime?.toISOString() || "",
          meta: config.scripts[file] || undefined,
        });
      }
    }

    return c.json(scripts);
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// Get script content
scriptsRoutes.get("/:name", async (c) => {
  const name = c.req.param("name");
  const filePath = join(SCRIPTS_DIR, name);

  try {
    const content = await readFile(filePath, "utf-8");
    const config = await loadConfig();
    return c.json({ name, content, meta: config.scripts[name] || null });
  } catch {
    return c.json({ error: "Script not found" }, 404);
  }
});

// Save script content
scriptsRoutes.put("/:name", async (c) => {
  const name = c.req.param("name");
  const filePath = join(SCRIPTS_DIR, name);
  const { content } = await c.req.json<{ content: string }>();

  try {
    await writeFile(filePath, content, "utf-8");
    return c.json({ success: true });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// Save script metadata
scriptsRoutes.put("/:name/meta", async (c) => {
  const name = c.req.param("name");
  const meta = await c.req.json<ScriptMeta>();

  try {
    const config = await loadConfig();
    config.scripts[name] = meta;
    await saveConfig(config);
    return c.json({ success: true });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// Create script
scriptsRoutes.post("/", async (c) => {
  const { name, content, meta } = await c.req.json<{ name: string; content: string; meta?: ScriptMeta }>();

  if (!name.endsWith(".sh")) {
    return c.json({ error: "Script name must end with .sh" }, 400);
  }

  const filePath = join(SCRIPTS_DIR, name);

  try {
    await writeFile(filePath, content, "utf-8");
    await Bun.spawn(["chmod", "+x", filePath]).exited;

    // Save metadata if provided
    if (meta) {
      const config = await loadConfig();
      config.scripts[name] = meta;
      await saveConfig(config);
    }

    return c.json({ success: true, name });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// Delete script
scriptsRoutes.delete("/:name", async (c) => {
  const name = c.req.param("name");
  const filePath = join(SCRIPTS_DIR, name);

  try {
    await unlink(filePath);

    // Remove metadata
    const config = await loadConfig();
    delete config.scripts[name];
    await saveConfig(config);

    return c.json({ success: true });
  } catch {
    return c.json({ error: "Script not found" }, 404);
  }
});

// Check script syntax (bash -n)
scriptsRoutes.post("/:name/check", async (c) => {
  const name = c.req.param("name");
  const filePath = join(SCRIPTS_DIR, name);

  try {
    const proc = Bun.spawn(["bash", "-n", filePath], {
      stdout: "pipe",
      stderr: "pipe",
    });

    const exitCode = await proc.exited;
    const stderr = await new Response(proc.stderr).text();

    return c.json({
      valid: exitCode === 0,
      errors: stderr || null,
    });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// Get script execution status
scriptsRoutes.get("/:name/status", (c) => {
  const name = c.req.param("name");
  const proc = getProcess(name);

  if (!proc) {
    return c.json({ running: false });
  }

  return c.json({
    running: true,
    startedAt: proc.startedAt.toISOString(),
    outputLines: proc.output.length,
    exitCode: proc.exitCode ?? null,
  });
});

// Stop running script
scriptsRoutes.post("/:name/stop", async (c) => {
  const name = c.req.param("name");

  if (killProcess(name)) {
    return c.json({ success: true, message: "Process killed" });
  }

  return c.json({ error: "No running process found" }, 404);
});

export { scriptsRoutes };
