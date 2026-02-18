import type { Signal } from "@preact/signals";
import { Plus, Save, Trash2 } from "lucide-preact";
import type { ScriptVariableRecord } from "../types";

interface Props {
  variables: Signal<ScriptVariableRecord[]>;
  onSave: () => void;
  saving: boolean;
}

export function VariablesPanel({ variables, onSave, saving }: Props) {
  const vars = variables.value;

  function update(idx: number, field: keyof ScriptVariableRecord, value: string) {
    const next = [...vars];
    next[idx] = { ...next[idx], [field]: value };
    variables.value = next;
  }

  function addVar() {
    variables.value = [
      ...vars,
      { id: 0, var_name: "", var_value: "", description: "", sensitive: 0 },
    ];
  }

  function removeVar(idx: number) {
    variables.value = vars.filter((_, i) => i !== idx);
  }

  return (
    <div class="card var-sidebar">
      <div class="card-header d-flex justify-content-between align-items-center">
        <span>Variables</span>
        <button class="btn btn-sm btn-outline-success" onClick={onSave} disabled={saving}>
          <Save size={14} /> Save
        </button>
      </div>
      <div class="card-body p-2">
        {vars.map((v, i) => (
          <div key={i} class="var-row d-flex gap-1 mb-1">
            <input
              type="text"
              class="form-control form-control-sm"
              value={v.var_name}
              placeholder="NAME"
              onInput={(e) => update(i, "var_name", (e.target as HTMLInputElement).value)}
              style="width:40%"
            />
            <input
              type="text"
              class="form-control form-control-sm"
              value={v.var_value}
              placeholder="value"
              onInput={(e) => update(i, "var_value", (e.target as HTMLInputElement).value)}
              style="width:50%"
            />
            <button class="btn btn-sm btn-outline-danger" onClick={() => removeVar(i)}>
              <Trash2 size={12} />
            </button>
          </div>
        ))}
        <button class="btn btn-sm btn-outline-primary mt-1" onClick={addVar}>
          <Plus size={14} /> Add
        </button>
      </div>
    </div>
  );
}
