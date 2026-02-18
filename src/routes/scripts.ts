/**
 * Scripts API routes - SQLite-based with phases and variables
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Hono } from "hono";
import {
  createPhase,
  createScript,
  deletePhase,
  deleteScript,
  getAllScripts,
  getPhase,
  getPhases,
  getRunsByScript,
  getScript,
  getScriptVariables,
  getScriptWithPhases,
  reorderPhases,
  saveScriptVariables,
  updatePhase,
  updateScript,
} from "../services/database";
import { getProcess, killProcess } from "../services/process";
import {
  PhaseReorderSchema,
  PhaseSchema,
  PhaseUpdateSchema,
  ScriptSchema,
  ScriptUpdateSchema,
  VariablesBatchSchema,
} from "../services/schema";

const scriptsRoutes = new Hono();

// List all scripts (with phase count)
scriptsRoutes.get("/", (c) => {
  const scripts = getAllScripts();
  return c.json(scripts);
});

// Get script with phases and variables
scriptsRoutes.get("/:id", (c) => {
  const id = Number(c.req.param("id"));
  if (Number.isNaN(id)) return c.json({ error: "Invalid script id" }, 400);

  const script = getScriptWithPhases(id);
  if (!script) {
    return c.json({ error: "Script not found" }, 404);
  }
  return c.json(script);
});

// Create script
scriptsRoutes.post("/", async (c) => {
  const body = await c.req.json();
  const parsed = ScriptSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues }, 400);
  }

  const id = createScript(parsed.data);

  // Create initial phases if provided
  if (body.phases && Array.isArray(body.phases)) {
    for (const phase of body.phases) {
      const phaseParsed = PhaseSchema.safeParse(phase);
      if (phaseParsed.success) {
        createPhase(id, phaseParsed.data);
      }
    }
  }

  return c.json({ success: true, id });
});

// Update script metadata
scriptsRoutes.put("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (Number.isNaN(id)) return c.json({ error: "Invalid script id" }, 400);

  const body = await c.req.json();
  const parsed = ScriptUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues }, 400);
  }

  if (!getScript(id)) {
    return c.json({ error: "Script not found" }, 404);
  }

  updateScript(id, parsed.data);
  return c.json({ success: true });
});

// Delete script
scriptsRoutes.delete("/:id", (c) => {
  const id = Number(c.req.param("id"));
  if (Number.isNaN(id)) return c.json({ error: "Invalid script id" }, 400);

  if (deleteScript(id)) {
    return c.json({ success: true });
  }
  return c.json({ error: "Script not found" }, 404);
});

// === Phases ===

// List phases for script
scriptsRoutes.get("/:id/phases", (c) => {
  const id = Number(c.req.param("id"));
  if (Number.isNaN(id)) return c.json({ error: "Invalid script id" }, 400);

  const script = getScript(id);
  if (!script) {
    return c.json({ error: "Script not found" }, 404);
  }
  return c.json(getPhases(script.id));
});

// Create phase
scriptsRoutes.post("/:id/phases", async (c) => {
  const id = Number(c.req.param("id"));
  if (Number.isNaN(id)) return c.json({ error: "Invalid script id" }, 400);

  const script = getScript(id);
  if (!script) {
    return c.json({ error: "Script not found" }, 404);
  }

  const body = await c.req.json();
  const parsed = PhaseSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues }, 400);
  }

  const phaseId = createPhase(script.id, parsed.data);
  return c.json({ success: true, id: phaseId });
});

// Update phase
scriptsRoutes.put("/:id/phases/:phaseId", async (c) => {
  const phaseId = Number(c.req.param("phaseId"));
  const phase = getPhase(phaseId);
  if (!phase) {
    return c.json({ error: "Phase not found" }, 404);
  }

  const body = await c.req.json();
  const parsed = PhaseUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues }, 400);
  }

  updatePhase(phaseId, parsed.data);
  return c.json({ success: true });
});

// Delete phase
scriptsRoutes.delete("/:id/phases/:phaseId", (c) => {
  const phaseId = Number(c.req.param("phaseId"));
  if (deletePhase(phaseId)) {
    return c.json({ success: true });
  }
  return c.json({ error: "Phase not found" }, 404);
});

// Reorder phases
scriptsRoutes.put("/:id/phases/reorder", async (c) => {
  const body = await c.req.json();
  const parsed = PhaseReorderSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues }, 400);
  }

  reorderPhases(parsed.data);
  return c.json({ success: true });
});

// === Variables ===

// Get script variables
scriptsRoutes.get("/:id/variables", (c) => {
  const id = Number(c.req.param("id"));
  if (Number.isNaN(id)) return c.json({ error: "Invalid script id" }, 400);

  const script = getScript(id);
  if (!script) {
    return c.json({ error: "Script not found" }, 404);
  }
  return c.json(getScriptVariables(script.id));
});

// Save script variables (batch replace)
scriptsRoutes.put("/:id/variables", async (c) => {
  const id = Number(c.req.param("id"));
  if (Number.isNaN(id)) return c.json({ error: "Invalid script id" }, 400);

  const script = getScript(id);
  if (!script) {
    return c.json({ error: "Script not found" }, 404);
  }

  const body = await c.req.json();
  const parsed = VariablesBatchSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues }, 400);
  }

  saveScriptVariables(script.id, parsed.data);
  return c.json({ success: true });
});

// === Runs history for this script ===

scriptsRoutes.get("/:id/runs", (c) => {
  const id = Number(c.req.param("id"));
  if (Number.isNaN(id)) return c.json({ error: "Invalid script id" }, 400);

  const script = getScript(id);
  if (!script) {
    return c.json({ error: "Script not found" }, 404);
  }
  return c.json(getRunsByScript(script.id));
});

// === Syntax Check ===

scriptsRoutes.post("/:id/check", (c) => {
  const id = Number(c.req.param("id"));
  if (Number.isNaN(id)) return c.json({ error: "Invalid script id" }, 400);

  const script = getScriptWithPhases(id);
  if (!script) {
    return c.json({ error: "Script not found" }, 404);
  }

  // Concatenate all phase contents for syntax check
  const fullContent = script.phases.map((p) => p.content).join("\n");
  const tmpPath = join(tmpdir(), `check_${id}_${Date.now()}.sh`);

  try {
    writeFileSync(tmpPath, fullContent, { mode: 0o755 });
    const proc = Bun.spawnSync(["bash", "-n", tmpPath], {
      stdout: "pipe",
      stderr: "pipe",
    });

    return c.json({
      valid: proc.exitCode === 0,
      errors: proc.stderr.toString() || null,
    });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// === Process Status ===

scriptsRoutes.get("/:id/status", (c) => {
  const id = c.req.param("id");
  const proc = getProcess(id);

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
scriptsRoutes.post("/:id/stop", (c) => {
  const id = c.req.param("id");
  if (killProcess(id)) {
    return c.json({ success: true, message: "Process killed" });
  }
  return c.json({ error: "No running process found" }, 404);
});

export { scriptsRoutes };
