import { signal } from "@preact/signals";
import type { DumpFile } from "../types";
import * as api from "../lib/api";

export const dumps = signal<DumpFile[]>([]);
export const selectedDumpId = signal<number | null>(null);

export async function loadDumps(): Promise<void> {
  dumps.value = await api.fetchDumps();
}

export async function removeDump(name: string): Promise<void> {
  await api.deleteDump(name);
  await loadDumps();
}

/** Get tracked dumps (those with dump_id from DB) */
export function getTrackedDumps(): DumpFile[] {
  return dumps.value.filter((d) => d.dump_id != null);
}
