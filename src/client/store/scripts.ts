import { signal } from "@preact/signals";
import type { OutputLine, PhaseRecord, ScriptRecord, ScriptWithPhases } from "../types";
import * as api from "../lib/api";

export const scripts = signal<ScriptRecord[]>([]);
export const selectedScript = signal<ScriptWithPhases | null>(null);
export const checkedPhases = signal<Set<number>>(new Set());
export const running = signal(false);
export const terminalLines = signal<OutputLine[]>([]);

export async function loadScripts(): Promise<void> {
  scripts.value = await api.fetchScripts();
}

export async function selectScript(id: number): Promise<void> {
  const data = await api.fetchScript(id);
  selectedScript.value = data;
  checkedPhases.value = new Set(data.phases.filter((p) => p.enabled).map((p) => p.id));
}

export function togglePhase(phaseId: number): void {
  const next = new Set(checkedPhases.value);
  if (next.has(phaseId)) next.delete(phaseId);
  else next.add(phaseId);
  checkedPhases.value = next;
}

export function toggleAllPhases(): void {
  const phases = selectedScript.value?.phases ?? [];
  const allChecked = phases.every((p) => checkedPhases.value.has(p.id));
  checkedPhases.value = allChecked ? new Set() : new Set(phases.map((p) => p.id));
}

export function clearTerminal(): void {
  terminalLines.value = [];
}

export function appendLine(line: OutputLine): void {
  terminalLines.value = [...terminalLines.value, line];
}

export function setLines(lines: OutputLine[]): void {
  terminalLines.value = lines;
}
