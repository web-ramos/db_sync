import { useEffect } from "preact/hooks";
import {
  AlertTriangle,
  CheckCircle,
  Eye,
  EyeOff,
  Loader,
  Plus,
  RefreshCw,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-preact";
import {
  addDatabase,
  databases,
  loadDatabases,
  passwordsVisible,
  removeDatabase,
  saveDatabase,
  testConnection,
  testingConnections,
  testResults,
  togglePassword,
} from "../../store/credentials";
import type { DatabaseRecord } from "../../types";

export function CredentialsTab() {
  useEffect(() => {
    if (databases.value.length === 0) loadDatabases();
  }, []);

  const sources = databases.value.filter((db) => db.type === "PROD");
  const targets = databases.value.filter((db) => db.type === "LOCAL");

  return (
    <div>
      <div class="d-flex justify-content-between mb-3">
        <h5 class="mb-0">Database Credentials</h5>
        <button class="btn btn-sm btn-outline-primary" onClick={() => loadDatabases()}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* SOURCE (PROD) */}
      <DbSection
        label="SOURCE"
        subtitle="Production databases — handle with care"
        variant="danger"
        dbType="PROD"
        items={sources}
      />

      {/* TARGET (LOCAL) */}
      <DbSection
        label="TARGET"
        subtitle="Local databases"
        variant="success"
        dbType="LOCAL"
        items={targets}
      />
    </div>
  );
}

interface DbSectionProps {
  label: string;
  subtitle: string;
  variant: "danger" | "success";
  dbType: "PROD" | "LOCAL";
  items: DatabaseRecord[];
}

function DbSection({ label, subtitle, variant, dbType, items }: DbSectionProps) {
  const isDanger = variant === "danger";

  function handleAdd(): void {
    const id = prompt("Database ID (e.g. PROD_01, LOCAL_DB):");
    if (!id || !/^[A-Z][A-Z0-9_]*$/.test(id)) {
      if (id) alert("ID must be UPPER_SNAKE_CASE (e.g. PROD_01)");
      return;
    }
    const name = prompt("Database name:") || id;
    addDatabase({
      id,
      name,
      type: dbType,
      status: "ACTIVE",
      host: "",
      port: null,
      user: "",
      password: "",
      database: null,
      databases: null,
    });
  }

  return (
    <div class={`card border-${variant} mb-3`}>
      <div class={`card-header bg-${variant} bg-opacity-10 d-flex align-items-center gap-2`}>
        {isDanger && <AlertTriangle size={16} class="text-danger" />}
        <strong class={`text-${variant}`}>{label}</strong>
        <span class="text-muted small">{subtitle}</span>
        <button
          class={`btn btn-sm btn-outline-${variant} ms-auto`}
          onClick={handleAdd}
        >
          <Plus size={14} /> Add
        </button>
      </div>
      {items.length > 0 ? (
        <div class="table-responsive">
          <table class="table table-sm table-hover mb-0">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Host</th>
                <th>Port</th>
                <th>User</th>
                <th>Password</th>
                <th>Database</th>
                <th>Type</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((db) => (
                <DbRow key={db.id} db={db} variant={variant} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div class="card-body text-muted text-center py-3">
          No {label.toLowerCase()} databases
        </div>
      )}
    </div>
  );
}

function DbRow({ db, variant }: { db: DatabaseRecord; variant: "danger" | "success" }) {
  const visible = passwordsVisible.value.has(db.id);
  const isDanger = variant === "danger";
  const isDeactivated = db.status === "DEACTIVATED";
  const isTesting = testingConnections.value.has(db.id);
  const result = testResults.value.get(db.id);

  function onBlur(field: keyof DatabaseRecord, value: string): void {
    saveDatabase(db.id, { [field]: value } as Partial<DatabaseRecord>);
  }

  function handleToggleType(): void {
    const newType = db.type === "PROD" ? "LOCAL" : "PROD";
    if (
      newType === "PROD" &&
      !confirm("Switch to PROD type? This marks the database as a production source.")
    ) {
      return;
    }
    saveDatabase(db.id, { type: newType });
  }

  function handleToggleStatus(): void {
    const newStatus = db.status === "ACTIVE" ? "DEACTIVATED" : "ACTIVE";
    saveDatabase(db.id, { status: newStatus });
  }

  return (
    <tr class={isDeactivated ? "text-muted opacity-50" : ""}>
      <td>
        <code class={isDanger ? "text-danger" : ""}>{db.id}</code>
      </td>
      <td>
        <input
          type="text"
          class="form-control form-control-sm"
          value={db.name}
          onBlur={(e) => onBlur("name", (e.target as HTMLInputElement).value)}
        />
      </td>
      <td>
        <input
          type="text"
          class={`form-control form-control-sm ${isDanger ? "border-danger border-opacity-50" : ""}`}
          value={db.host}
          onBlur={(e) => onBlur("host", (e.target as HTMLInputElement).value)}
        />
      </td>
      <td>
        <input
          type="text"
          class="form-control form-control-sm"
          value={db.port ?? ""}
          onBlur={(e) => onBlur("port", (e.target as HTMLInputElement).value)}
          style="width:70px"
        />
      </td>
      <td>
        <input
          type="text"
          class="form-control form-control-sm"
          value={db.user}
          onBlur={(e) => onBlur("user", (e.target as HTMLInputElement).value)}
        />
      </td>
      <td>
        <div class="input-group input-group-sm">
          <input
            type={visible ? "text" : "password"}
            class="form-control form-control-sm password-field"
            value={db.password}
            onBlur={(e) => onBlur("password", (e.target as HTMLInputElement).value)}
          />
          <button class="btn btn-outline-secondary" onClick={() => togglePassword(db.id)}>
            {visible ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </div>
      </td>
      <td>
        <input
          type="text"
          class="form-control form-control-sm"
          value={db.database ?? db.databases ?? ""}
          onBlur={(e) => onBlur("database", (e.target as HTMLInputElement).value)}
        />
      </td>
      <td>
        <button
          class={`btn btn-sm btn-outline-${db.type === "PROD" ? "danger" : "success"}`}
          title="Toggle type PROD/LOCAL"
          onClick={handleToggleType}
          style="font-size:0.7rem"
        >
          {db.type}
        </button>
      </td>
      <td>
        <button
          class={`btn btn-sm btn-outline-${isDeactivated ? "secondary" : (isDanger ? "danger" : "success")}`}
          title={isDeactivated ? "Activate" : "Deactivate"}
          onClick={handleToggleStatus}
          style="font-size:0.7rem"
        >
          {db.status === "ACTIVE" ? "ACTIVE" : "OFF"}
        </button>
      </td>
      <td>
        <div class="d-flex gap-1">
          {/* Test connection */}
          <button
            class={`btn btn-sm ${result ? (result.success ? "btn-outline-success" : "btn-outline-danger") : "btn-outline-secondary"}`}
            title={result ? result.message : "Test connection"}
            onClick={() => testConnection(db.id)}
            disabled={isTesting}
          >
            {isTesting ? (
              <Loader size={14} class="spin" />
            ) : result ? (
              result.success ? (
                <Wifi size={14} />
              ) : (
                <WifiOff size={14} />
              )
            ) : (
              <Wifi size={14} />
            )}
          </button>

          {/* Delete */}
          <button
            class="btn btn-sm btn-outline-danger"
            onClick={() => {
              if (confirm(`Delete ${db.id} (${db.name})?`)) removeDatabase(db.id);
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </td>
    </tr>
  );
}
