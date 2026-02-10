/**
 * Process management service - track running shell processes
 */

import type { OutputLine, RunningProcess } from "../types";

/** Maximum number of output lines to buffer per process */
const MAX_OUTPUT_LINES = 1000;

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
 * Append output line to process buffer (ring buffer)
 */
export function appendOutput(scriptName: string, line: OutputLine): void {
  const proc = runningProcesses.get(scriptName);
  if (!proc) return;
  proc.output.push(line);
  if (proc.output.length > MAX_OUTPUT_LINES) {
    proc.output.shift();
  }
}

/**
 * Get buffered output for a process
 */
export function getOutput(scriptName: string): OutputLine[] {
  return runningProcesses.get(scriptName)?.output ?? [];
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
