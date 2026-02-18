/**
 * Application configuration and constants
 */

export const SCRIPTS_DIR = process.env.SCRIPTS_DIR || "./ramos/db-scripts";
export const CONFIG_FILE = process.env.CONFIG_FILE || "./ramos/config.json";
export const DB_FILE = process.env.DB_FILE || "./data/db-sync.sqlite";
export const PORT = Number.parseInt(process.env.PORT || "3010", 10);
