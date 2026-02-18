import { ChevronDown, ChevronRight, Plus, Save, Trash2 } from "lucide-preact";
import {
  addPhase,
  editorScript,
  editorVars,
  loadScriptForEdit,
  openPhaseIndex,
  removePhase,
  savePhase,
  saveScript,
  saveVariables,
  saving,
  updateScriptLocal,
} from "../../store/editor";
import { scripts } from "../../store/scripts";
import { CmEditor } from "../cm-editor";
import { VariablesPanel } from "../variables-panel";
import { ScriptDatabasesPanel } from "../script-databases-panel";

export function EditorTab() {
  const script = editorScript.value;

  return (
    <div class="row">
      {/* Script selector */}
      <div class="col-md-3">
        <div class="card">
          <div class="card-header">Scripts</div>
          <div class="list-group list-group-flush">
            {scripts.value.map((s) => (
              <a
                key={s.id}
                class={`list-group-item list-group-item-action ${
                  script?.id === s.id ? "active" : ""
                }`}
                onClick={() => loadScriptForEdit(s.id)}
              >
                {s.name}
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Phase editor */}
      <div class="col-md-6">
        {script ? <PhaseAccordion /> : <EmptyState />}
      </div>

      {/* Variables + Databases sidebar */}
      <div class="col-md-3">
        {script ? (
          <>
            <VariablesPanel
              variables={editorVars}
              onSave={saveVariables}
              saving={saving.value}
            />
            <ScriptDatabasesPanel />
          </>
        ) : null}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div class="card">
      <div class="card-body text-center text-muted py-5">
        Select a script to edit
      </div>
    </div>
  );
}

function PhaseAccordion() {
  const script = editorScript.value;
  if (!script) return null;

  return (
    <div>
      {/* Script metadata */}
      <div class="card mb-2">
        <div class="card-body py-2">
          <div class="row g-2 align-items-center">
            <div class="col">
              <input
                type="text"
                class="form-control form-control-sm"
                value={script.name}
                onInput={(e) => updateScriptLocal({ name: (e.target as HTMLInputElement).value })}
                placeholder="Script name"
              />
            </div>
            <div class="col">
              <input
                type="text"
                class="form-control form-control-sm"
                value={script.description}
                onInput={(e) => updateScriptLocal({ description: (e.target as HTMLInputElement).value })}
                placeholder="Description"
              />
            </div>
            <div class="col-auto">
              <button
                class="btn btn-sm btn-primary"
                disabled={saving.value}
                onClick={() => saveScript({ name: script.name, description: script.description })}
                title="Save script"
              >
                <Save size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Phases */}
      {script.phases.map((phase, idx) => {
        const isOpen = openPhaseIndex.value === idx;
        return (
          <div key={phase.id} class="card mb-1">
            <div
              class="card-header phase-header d-flex justify-content-between align-items-center py-1"
              onClick={() => {
                openPhaseIndex.value = isOpen ? null : idx;
              }}
            >
              <div class="d-flex align-items-center gap-2">
                {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <span class={`badge phase-badge bg-${phaseColor(phase.phase_type)}`}>
                  {phase.phase_type}
                </span>
                <strong>{phase.name}</strong>
              </div>
              <div class="d-flex gap-1">
                <button
                  class="btn btn-sm btn-outline-danger"
                  title="Delete phase"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Delete phase "${phase.name}"?`)) {
                      removePhase(phase.id);
                    }
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            {isOpen && (
              <div class="card-body p-2">
                <div class="row g-2 mb-2">
                  <div class="col-md-4">
                    <input
                      type="text"
                      class="form-control form-control-sm"
                      value={phase.name}
                      onBlur={(e) =>
                        savePhase(phase.id, { name: (e.target as HTMLInputElement).value })
                      }
                      placeholder="Phase name"
                    />
                  </div>
                  <div class="col-md-4">
                    <select
                      class="form-select form-select-sm"
                      value={phase.phase_type}
                      onChange={(e) =>
                        savePhase(phase.id, {
                          phase_type: (e.target as HTMLSelectElement).value as PhaseType,
                        })
                      }
                    >
                      <option value="dump">dump</option>
                      <option value="backup">backup</option>
                      <option value="import">import</option>
                      <option value="transform">transform</option>
                      <option value="custom">custom</option>
                    </select>
                  </div>
                  <div class="col-md-4">
                    <div class="form-check form-switch mt-1">
                      <input
                        type="checkbox"
                        class="form-check-input"
                        checked={!!phase.enabled}
                        onChange={(e) =>
                          savePhase(phase.id, {
                            enabled: (e.target as HTMLInputElement).checked ? 1 : 0,
                          })
                        }
                      />
                      <label class="form-check-label">Enabled</label>
                    </div>
                  </div>
                </div>
                <CmEditor
                  value={phase.content}
                  onSave={(content) => savePhase(phase.id, { content })}
                />
              </div>
            )}
          </div>
        );
      })}

      {/* Add phase */}
      <button
        class="btn btn-sm btn-outline-primary mt-1"
        onClick={() =>
          addPhase({
            phase_order: script.phases.length + 1,
            phase_type: "custom",
            name: `Phase ${script.phases.length + 1}`,
          })
        }
      >
        <Plus size={14} /> Add Phase
      </button>
    </div>
  );
}

type PhaseType = "dump" | "backup" | "import" | "transform" | "custom";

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
