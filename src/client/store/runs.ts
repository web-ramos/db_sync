import { signal } from "@preact/signals";
import type { RunRecord } from "../types";
import * as api from "../lib/api";

export const runs = signal<RunRecord[]>([]);
export const selectedRun = signal<RunRecord | null>(null);

export async function loadRuns(): Promise<void> {
  runs.value = await api.fetchRuns();
}

export async function selectRun(id: number): Promise<void> {
  selectedRun.value = await api.fetchRun(id);
}
