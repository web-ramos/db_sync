import { Database, Play, RefreshCw, Square, ToggleLeft } from "lucide-preact";
import {
  checkedPhases,
  loadScripts,
  running,
  scripts,
  selectScript,
  selectedScript,
  toggleAllPhases,
  togglePhase,
} from "../../store/scripts";
import { getTrackedDumps, loadDumps, selectedDumpId } from "../../store/dumps";
import { connectWebSocket, sendKill } from "../../hooks/use-websocket";
import { Terminal } from "../terminal";
import { formatDate, formatSize } from "../../lib/format";
import { useEffect } from "preact/hooks";

export function ScriptsTab() {
  useEffect(() => {
    loadDumps();
  }, []);

  return (
    <div class="row">
      <div class="col-md-4">
        <ScriptList />
      </div>
      <div class="col-md-8">
        <PhaseSelector />
        <div class="card">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span>
              Output: <span>{selectedScript.value?.name ?? "-"}</span>
            </span>
            <button
              class="btn btn-sm btn-danger"
              disabled={!running.value}
              onClick={sendKill}
            >
              <Square size={14} /> Stop
            </button>
          </div>
          <div class="card-body p-0">
            <Terminal />
          </div>
        </div>
      </div>
    </div>
  );
}

function ScriptList() {
  return (
    <div class="card">
      <div class="card-header d-flex justify-content-between align-items-center">
        <span>Available Scripts</span>
        <button class="btn btn-sm btn-outline-primary" onClick={() => loadScripts()}>
          <RefreshCw size={14} />
        </button>
      </div>
      <div class="list-group list-group-flush">
        {scripts.value.map((s) => (
          <a
            key={s.id}
            class={`list-group-item list-group-item-action script-item ${
              selectedScript.value?.id === s.id ? "active" : ""
            }`}
            onClick={() => selectScript(s.id)}
          >
            <div class="d-flex justify-content-between align-items-center">
              <div>
                <strong>{s.name}</strong>
                {s.dangerous ? (
                  <span class="badge text-danger ms-1 badge-dangerous">DANGEROUS</span>
                ) : null}
              </div>
              <button
                class="btn btn-sm btn-outline-success"
                title="Quick Run"
                onClick={(e) => {
                  e.stopPropagation();
                  selectScript(s.id).then(() => runAll(s.id));
                }}
              >
                <Play size={14} />
              </button>
            </div>
            <div class="script-meta text-muted">
              {s.phase_count ?? 0} phases
              {s.description ? ` — ${s.description}` : ""}
            </div>
          </a>
        ))}
        {scripts.value.length === 0 && (
          <div class="list-group-item text-muted">No scripts found</div>
        )}
      </div>
    </div>
  );
}

function runAll(scriptId: number) {
  const phases = [...checkedPhases.value];
  const dumpId = selectedDumpId.value ?? undefined;
  connectWebSocket(scriptId, phases, dumpId);
  // Clear dump selection after run
  selectedDumpId.value = null;
}

function PhaseSelector() {
  const script = selectedScript.value;
  if (!script) return null;

  const hasDumpPhases = script.phases.some((p) => p.phase_type === "dump");
  const availableDumps = getTrackedDumps().filter((d) => {
    // If script has source_db, filter dumps by matching source_db
    if (script.source_db && d.source_db) return d.source_db === script.source_db;
    return true;
  });

  const activeDump = selectedDumpId.value
    ? availableDumps.find((d) => d.dump_id === selectedDumpId.value)
    : null;

  return (
    <div class="card mb-2">
      <div class="card-body py-2">
        <div class="d-flex justify-content-between align-items-center mb-1">
          <strong>{script.name}</strong>
          <div class="d-flex align-items-center gap-1">
            <button class="btn btn-sm btn-outline-secondary" onClick={toggleAllPhases}>
              <ToggleLeft size={14} /> Toggle All
            </button>
            {hasDumpPhases && availableDumps.length > 0 && (
              <DumpSelector dumps={availableDumps} />
            )}
            <button
              class="btn btn-sm btn-success"
              disabled={running.value}
              onClick={() => runAll(script.id)}
            >
              <Play size={14} /> {activeDump ? "Import from Dump" : "Run Selected"}
            </button>
          </div>
        </div>
        {activeDump && (
          <div class="alert alert-info py-1 px-2 mb-1 small">
            <Database size={12} /> Using dump: <strong>{activeDump.name}</strong>{" "}
            ({formatSize(activeDump.size)}, {formatDate(activeDump.modified)})
            {" — "}dump phases will be skipped
            <button
              class="btn btn-sm btn-link p-0 ms-2"
              onClick={() => { selectedDumpId.value = null; }}
            >
              Clear
            </button>
          </div>
        )}
        <div class="d-flex flex-wrap gap-2">
          {script.phases.map((p) => (
            <label
              key={p.id}
              class={`form-check form-check-inline ${
                activeDump && p.phase_type === "dump" ? "opacity-50" : ""
              }`}
            >
              <input
                type="checkbox"
                class="form-check-input phase-check"
                checked={checkedPhases.value.has(p.id)}
                onChange={() => togglePhase(p.id)}
                disabled={!!(activeDump && p.phase_type === "dump")}
              />
              <span class="form-check-label">
                <span class={`badge phase-badge bg-${phaseColor(p.phase_type)}`}>
                  {p.phase_type}
                </span>{" "}
                {p.name}
              </span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

function DumpSelector({ dumps }: { dumps: ReturnType<typeof getTrackedDumps> }) {
  return (
    <div class="dropdown">
      <button
        class={`btn btn-sm ${selectedDumpId.value ? "btn-info" : "btn-outline-info"} dropdown-toggle`}
        data-bs-toggle="dropdown"
        onClick={(e) => {
          // Manual dropdown toggle since we don't use Bootstrap JS
          const menu = (e.currentTarget as HTMLElement).nextElementSibling;
          if (menu) menu.classList.toggle("show");
        }}
      >
        <Database size={14} /> Use Dump
      </button>
      <ul class="dropdown-menu" style={{ minWidth: "320px", right: 0, left: "auto" }}>
        {selectedDumpId.value && (
          <li>
            <a
              class="dropdown-item text-muted"
              onClick={() => { selectedDumpId.value = null; }}
            >
              Clear selection
            </a>
          </li>
        )}
        {dumps.map((d) => (
          <li key={d.dump_id}>
            <a
              class={`dropdown-item ${selectedDumpId.value === d.dump_id ? "active" : ""}`}
              onClick={() => { selectedDumpId.value = d.dump_id!; }}
            >
              <div>
                <strong>{d.name}</strong>
              </div>
              <small class="text-muted">
                {formatSize(d.size)} — {formatDate(d.modified)}
                {d.script_name && ` — ${d.script_name}`}
              </small>
            </a>
          </li>
        ))}
        {dumps.length === 0 && (
          <li>
            <span class="dropdown-item text-muted">No tracked dumps</span>
          </li>
        )}
      </ul>
    </div>
  );
}

function phaseColor(type: string): string {
  switch (type) {
    case "dump":
      return "primary";
    case "backup":
      return "warning";
    case "import":
      return "success";
    case "transform":
      return "info";
    default:
      return "secondary";
  }
}
