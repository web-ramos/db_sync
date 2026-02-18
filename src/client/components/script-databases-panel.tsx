import { useEffect } from "preact/hooks";
import { AlertTriangle, Database, Eye, EyeOff, X } from "lucide-preact";
import { databases, loadDatabases, passwordsVisible, togglePassword } from "../store/credentials";
import { editorScript, saveScript } from "../store/editor";
import type { DatabaseRecord } from "../types";

const ENV_FIELDS = ["HOST", "PORT", "USER", "PASSWORD", "DATABASE"] as const;

export function ScriptDatabasesPanel() {
  const script = editorScript.value;

  useEffect(() => {
    if (databases.value.length === 0) loadDatabases();
  }, []);

  if (!script) return null;

  const allDbs = databases.value;
  const sourceDb = allDbs.find((db) => db.id === script.source_db) ?? null;
  const targetDb = allDbs.find((db) => db.id === script.target_db) ?? null;

  return (
    <div class="card mt-2">
      <div class="card-header py-1 d-flex align-items-center gap-1">
        <Database size={14} />
        <span>Databases</span>
      </div>
      <div class="card-body p-2">
        {/* Source */}
        <DbBinding
          label="SOURCE"
          variant="danger"
          dbId={script.source_db}
          db={sourceDb}
          allDbs={allDbs}
          onChange={(id) => saveScript({ source_db: id })}
        />

        {/* Target */}
        <DbBinding
          label="TARGET"
          variant="success"
          dbId={script.target_db}
          db={targetDb}
          allDbs={allDbs}
          onChange={(id) => saveScript({ target_db: id })}
        />
      </div>
    </div>
  );
}

interface DbBindingProps {
  label: string;
  variant: "danger" | "success";
  dbId: string | null;
  db: DatabaseRecord | null;
  allDbs: DatabaseRecord[];
  onChange: (id: string | null) => void;
}

function DbBinding({ label, variant, dbId, db, allDbs, onChange }: DbBindingProps) {
  const filteredDbs = allDbs.filter(
    (d) =>
      d.status === "ACTIVE" &&
      (variant === "danger" ? d.type === "PROD" : d.type === "LOCAL"),
  );

  return (
    <div class="mb-2">
      <div class="d-flex align-items-center gap-2 mb-1">
        <span class={`badge bg-${variant}`} style="font-size:0.65rem">
          {label}
        </span>

        <select
          class="form-select form-select-sm"
          style="width:auto;max-width:180px"
          value={dbId ?? ""}
          onChange={(e) => {
            const val = (e.target as HTMLSelectElement).value;
            onChange(val || null);
          }}
        >
          <option value="">— none —</option>
          {filteredDbs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.id}: {d.name}
            </option>
          ))}
        </select>

        {dbId && (
          <button
            class="btn btn-sm p-0 text-muted"
            title="Unbind"
            onClick={() => onChange(null)}
          >
            <X size={12} />
          </button>
        )}
      </div>

      {db ? <DbDetails db={db} /> : null}
    </div>
  );
}

function DbDetails({ db }: { db: DatabaseRecord }) {
  const visible = passwordsVisible.value.has(db.id);
  const isDanger = db.type === "PROD";

  return (
    <div class={`small border rounded p-2 ${isDanger ? "border-danger border-opacity-25" : ""}`}>
      {isDanger && (
        <div class="text-danger small mb-1 d-flex align-items-center gap-1">
          <AlertTriangle size={12} /> Production
        </div>
      )}
      <table class="table table-sm table-borderless mb-0" style="font-size:0.78rem">
        <tbody>
          <EnvRow envKey={`${db.id}_HOST`} value={db.host} />
          {db.port ? <EnvRow envKey={`${db.id}_PORT`} value={String(db.port)} /> : null}
          <EnvRow envKey={`${db.id}_USER`} value={db.user} />
          <tr>
            <td class="text-muted py-0 pe-2" style="width:45%">
              <code class="small">${db.id}_PASSWORD</code>
            </td>
            <td class="py-0 d-flex align-items-center gap-1">
              <span class="password-field">
                {visible ? db.password : "••••••••"}
              </span>
              <button
                class="btn btn-sm p-0 text-muted"
                onClick={() => togglePassword(db.id)}
              >
                {visible ? <EyeOff size={12} /> : <Eye size={12} />}
              </button>
            </td>
          </tr>
          <EnvRow
            envKey={`${db.id}_DATABASE`}
            value={db.database ?? db.databases ?? "—"}
          />
        </tbody>
      </table>
    </div>
  );
}

function EnvRow({ envKey, value }: { envKey: string; value: string }) {
  return (
    <tr>
      <td class="text-muted py-0 pe-2" style="width:45%">
        <code class="small">${envKey}</code>
      </td>
      <td class="py-0">{value}</td>
    </tr>
  );
}
