/**
 * Migration service - import config.json and .sh files into SQLite
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createDatabase, createPhase, createScript, getDb, saveScriptVariables } from "./database";
import type { ConfigData } from "../types";

interface ParsedPhase {
  order: number;
  type: "dump" | "backup" | "import" | "transform" | "custom";
  name: string;
  content: string;
}

interface MigrationResult {
  databases: number;
  scripts: number;
  phases: number;
  variables: number;
}

/**
 * Migrate config.json + .sh files into SQLite
 */
export function migrateFromJson(configPath: string, scriptsDir: string): MigrationResult {
  const config: ConfigData = JSON.parse(readFileSync(configPath, "utf-8"));
  let dbCount = 0;
  let scriptCount = 0;
  let phaseCount = 0;
  let varCount = 0;

  const db = getDb();
  const tx = db.transaction(() => {
    // 1. Migrate databases
    for (const [id, dbConfig] of Object.entries(config.databases)) {
      createDatabase({
        id,
        name: dbConfig.name,
        type: dbConfig.type,
        status: dbConfig.status || "ACTIVE",
        host: dbConfig.host,
        port: dbConfig.port || null,
        user: dbConfig.user,
        password: dbConfig.password,
        database: dbConfig.database || null,
        databases: dbConfig.databases || null,
      });
      dbCount++;
    }

    // 2. Migrate scripts
    const shFiles = readdirSync(scriptsDir).filter((f) => f.endsWith(".sh"));

    for (const filename of shFiles) {
      const meta = config.scripts[filename];
      const content = readFileSync(join(scriptsDir, filename), "utf-8");

      const scriptId = createScript({
        name: meta?.name || filename.replace(".sh", ""),
        description: meta?.description || "",
        source_db: meta?.source || null,
        target_db: meta?.target || null,
        dangerous: meta?.dangerous || false,
      });
      scriptCount++;

      // 3. Parse into phases
      const phases = parseShellScriptPhases(content);
      for (const phase of phases) {
        createPhase(scriptId, {
          phase_order: phase.order,
          phase_type: phase.type,
          name: phase.name,
          content: phase.content,
        });
        phaseCount++;
      }

      // 4. Extract variables from transform phase
      const variables = extractVariables(content);
      if (variables.length > 0) {
        saveScriptVariables(scriptId, variables);
        varCount += variables.length;
      }
    }
  });

  tx();
  return { databases: dbCount, scripts: scriptCount, phases: phaseCount, variables: varCount };
}

/**
 * Parse a shell script into max 3 phases: dump, import, transform.
 *
 * Strategy:
 * 1. Find step markers (echo "Step N:" or "# N. ...")
 * 2. Classify each step by type (dump/backup/import/transform/custom)
 * 3. Merge steps into max 3 buckets:
 *    - DUMP: all dump + pre-import transforms (sed, definer removal)
 *    - IMPORT: backup + recreate + import steps
 *    - TRANSFORM: post-import modifications (URL replace, config updates)
 * 4. If no steps found, return entire script as single phase
 */
