import { useRef } from "preact/hooks";
import { useSignalEffect } from "@preact/signals";
import { terminalLines } from "../store/scripts";
import { escapeHtml } from "../lib/format";

export function Terminal() {
  const ref = useRef<HTMLDivElement>(null);

  // Auto-scroll when new lines arrive (signal-aware)
  useSignalEffect(() => {
    void terminalLines.value.length;
    if (ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight;
    }
  });

  return (
    <div ref={ref} class="terminal">
      {terminalLines.value.map((line, i) => {
        if (line.type === "phase_start") {
          return (
            <div key={i} class="phase-marker">
              ▶ {escapeHtml(line.phaseName ?? line.data)}
            </div>
          );
        }
        if (line.type === "phase_end") {
          const ok = line.exitCode === 0;
          return (
            <div key={i} class={ok ? "success" : "stderr"}>
              {ok ? "✓" : "✗"} {escapeHtml(line.phaseName ?? "Phase")} — exit {line.exitCode}
            </div>
          );
        }
        if (line.type === "exit") {
          return (
            <div key={i} class={line.exitCode === 0 ? "success" : "stderr"}>
              Process exited with code {line.exitCode ?? line.data}
            </div>
          );
        }
        return (
          <div key={i} class={line.type}>
            {escapeHtml(line.data)}
          </div>
        );
      })}
    </div>
  );
}
