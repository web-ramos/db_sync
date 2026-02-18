import { signal } from "@preact/signals";
import type { DatabaseRecord } from "../types";
import * as api from "../lib/api";

export const databases = signal<DatabaseRecord[]>([]);
export const passwordsVisible = signal<Set<string>>(new Set());
export const testingConnections = signal<Set<string>>(new Set());
export const testResults = signal<Map<string, { success: boolean; message: string }>>(new Map());

export async function loadDatabases(): Promise<void> {
  databases.value = await api.fetchDatabases();
}

export async function saveDatabase(id: string, data: Partial<DatabaseRecord>): Promise<void> {
  await api.updateDatabase(id, data);
  await loadDatabases();
}

export async function addDatabase(data: Partial<DatabaseRecord>): Promise<void> {
  await api.createDatabase(data);
  await loadDatabases();
}

export async function removeDatabase(id: string): Promise<void> {
  await api.deleteDatabase(id);
  await loadDatabases();
}

export function togglePassword(id: string): void {
  const next = new Set(passwordsVisible.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  passwordsVisible.value = next;
}

export async function testConnection(id: string): Promise<void> {
  const next = new Set(testingConnections.value);
  next.add(id);
  testingConnections.value = next;

  // Clear previous result
  const results = new Map(testResults.value);
  results.delete(id);
  testResults.value = results;

  try {
    const result = await api.testDatabaseConnection(id);
    const r = new Map(testResults.value);
    r.set(id, {
      success: result.success,
      message: result.success ? (result.message ?? "OK") : (result.error ?? "Failed"),
    });
    testResults.value = r;
  } catch (err) {
    const r = new Map(testResults.value);
    r.set(id, { success: false, message: err instanceof Error ? err.message : "Error" });
    testResults.value = r;
  } finally {
    const fin = new Set(testingConnections.value);
    fin.delete(id);
    testingConnections.value = fin;
  }
}