export function parseShellScriptPhases(source: string): ParsedPhase[] {
  const lines = source.split("\n");

  // Find step markers
  const stepPattern = /^echo\s+"Step\s+\d+|^#\s*\d+[\.\)]\s/;
  const markers: { line: number; header: string }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.match(stepPattern)) {
      markers.push({ line: i, header: trimmed });
    }
  }

  // No steps — single phase
  if (markers.length === 0) {
    return [{ order: 1, type: inferPhaseType("", source), name: "Main", content: source }];
  }

  // Preamble = everything before first step marker
  const preamble = lines.slice(0, markers[0].line).join("\n").trimEnd();

  // Classify each step section
  const steps: { type: ParsedPhase["type"]; startLine: number; endLine: number; header: string }[] = [];
  for (let i = 0; i < markers.length; i++) {
    const endLine = i + 1 < markers.length ? markers[i + 1].line : lines.length;
    const content = lines.slice(markers[i].line, endLine).join("\n");
    const type = inferPhaseType(markers[i].header, content);
    steps.push({ type, startLine: markers[i].line, endLine, header: markers[i].header });
  }

  // Merge into max 3 buckets
  const buckets: { type: ParsedPhase["type"]; name: string; lines: string[] }[] = [];

  const dumpSteps = steps.filter((s) => s.type === "dump" || s.type === "custom");
  const importSteps = steps.filter((s) => s.type === "backup" || s.type === "import");
  const transformSteps = steps.filter((s) => s.type === "transform");

  if (dumpSteps.length > 0) {
    buckets.push({
      type: "dump",
      name: extractPhaseName(dumpSteps[0].header) || "Dump",
      lines: dumpSteps.flatMap((s) => lines.slice(s.startLine, s.endLine)),
    });
  }

  if (importSteps.length > 0) {
    buckets.push({
      type: "import",
      name: "Backup & Import",
      lines: importSteps.flatMap((s) => lines.slice(s.startLine, s.endLine)),
    });
  }

  if (transformSteps.length > 0) {
    buckets.push({
      type: "transform",
      name: extractPhaseName(transformSteps[0].header) || "Transform",
      lines: transformSteps.flatMap((s) => lines.slice(s.startLine, s.endLine)),
    });
  }

  // Fallback: if classification missed everything, return single phase
  if (buckets.length === 0) {
    return [{ order: 1, type: inferPhaseType("", source), name: "Main", content: source }];
  }

  return buckets.map((b, i) => ({
    order: i + 1,
    type: b.type,
    name: b.name,
    content: i === 0
      ? `${preamble}\n\n${b.lines.join("\n").trimEnd()}\n`
      : `${b.lines.join("\n").trimEnd()}\n`,
  }));
}

/**
 * Infer phase type from step header and content
 */
function inferPhaseType(header: string, content: string): ParsedPhase["type"] {
  const lc = `${header} ${content}`.toLowerCase();

  // Backup detection: "backup", "prev", or "previous" in header/content
  if (lc.includes("backup") || lc.includes("prev")) return "backup";
  if (lc.includes("mysqldump")) return "dump";
  if (lc.includes("recreat") || (lc.includes("import") && lc.includes("mysql"))) return "import";
  if (
    lc.includes("modif") ||
    lc.includes("transform") ||
    lc.includes("replace") ||
    lc.includes("update core_config")
  )
    return "transform";
  if (lc.includes("dump")) return "dump";

  return "custom";
}

/**
 * Extract human-readable phase name from step header
 */
function extractPhaseName(header: string): string {
  return (
    header
      .replace(/^echo\s+"?/i, "")
      .replace(/^#\s*/, "")
      .replace(/^Step\s+\d+[:\.\)]\s*/i, "")
      .replace(/\d+[\.\)]\s*/, "")
      .replace(/\.{3}"?\s*$/, "")
      .replace(/"$/, "")
      .trim() || "Unnamed phase"
  );
}

/**
 * Extract hardcoded values from transform sections as variables
 */
function extractVariables(
  source: string,
): { var_name: string; var_value: string; description: string; sensitive: boolean }[] {
  const variables: { var_name: string; var_value: string; description: string; sensitive: boolean }[] = [];
  const seen = new Set<string>();

  // Domain replacements: REPLACE(value, '://X', '://Y')
  const domainMatch = source.match(/REPLACE\(value,\s*':[\/]+([^']+)',\s*':[\/]+([^']+)'\)/);
  if (domainMatch) {
    if (!seen.has("LOCAL_DOMAIN")) {
      variables.push({
        var_name: "LOCAL_DOMAIN",
        var_value: domainMatch[2],
        description: `Replace ${domainMatch[1]} with this domain`,
        sensitive: false,
      });
      seen.add("LOCAL_DOMAIN");
    }
  }

  // Email addresses in UPDATE statements
  const emailMatches = source.matchAll(/SET\s+value\s*=\s*'([^']+@[^']+)'/g);
  for (const match of emailMatches) {
    if (!seen.has("TEST_EMAIL")) {
      variables.push({
        var_name: "TEST_EMAIL",
        var_value: match[1],
        description: "Email for local environment redirects",
        sensitive: false,
      });
      seen.add("TEST_EMAIL");
    }
  }

  return variables;
}
