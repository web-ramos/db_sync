import { describe, expect, test } from "bun:test";
import type { DatabaseConfig } from "../types";
import { databasesToEnv } from "./config";

// Test databasesToEnv which doesn't require file system mocking
describe("Config Service", () => {
  describe("databasesToEnv", () => {
    const mockDatabases: Record<string, DatabaseConfig> = {
      S_01: {
        name: "Production",
        type: "PROD",
        status: "ACTIVE",
        host: "prod.example.com",
        port: 3306,
        user: "admin",
        password: "secret",
        database: "mydb",
        databases: "db1,db2,db3",
      },
      S_02: {
        name: "Local",
        type: "LOCAL",
        status: "ACTIVE",
        host: "localhost",
        user: "root",
        password: "root",
        database: "localdb",
      },
    };

    test("converts databases to env vars format", () => {
      const env = databasesToEnv(mockDatabases);

      expect(env.S_01_HOST).toBe("prod.example.com");
      expect(env.S_01_USER).toBe("admin");
      expect(env.S_01_PASSWORD).toBe("secret");
      expect(env.S_01_DATABASE).toBe("mydb");
      expect(env.S_01_PORT).toBe("3306");
      expect(env.S_01_DATABASES).toBe("db1,db2,db3");
    });

    test("handles database without port", () => {
      const env = databasesToEnv(mockDatabases);

      expect(env.S_02_HOST).toBe("localhost");
      expect(env.S_02_USER).toBe("root");
      expect(env.S_02_PORT).toBeUndefined();
    });

    test("handles database without databases field", () => {
      const env = databasesToEnv(mockDatabases);

      expect(env.S_02_DATABASE).toBe("localdb");
      expect(env.S_02_DATABASES).toBeUndefined();
    });

    test("creates prefixed env vars for each database", () => {
      const env = databasesToEnv(mockDatabases);

      // S_01 vars: HOST, USER, PASSWORD, DATABASE, PORT, DATABASES = 6
      expect(Object.keys(env).filter((k) => k.startsWith("S_01_"))).toHaveLength(6);

      // S_02 vars: HOST, USER, PASSWORD, DATABASE = 4
      expect(Object.keys(env).filter((k) => k.startsWith("S_02_"))).toHaveLength(4);
    });

    test("returns empty object for empty databases", () => {
      const env = databasesToEnv({});
      expect(env).toEqual({});
    });

    test("handles database with only required fields", () => {
      const minimalDb: Record<string, DatabaseConfig> = {
        S_MIN: {
          name: "Minimal",
          type: "LOCAL",
          status: "ACTIVE",
          host: "127.0.0.1",
          user: "user",
          password: "pass",
        },
      };

      const env = databasesToEnv(minimalDb);

      expect(env.S_MIN_HOST).toBe("127.0.0.1");
      expect(env.S_MIN_USER).toBe("user");
      expect(env.S_MIN_PASSWORD).toBe("pass");
      expect(env.S_MIN_DATABASE).toBeUndefined();
      expect(env.S_MIN_PORT).toBeUndefined();
      expect(env.S_MIN_DATABASES).toBeUndefined();
    });

    test("handles multiple databases with custom prefixes", () => {
      const customDbs: Record<string, DatabaseConfig> = {
        PROD_MAIN: {
          name: "Prod Main",
          type: "PROD",
          status: "ACTIVE",
          host: "prod1.db",
          user: "prod_user",
          password: "prod_pass",
          database: "main",
        },
        DEV_LOCAL: {
          name: "Dev Local",
          type: "LOCAL",
          status: "ACTIVE",
          host: "localhost",
          user: "dev",
          password: "dev",
          database: "dev_db",
        },
      };

      const env = databasesToEnv(customDbs);

      expect(env.PROD_MAIN_HOST).toBe("prod1.db");
      expect(env.DEV_LOCAL_HOST).toBe("localhost");
    });
  });
});
