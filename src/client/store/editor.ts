import { signal } from "@preact/signals";
import type { PhaseRecord, ScriptVariableRecord, ScriptWithPhases } from "../types";
import * as api from "../lib/api";

export const editorScript = signal<ScriptWithPhases | null>(null);
export const editorVars = signal<ScriptVariableRecord[]>([]);
export const openPhaseIndex = signal<number | null>(null);
export const saving = signal(false);

export async function loadScriptForEdit(id: number): Promise<void> {
  const data = await api.fetchScript(id);
  editorScript.value = data;
  editorVars.value = data.variables;
  openPhaseIndex.value = data.phases.length > 0 ? 0 : null;
}

export function updateScriptLocal(data: Partial<ScriptWithPhases>): void {
  const script = editorScript.value;
  if (!script) return;
  editorScript.value = { ...script, ...data };
}

export async function saveScript(data: Partial<ScriptWithPhases>): Promise<void> {
  const script = editorScript.value;
  if (!script) return;
  saving.value = true;
  try {
    await api.updateScript(script.id, data);
    editorScript.value = { ...script, ...data };
  } finally {
    saving.value = false;
  }
}

export async function savePhase(phaseId: number, data: Partial<PhaseRecord>): Promise<void> {
  const script = editorScript.value;
  if (!script) return;
  saving.value = true;
  try {
    await api.updatePhase(script.id, phaseId, data);
    editorScript.value = {
      ...script,
      phases: script.phases.map((p) => (p.id === phaseId ? { ...p, ...data } : p)),
    };
  } finally {
    saving.value = false;
  }
}

export async function addPhase(phase: Partial<PhaseRecord>): Promise<void> {
  const script = editorScript.value;
  if (!script) return;
  const result = await api.createPhase(script.id, phase);
  await loadScriptForEdit(script.id);
  openPhaseIndex.value = script.phases.length;
  return;
}

export async function removePhase(phaseId: number): Promise<void> {
  const script = editorScript.value;
  if (!script) return;
  await api.deletePhase(script.id, phaseId);
  await loadScriptForEdit(script.id);
}

export async function saveVariables(): Promise<void> {
  const script = editorScript.value;
  if (!script) return;
  saving.value = true;
  try {
    await api.saveScriptVariables(script.id, editorVars.value);
  } finally {
    saving.value = false;
  }
}
