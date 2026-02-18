import { signal } from "@preact/signals";
import type { ScriptVariableRecord } from "../types";
import * as api from "../lib/api";

export const globalVars = signal<ScriptVariableRecord[]>([]);

export async function loadGlobalVars(): Promise<void> {
  globalVars.value = await api.fetchGlobalVariables();
}

export async function saveGlobalVars(): Promise<void> {
  await api.saveGlobalVariables(globalVars.value);
}
