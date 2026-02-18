import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import {
  buildScriptEnv,
  closeDb,
  createDatabase,
  createPhase,
  createPhaseRun,
  createScript,
  databasesToEnv,
  deleteDatabase,
  deletePhase,
  deleteScript,
  finishRun,
  getAllDatabases,
  getAllScripts,
  getDatabase,
  getGlobalVariables,
  getPhase,
  getPhases,
  getRun,
  getRuns,
  getRunsByScript,
  getScript,
  getScriptVariables,
  getScriptWithPhases,
  reorderPhases,
  saveGlobalVariables,
  saveScriptVariables,
  setDb,
  startRun,
  updateDatabase,
  updatePhase,
  updatePhaseRun,
  updateScript,
} from "./database";

describe("Database Service", () => {
  beforeEach(() => {
    const db = new Database(":memory:");
    setDb(db);
  });

  afterEach(() => {
    closeDb();
  });

  // === Databases ===

  describe("Databases CRUD", () => {
    const sampleDb = {
      id: "S_06",
      name: "Awards 8.0",
      type: "PROD",
      host: "awards.cluster.rds.amazonaws.com",
      user: "svr_awards",
      password: "secret123",
      database: "store_awards",
    };

    test("create and retrieve database", () => {
      createDatabase(sampleDb);
      const db = getDatabase("S_06");
      expect(db).not.toBeNull();
      expect(db?.name).toBe("Awards 8.0");
      expect(db?.type).toBe("PROD");
      expect(db?.host).toBe("awards.cluster.rds.amazonaws.com");
    });

    test("list all databases", () => {
      createDatabase(sampleDb);
      createDatabase({ ...sampleDb, id: "S_07", name: "Local", type: "LOCAL", host: "localhost" });
      const all = getAllDatabases();
      expect(all).toHaveLength(2);
      expect(all[0].id).toBe("S_06");
      expect(all[1].id).toBe("S_07");
    });

    test("update database", () => {
      createDatabase(sampleDb);
      const updated = updateDatabase("S_06", { host: "new-host.rds.amazonaws.com" });
      expect(updated).toBe(true);
      expect(getDatabase("S_06")?.host).toBe("new-host.rds.amazonaws.com");
    });

    test("delete database", () => {
      createDatabase(sampleDb);
      expect(deleteDatabase("S_06")).toBe(true);
      expect(getDatabase("S_06")).toBeNull();
    });

    test("delete non-existent returns false", () => {
      expect(deleteDatabase("S_99")).toBe(false);
    });
  });

  // === Scripts ===

  describe("Scripts CRUD", () => {
    test("create and retrieve script", () => {
      const id = createScript({
        name: "Awards → Local",
        source_db: null,
        target_db: null,
      });
      expect(id).toBeGreaterThan(0);

      const script = getScript(id);
      expect(script).not.toBeNull();
      expect(script?.name).toBe("Awards → Local");
    });

    test("list all scripts with phase count", () => {
      const scriptId = createScript({ name: "Test" });
      createPhase(scriptId, { phase_order: 1, phase_type: "dump", name: "Dump" });
      createPhase(scriptId, { phase_order: 2, phase_type: "import", name: "Import" });

      const all = getAllScripts();
      expect(all).toHaveLength(1);
      expect(all[0].phase_count).toBe(2);
    });

    test("get script with phases and variables", () => {
      const scriptId = createScript({ name: "Full" });
      createPhase(scriptId, { phase_order: 1, phase_type: "dump", name: "Dump", content: "#!/bin/bash\necho dump" });
      createPhase(scriptId, { phase_order: 2, phase_type: "import", name: "Import" });
      saveScriptVariables(scriptId, [
        { var_name: "TEST_EMAIL", var_value: "test@test.com" },
      ]);

      const full = getScriptWithPhases(scriptId);
      expect(full).not.toBeNull();
      expect(full?.phases).toHaveLength(2);
      expect(full?.phases[0].content).toContain("echo dump");
      expect(full?.variables).toHaveLength(1);
      expect(full?.variables[0].var_name).toBe("TEST_EMAIL");
    });

    test("update script", () => {
      const id = createScript({ name: "Before" });
      const updated = updateScript(id, { name: "After", dangerous: true });
      expect(updated).toBe(true);
      expect(getScript(id)?.name).toBe("After");
      expect(getScript(id)?.dangerous).toBe(1);
    });

    test("delete script cascades to phases", () => {
      const scriptId = createScript({ name: "Cascade" });
      createPhase(scriptId, { phase_order: 1, phase_type: "custom", name: "Phase 1" });

      deleteScript(scriptId);
      expect(getScript(scriptId)).toBeNull();
      expect(getPhases(scriptId)).toHaveLength(0);
    });
  });

  // === Phases ===

  describe("Phases CRUD", () => {
    let scriptId: number;

    beforeEach(() => {
      scriptId = createScript({ name: "Phase Test" });
    });

    test("create and list phases", () => {
      createPhase(scriptId, { phase_order: 1, phase_type: "dump", name: "Dump prod" });
      createPhase(scriptId, { phase_order: 2, phase_type: "import", name: "Import local" });
      createPhase(scriptId, { phase_order: 3, phase_type: "transform", name: "Transform" });

      const phases = getPhases(scriptId);
      expect(phases).toHaveLength(3);
      expect(phases[0].phase_type).toBe("dump");
      expect(phases[2].phase_type).toBe("transform");
    });

    test("update phase content", () => {
      const phaseId = createPhase(scriptId, { phase_order: 1, phase_type: "dump", name: "Dump" });
      updatePhase(phaseId, { content: "#!/bin/bash\nmysqldump ..." });
      expect(getPhase(phaseId)?.content).toContain("mysqldump");
    });

    test("delete phase", () => {
      const phaseId = createPhase(scriptId, { phase_order: 1, phase_type: "dump", name: "Delete me" });
      expect(deletePhase(phaseId)).toBe(true);
      expect(getPhase(phaseId)).toBeNull();
    });

    test("reorder phases", () => {
      const p1 = createPhase(scriptId, { phase_order: 1, phase_type: "dump", name: "First" });
      const p2 = createPhase(scriptId, { phase_order: 2, phase_type: "import", name: "Second" });

      reorderPhases([
        { id: p1, phase_order: 2 },
        { id: p2, phase_order: 1 },
      ]);

      const phases = getPhases(scriptId);
      expect(phases[0].name).toBe("Second");
      expect(phases[1].name).toBe("First");
    });
  });

  // === Variables ===

  describe("Variables", () => {
    let scriptId: number;

    beforeEach(() => {
      scriptId = createScript({ name: "Var Test" });
    });

    test("save and get script variables", () => {
      saveScriptVariables(scriptId, [
        { var_name: "EMAIL", var_value: "test@test.com" },
        { var_name: "DOMAIN", var_value: "example.loc", sensitive: false },
      ]);

      const vars = getScriptVariables(scriptId);
      expect(vars).toHaveLength(2);
      expect(vars[0].var_name).toBe("DOMAIN");
      expect(vars[1].var_name).toBe("EMAIL");
    });

    test("save replaces all variables", () => {
      saveScriptVariables(scriptId, [
        { var_name: "OLD_VAR", var_value: "old" },
      ]);
      saveScriptVariables(scriptId, [
        { var_name: "NEW_VAR", var_value: "new" },
      ]);

      const vars = getScriptVariables(scriptId);
      expect(vars).toHaveLength(1);
      expect(vars[0].var_name).toBe("NEW_VAR");
    });

    test("save and get global variables", () => {
      saveGlobalVariables([
        { var_name: "GLOBAL_EMAIL", var_value: "admin@test.com" },
      ]);

      const globals = getGlobalVariables();
      expect(globals).toHaveLength(1);
      expect(globals[0].var_name).toBe("GLOBAL_EMAIL");
    });
  });

  // === Env Builder ===

  describe("buildScriptEnv", () => {
    test("combines databases + globals + script vars", () => {
      createDatabase({
        id: "S_01",
        name: "Test DB",
        type: "LOCAL",
        host: "localhost",
        user: "root",
        password: "pass",
        database: "testdb",
      });

      saveGlobalVariables([
        { var_name: "GLOBAL_VAR", var_value: "global_val" },
        { var_name: "OVERRIDE_ME", var_value: "from_global" },
      ]);

      const scriptId = createScript({ name: "Env Test" });
      saveScriptVariables(scriptId, [
        { var_name: "SCRIPT_VAR", var_value: "script_val" },
        { var_name: "OVERRIDE_ME", var_value: "from_script" },
      ]);

      const env = buildScriptEnv(scriptId);

      expect(env.S_01_HOST).toBe("localhost");
      expect(env.S_01_USER).toBe("root");
      expect(env.S_01_DATABASE).toBe("testdb");
      expect(env.GLOBAL_VAR).toBe("global_val");
      expect(env.SCRIPT_VAR).toBe("script_val");
      expect(env.OVERRIDE_ME).toBe("from_script"); // script overrides global
    });

    test("skips deactivated databases", () => {
      createDatabase({
        id: "S_01",
        name: "Active",
        type: "LOCAL",
        status: "ACTIVE",
        host: "host1",
        user: "u",
        password: "p",
      });
      createDatabase({
        id: "S_02",
        name: "Inactive",
        type: "LOCAL",
        status: "DEACTIVATED",
        host: "host2",
        user: "u",
        password: "p",
      });

      const env = databasesToEnv();
      expect(env.S_01_HOST).toBe("host1");
      expect(env.S_02_HOST).toBeUndefined();
    });
  });

  // === Runs ===

  describe("Runs", () => {
    let scriptId: number;

    beforeEach(() => {
      scriptId = createScript({ name: "Run Test" });
    });

    test("start and finish run", () => {
      const runId = startRun(scriptId, [1, 2, 3]);
      expect(runId).toBeGreaterThan(0);

      finishRun(runId, 0, "completed");

      const run = getRun(runId);
      expect(run).not.toBeNull();
      expect(run?.status).toBe("completed");
      expect(run?.exit_code).toBe(0);
      expect(run?.finished_at).not.toBeNull();
    });

    test("list runs by script", () => {
      startRun(scriptId, [1]);
      startRun(scriptId, [1, 2]);

      const runs = getRunsByScript(scriptId);
      expect(runs).toHaveLength(2);
    });

    test("list all runs with pagination", () => {
      startRun(scriptId, [1]);
      startRun(scriptId, [2]);
      startRun(scriptId, [3]);

      expect(getRuns(2, 0)).toHaveLength(2);
      expect(getRuns(2, 2)).toHaveLength(1);
    });

    test("phase runs within a run", () => {
      const phaseId = createPhase(scriptId, { phase_order: 1, phase_type: "dump", name: "Dump" });
      const runId = startRun(scriptId, [phaseId]);
      const phaseRunId = createPhaseRun(runId, phaseId, 1);

      updatePhaseRun(phaseRunId, { status: "running" });
      updatePhaseRun(phaseRunId, {
        status: "completed",
        exit_code: 0,
        finished_at: new Date().toISOString(),
      });

      const run = getRun(runId);
      expect(run?.phase_runs).toHaveLength(1);
      expect(run?.phase_runs[0].status).toBe("completed");
      expect(run?.phase_runs[0].exit_code).toBe(0);
    });
  });
});
