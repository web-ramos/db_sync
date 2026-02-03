/**
 * Process management service - track running shell processes
 */

import type { RunningProcess } from "../types";

/** Store of currently running processes, keyed by script name */
const runningProcesses = new Map<string, RunningProcess>();

/**
 * Get a running process by script name
 */
export function getProcess(scriptName: string): RunningProcess | undefined {
  return runningProcesses.get(scriptName);
}

/**
 * Register a new running process
 */
export function setProcess(scriptName: string, process: RunningProcess): void {
  runningProcesses.set(scriptName, process);
}

/**
 * Remove a process from tracking
 */
export function deleteProcess(scriptName: string): boolean {
  return runningProcesses.delete(scriptName);
}

/**
 * Check if a script is currently running
 */
export function isRunning(scriptName: string): boolean {
  return runningProcesses.has(scriptName);
}

/**
 * Kill a running process and remove from tracking
 * Returns true if process was found and killed
 */
export function killProcess(scriptName: string): boolean {
  const running = runningProcesses.get(scriptName);
  if (running) {
    running.proc.kill();
    runningProcesses.delete(scriptName);
    return true;
  }
  return false;
}

/**
 * Get all running processes
 */
export function getAllProcesses(): Map<string, RunningProcess> {
  return runningProcesses;
}
