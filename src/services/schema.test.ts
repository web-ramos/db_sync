import { describe, expect, test } from "bun:test";
import {
  DatabaseSchema,
  GlobalVariableSchema,
  PhaseSchema,
  ScriptSchema,
  ScriptVariableSchema,
  VariablesBatchSchema,
} from "./schema";

describe("Schema Validation", () => {
  describe("DatabaseSchema", () => {
    test("validates valid database", () => {
      const result = DatabaseSchema.safeParse({
        id: "S_06",
        name: "Awards 8.0",
        type: "PROD",
        host: "awards.cluster.rds.amazonaws.com",
        user: "svr_awards",
        password: "secret123",
        database: "store_awards",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.status).toBe("ACTIVE");
        expect(result.data.port).toBeNull();
      }
    });

    test("rejects invalid id format", () => {
      const result = DatabaseSchema.safeParse({
        id: "db-01",
        name: "Test",
        type: "LOCAL",
        host: "localhost",
        user: "root",
        password: "",
      });
      expect(result.success).toBe(false);
    });

    test("accepts UPPER_SNAKE_CASE id", () => {
      const result = DatabaseSchema.safeParse({
        id: "PROD_01",
        name: "Test",
        type: "LOCAL",
        host: "localhost",
        user: "root",
        password: "",
      });
      expect(result.success).toBe(true);
    });

    test("rejects invalid type", () => {
      const result = DatabaseSchema.safeParse({
        id: "S_01",
        name: "Test",
        type: "STAGING",
        host: "localhost",
        user: "root",
        password: "",
      });
      expect(result.success).toBe(false);
    });

    test("allows nullable database and databases", () => {
      const result = DatabaseSchema.safeParse({
        id: "S_01",
        name: "Test",
        type: "LOCAL",
        host: "localhost",
        user: "root",
        password: "",
        database: null,
        databases: null,
      });
      expect(result.success).toBe(true);
    });

    test("allows port as number", () => {
      const result = DatabaseSchema.safeParse({
        id: "S_01",
        name: "Test",
        type: "LOCAL",
        host: "localhost",
        port: 3307,
        user: "root",
        password: "",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.port).toBe(3307);
      }
    });
  });

  describe("ScriptSchema", () => {
    test("validates valid script", () => {
      const result = ScriptSchema.safeParse({
        name: "Awards → Local",
        description: "Migrate from prod to local",
        source_db: "S_06",
        target_db: "S_07",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.dangerous).toBe(false);
        expect(result.data.sort_order).toBe(0);
      }
    });

    test("rejects empty name", () => {
      const result = ScriptSchema.safeParse({
        name: "",
      });
      expect(result.success).toBe(false);
    });

    test("applies default values", () => {
      const result = ScriptSchema.safeParse({
        name: "Test",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.description).toBe("");
        expect(result.data.source_db).toBeNull();
        expect(result.data.dangerous).toBe(false);
      }
    });
  });

  describe("PhaseSchema", () => {
    test("validates valid phase", () => {
      const result = PhaseSchema.safeParse({
        phase_order: 1,
        phase_type: "dump",
        name: "Dump production",
        content: "#!/bin/bash\nmysqldump ...",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.enabled).toBe(true);
      }
    });

    test("rejects invalid phase_type", () => {
      const result = PhaseSchema.safeParse({
        phase_order: 1,
        phase_type: "invalid",
        name: "Bad Phase",
      });
      expect(result.success).toBe(false);
    });

    test("rejects zero phase_order", () => {
      const result = PhaseSchema.safeParse({
        phase_order: 0,
        phase_type: "dump",
        name: "Phase Zero",
      });
      expect(result.success).toBe(false);
    });

    test("accepts all valid phase types", () => {
      for (const type of ["dump", "backup", "import", "transform", "custom"]) {
        const result = PhaseSchema.safeParse({
          phase_order: 1,
          phase_type: type,
          name: `Phase: ${type}`,
        });
        expect(result.success).toBe(true);
      }
    });
  });

  describe("ScriptVariableSchema", () => {
    test("validates UPPER_SNAKE_CASE variable", () => {
      const result = ScriptVariableSchema.safeParse({
        var_name: "TEST_EMAIL",
        var_value: "test@example.com",
      });
      expect(result.success).toBe(true);
    });

    test("rejects lowercase variable name", () => {
      const result = ScriptVariableSchema.safeParse({
        var_name: "test_email",
        var_value: "test@example.com",
      });
      expect(result.success).toBe(false);
    });

    test("rejects variable starting with number", () => {
      const result = ScriptVariableSchema.safeParse({
        var_name: "1_VAR",
        var_value: "value",
      });
      expect(result.success).toBe(false);
    });

    test("allows underscore-prefixed variable", () => {
      const result = ScriptVariableSchema.safeParse({
        var_name: "_PRIVATE_VAR",
        var_value: "secret",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("VariablesBatchSchema", () => {
    test("validates array of variables", () => {
      const result = VariablesBatchSchema.safeParse([
        { var_name: "EMAIL", var_value: "test@test.com" },
        { var_name: "DOMAIN", var_value: "example.loc", sensitive: false },
      ]);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toHaveLength(2);
      }
    });

    test("rejects if any variable is invalid", () => {
      const result = VariablesBatchSchema.safeParse([
        { var_name: "VALID_VAR", var_value: "ok" },
        { var_name: "invalid", var_value: "bad" },
      ]);
      expect(result.success).toBe(false);
    });
  });
});
