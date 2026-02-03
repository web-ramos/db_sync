import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { RunningProcess } from "../types";
import { deleteProcess, getAllProcesses, getProcess, isRunning, killProcess, setProcess } from "./process";

describe("Process Service", () => {
  // Create a mock process
  const createMockProcess = (scriptName: string): RunningProcess => ({
    proc: {
      kill: mock(() => {}),
    } as unknown as ReturnType<typeof Bun.spawn>,
    script: scriptName,
    startedAt: new Date(),
  });

  beforeEach(() => {
    // Clear all processes before each test
    const processes = getAllProcesses();
    for (const key of processes.keys()) {
      deleteProcess(key);
    }
  });

  describe("setProcess / getProcess", () => {
    test("stores and retrieves process", () => {
      const mockProc = createMockProcess("test.sh");

      setProcess("test.sh", mockProc);
      const retrieved = getProcess("test.sh");

      expect(retrieved).toBeDefined();
      expect(retrieved?.script).toBe("test.sh");
    });

    test("returns undefined for non-existent process", () => {
      const result = getProcess("nonexistent.sh");
      expect(result).toBeUndefined();
    });
  });

  describe("deleteProcess", () => {
    test("removes existing process", () => {
      const mockProc = createMockProcess("delete-me.sh");
      setProcess("delete-me.sh", mockProc);

      const result = deleteProcess("delete-me.sh");

      expect(result).toBe(true);
      expect(getProcess("delete-me.sh")).toBeUndefined();
    });

    test("returns false for non-existent process", () => {
      const result = deleteProcess("ghost.sh");
      expect(result).toBe(false);
    });
  });

  describe("isRunning", () => {
    test("returns true for running process", () => {
      const mockProc = createMockProcess("running.sh");
      setProcess("running.sh", mockProc);

      expect(isRunning("running.sh")).toBe(true);
    });

    test("returns false for non-running process", () => {
      expect(isRunning("not-running.sh")).toBe(false);
    });
  });

  describe("killProcess", () => {
    test("kills and removes running process", () => {
      const mockProc = createMockProcess("to-kill.sh");
      const killMock = mock(() => {});
      mockProc.proc.kill = killMock;

      setProcess("to-kill.sh", mockProc);

      const result = killProcess("to-kill.sh");

      expect(result).toBe(true);
      expect(killMock).toHaveBeenCalled();
      expect(getProcess("to-kill.sh")).toBeUndefined();
    });

    test("returns false for non-existent process", () => {
      const result = killProcess("ghost.sh");
      expect(result).toBe(false);
    });
  });

  describe("getAllProcesses", () => {
    test("returns all running processes", () => {
      setProcess("script1.sh", createMockProcess("script1.sh"));
      setProcess("script2.sh", createMockProcess("script2.sh"));
      setProcess("script3.sh", createMockProcess("script3.sh"));

      const all = getAllProcesses();

      expect(all.size).toBe(3);
      expect(all.has("script1.sh")).toBe(true);
      expect(all.has("script2.sh")).toBe(true);
      expect(all.has("script3.sh")).toBe(true);
    });

    test("returns empty map when no processes", () => {
      const all = getAllProcesses();
      expect(all.size).toBe(0);
    });
  });

  describe("process lifecycle", () => {
    test("full lifecycle: create, check, kill", () => {
      const mockProc = createMockProcess("lifecycle.sh");

      // Initially not running
      expect(isRunning("lifecycle.sh")).toBe(false);

      // Start process
      setProcess("lifecycle.sh", mockProc);
      expect(isRunning("lifecycle.sh")).toBe(true);
      expect(getProcess("lifecycle.sh")).toBeDefined();

      // Kill process
      killProcess("lifecycle.sh");
      expect(isRunning("lifecycle.sh")).toBe(false);
      expect(getProcess("lifecycle.sh")).toBeUndefined();
    });
  });
});
