/** Typed API client */

const BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function get<T>(path: string): Promise<T> {
  return request<T>(path);
}

function post<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "POST", body: body != null ? JSON.stringify(body) : undefined });
}

function put<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "PUT", body: body != null ? JSON.stringify(body) : undefined });
}

function del<T>(path: string): Promise<T> {
  return request<T>(path, { method: "DELETE" });
}

import type {
  DatabaseRecord,
  DumpFile,
  PhaseRecord,
  RunRecord,
  ScriptRecord,
  ScriptVariableRecord,
  ScriptWithPhases,
} from "../types";

// Scripts
export const fetchScripts = (): Promise<ScriptRecord[]> => get("/scripts");
export const fetchScript = (id: number): Promise<ScriptWithPhases> => get(`/scripts/${id}`);
export const createScript = (data: Partial<ScriptRecord>): Promise<{ success: true; id: number }> =>
  post("/scripts", data);
export const updateScript = (id: number, data: Partial<ScriptRecord>): Promise<{ success: true }> =>
  put(`/scripts/${id}`, data);
export const deleteScript = (id: number): Promise<{ success: true }> => del(`/scripts/${id}`);

// Phases
export const fetchPhases = (scriptId: number): Promise<PhaseRecord[]> =>
  get(`/scripts/${scriptId}/phases`);
export const createPhase = (
  scriptId: number,
  data: Partial<PhaseRecord>,
): Promise<{ success: true; id: number }> => post(`/scripts/${scriptId}/phases`, data);
export const updatePhase = (
  scriptId: number,
  phaseId: number,
  data: Partial<PhaseRecord>,
): Promise<{ success: true }> => put(`/scripts/${scriptId}/phases/${phaseId}`, data);
export const deletePhase = (
  scriptId: number,
  phaseId: number,
): Promise<{ success: true }> => del(`/scripts/${scriptId}/phases/${phaseId}`);
export const reorderPhases = (
  scriptId: number,
  order: { id: number; phase_order: number }[],
): Promise<{ success: true }> => put(`/scripts/${scriptId}/phases/reorder`, order);

// Script variables
export const fetchScriptVariables = (scriptId: number): Promise<ScriptVariableRecord[]> =>
  get(`/scripts/${scriptId}/variables`);
export const saveScriptVariables = (
  scriptId: number,
  vars: Partial<ScriptVariableRecord>[],
): Promise<{ success: true }> => put(`/scripts/${scriptId}/variables`, vars);

// Databases
export const fetchDatabases = (): Promise<DatabaseRecord[]> => get("/databases");
export const fetchDatabase = (id: string): Promise<DatabaseRecord> => get(`/databases/${id}`);
export const createDatabase = (data: Partial<DatabaseRecord>): Promise<{ success: true; id: string }> =>
  post("/databases", data);
export const updateDatabase = (
  id: string,
  data: Partial<DatabaseRecord>,
): Promise<{ success: true }> => put(`/databases/${id}`, data);
export const deleteDatabase = (id: string): Promise<{ success: true }> => del(`/databases/${id}`);
export async function testDatabaseConnection(
  id: string,
): Promise<{ success: boolean; message?: string; error?: string }> {
  const res = await fetch(`${BASE}/databases/${id}/test`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  return res.json();
}

// Global variables
export const fetchGlobalVariables = (): Promise<ScriptVariableRecord[]> => get("/global-variables");
export const saveGlobalVariables = (
  vars: Partial<ScriptVariableRecord>[],
): Promise<{ success: true }> => put("/global-variables", vars);

// Runs
export const fetchRuns = (limit = 50, offset = 0): Promise<RunRecord[]> =>
  get(`/runs?limit=${limit}&offset=${offset}`);
export const fetchRun = (id: number): Promise<RunRecord> => get(`/runs/${id}`);
export const fetchScriptRuns = (scriptId: number): Promise<RunRecord[]> =>
  get(`/scripts/${scriptId}/runs`);

// Script status / control
export const fetchScriptStatus = (
  scriptId: number,
): Promise<{ running: boolean; startedAt?: string; outputLines?: number; exitCode?: number | null }> =>
  get(`/scripts/${scriptId}/status`);
export const stopScript = (scriptId: number): Promise<{ success: true; message: string }> =>
  post(`/scripts/${scriptId}/stop`);

// Dumps
export const fetchDumps = (): Promise<DumpFile[]> => get("/dumps");
export const deleteDump = (name: string): Promise<{ success: true }> => del(`/dumps/${name}`);
