/**
 * Configuration service - load/save config and env conversion
 */

import { readFile, writeFile } from "node:fs/promises";
import { CONFIG_FILE } from "../config";
import type { ConfigData, DatabaseConfig } from "../types";

/**
 * Load config from JSON file
 */
export async function loadConfig(): Promise<ConfigData> {
  const content = await readFile(CONFIG_FILE, "utf-8");
  return JSON.parse(content) as ConfigData;
}

/**
 * Save config to JSON file
 */
export async function saveConfig(data: ConfigData): Promise<void> {
  await writeFile(CONFIG_FILE, JSON.stringify(data, null, 2), "utf-8");
}

/**
 * Convert database configs to environment variables format
 * Used when executing scripts - each database becomes S_XX_HOST, S_XX_USER, etc.
 */
export function databasesToEnv(databases: Record<string, DatabaseConfig>): Record<string, string> {
  const env: Record<string, string> = {};

  for (const [prefix, config] of Object.entries(databases)) {
    env[`${prefix}_HOST`] = config.host;
    env[`${prefix}_USER`] = config.user;
    env[`${prefix}_PASSWORD`] = config.password;

    if (config.database) {
      env[`${prefix}_DATABASE`] = config.database;
    }
    if (config.databases) {
      env[`${prefix}_DATABASES`] = config.databases;
    }
    if (config.port) {
      env[`${prefix}_PORT`] = String(config.port);
    }
  }

  return env;
}
