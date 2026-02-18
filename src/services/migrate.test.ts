import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { closeDb, getAllDatabases, getAllScripts, getScriptVariables, getScriptWithPhases, setDb } from "./database";
import { migrateFromJson, parseShellScriptPhases } from "./migrate";

describe("Migration Service", () => {
  let tmpDir: string;

  beforeEach(() => {
    const db = new Database(":memory:");
    setDb(db);
    tmpDir = mkdtempSync(join(tmpdir(), "dbsync-test-"));
  });

  afterEach(() => {
    closeDb();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("parseShellScriptPhases", () => {
    test("parses 5-step script into max 3 phases", () => {
      const script = `#!/bin/bash
set -e

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DUMP_FILE="test_\${TIMESTAMP}.sql"

echo "Step 1: Dumping production database..."
mysqldump -h "$S_06_HOST" -u "$S_06_USER" -p"$S_06_PASSWORD" "$S_06_DATABASE" > "$DUMP_FILE"

echo "Step 2: Backing up previous local database..."
mysqldump -h "$S_07_HOST" -u "$S_07_USER" -p"$S_07_PASSWORD" "$S_07_DATABASE" > prev.sql

echo "Step 3: Recreating database..."
mysql -h "$S_07_HOST" -u "$S_07_USER" -p"$S_07_PASSWORD" -e "DROP DATABASE IF EXISTS test; CREATE DATABASE test;"

echo "Step 4: Importing to local database..."
mysql -h "$S_07_HOST" -u "$S_07_USER" -p"$S_07_PASSWORD" "test" < "$DUMP_FILE"

echo "Step 5: Applying local modifications..."
mysql -h "$S_07_HOST" -u "$S_07_USER" -p"$S_07_PASSWORD" -e "UPDATE core_config_data SET value = REPLACE(value, '://prod.com', '://local.loc');" "test"
`;

      const phases = parseShellScriptPhases(script);
      expect(phases.length).toBeLessThanOrEqual(3);
      expect(phases.length).toBeGreaterThanOrEqual(2);

      // First phase should be dump
      expect(phases[0].type).toBe("dump");
      expect(phases[0].content).toContain("#!/bin/bash");
      expect(phases[0].content).toContain("mysqldump");

      // Last phase should be transform
      const lastPhase = phases[phases.length - 1];
      expect(lastPhase.type).toBe("transform");
      expect(lastPhase.content).toContain("UPDATE core_config_data");

      // Backup + recreate + import merged into import phase
      const importPhase = phases.find((p) => p.type === "import");
      expect(importPhase).toBeDefined();
      expect(importPhase!.content).toContain("Backing up");
      expect(importPhase!.content).toContain("Recreating");
      expect(importPhase!.content).toContain("Importing");
    });

    test("single-phase script returns one phase", () => {
      const script = `#!/bin/bash
set -e
mysqldump -h "$S_06_HOST" -u "$S_06_USER" "$S_06_DATABASE" > dump.sql
echo "Done"
`;

      const phases = parseShellScriptPhases(script);
      expect(phases).toHaveLength(1);
      expect(phases[0].type).toBe("dump");
      expect(phases[0].name).toBe("Main");
    });

    test("only first phase includes preamble", () => {
      const script = `#!/bin/bash
set -e

TIMESTAMP=$(date +%Y%m%d)

echo "Step 1: Dump..."
mysqldump db > dump.sql

echo "Step 2: Import..."
mysql db < dump.sql
`;

      const phases = parseShellScriptPhases(script);
      expect(phases.length).toBeGreaterThanOrEqual(2);

      // First phase has preamble
      expect(phases[0].content).toContain("#!/bin/bash");
      expect(phases[0].content).toContain("TIMESTAMP=");

      // Second phase does NOT have preamble
      expect(phases[1].content).not.toContain("#!/bin/bash");
      expect(phases[1].content).not.toContain("TIMESTAMP=");
    });
  });

  describe("migrateFromJson", () => {
    test("migrates databases from config.json", () => {
      const configPath = join(tmpDir, "config.json");
      const scriptsDir = join(tmpDir, "scripts");
      require("node:fs").mkdirSync(scriptsDir);

      const config = {
        scripts: {},
        databases: {
          S_01: {
            name: "Test Prod",
            type: "PROD",
            status: "ACTIVE",
            host: "prod.rds.amazonaws.com",
            user: "admin",
            password: "secret",
            database: "prod_db",
          },
          S_02: {
            name: "Test Local",
            type: "LOCAL",
            status: "ACTIVE",
            host: "localhost",
            user: "root",
            password: "root",
            database: "local_db",
          },
        },
      };

      writeFileSync(configPath, JSON.stringify(config));
      const result = migrateFromJson(configPath, scriptsDir);

      expect(result.databases).toBe(2);
      expect(result.scripts).toBe(0);

      const dbs = getAllDatabases();
      expect(dbs).toHaveLength(2);
      expect(dbs[0].id).toBe("S_01");
      expect(dbs[0].type).toBe("PROD");
      expect(dbs[1].id).toBe("S_02");
    });

    test("migrates scripts with metadata", () => {
      const configPath = join(tmpDir, "config.json");
      const scriptsDir = join(tmpDir, "scripts");
      require("node:fs").mkdirSync(scriptsDir);

      const config = {
        scripts: {
          "test.sh": {
            name: "Test Script",
            description: "A test migration script",
            source: "S_01",
            target: "S_02",
            dangerous: true,
          },
        },
        databases: {
          S_01: { name: "Prod", type: "PROD", status: "ACTIVE", host: "h", user: "u", password: "p" },
          S_02: { name: "Local", type: "LOCAL", status: "ACTIVE", host: "h", user: "u", password: "p" },
        },
      };

      writeFileSync(configPath, JSON.stringify(config));
      writeFileSync(
        join(scriptsDir, "test.sh"),
        `#!/bin/bash
set -e
echo "Step 1: Dumping..."
mysqldump -h "$S_01_HOST" "$S_01_DATABASE" > dump.sql
echo "Step 2: Importing..."
mysql -h "$S_02_HOST" "$S_02_DATABASE" < dump.sql
`,
      );

      const result = migrateFromJson(configPath, scriptsDir);
      expect(result.scripts).toBe(1);
      expect(result.phases).toBeGreaterThanOrEqual(1);

      const scripts = getAllScripts();
      expect(scripts).toHaveLength(1);
      expect(scripts[0].name).toBe("Test Script");

      const full = getScriptWithPhases(scripts[0].id);
      expect(full).not.toBeNull();
      expect(full!.phases.length).toBeGreaterThanOrEqual(1);
      expect(full!.source_db).toBe("S_01");
      expect(full!.dangerous).toBe(1);
    });

    test("extracts variables from transform phase", () => {
      const configPath = join(tmpDir, "config.json");
      const scriptsDir = join(tmpDir, "scripts");
      require("node:fs").mkdirSync(scriptsDir);

      writeFileSync(configPath, JSON.stringify({ scripts: {}, databases: {} }));
      writeFileSync(
        join(scriptsDir, "with-vars.sh"),
        `#!/bin/bash
set -e

echo "Step 1: Dump..."
mysqldump db > dump.sql

echo "Step 2: Transform..."
mysql -e "UPDATE core_config_data SET value = REPLACE(value, '://prod.com', '://local.loc');"
mysql -e "UPDATE core_config_data SET value = 'admin@test.com' WHERE path LIKE 'sales_email/%';"
`,
      );

      const result = migrateFromJson(configPath, scriptsDir);
      expect(result.variables).toBeGreaterThanOrEqual(1);

      const scripts = getAllScripts();
      const vars = getScriptVariables(scripts[0].id);
      const domainVar = vars.find((v) => v.var_name === "LOCAL_DOMAIN");
      const emailVar = vars.find((v) => v.var_name === "TEST_EMAIL");

      expect(domainVar).toBeDefined();
      expect(domainVar?.var_value).toBe("local.loc");
      expect(emailVar).toBeDefined();
      expect(emailVar?.var_value).toBe("admin@test.com");
    });
  });
});
