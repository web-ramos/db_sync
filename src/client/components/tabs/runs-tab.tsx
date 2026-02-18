import { useEffect } from "preact/hooks";
import { RefreshCw } from "lucide-preact";
import { loadRuns, runs, selectedRun, selectRun } from "../../store/runs";
import { formatDate, duration } from "../../lib/format";

export function RunsTab() {
  useEffect(() => {
    if (runs.value.length === 0) loadRuns();
  }, []);

  return (
    <div class="row">
      <div class="col-md-8">
        <div class="card">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span>Execution History</span>
            <button class="btn btn-sm btn-outline-primary" onClick={() => loadRuns()}>
              <RefreshCw size={14} />
            </button>
          </div>
          <div class="table-responsive">
            <table class="table table-sm table-hover mb-0">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Script</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Duration</th>
                  <th>Exit</th>
                </tr>
              </thead>
              <tbody>
                {runs.value.map((r) => (
                  <tr
                    key={r.id}
                    class={`run-status ${selectedRun.value?.id === r.id ? "table-active" : ""}`}
                    style="cursor:pointer"
                    onClick={() => selectRun(r.id)}
                  >
                    <td>{r.id}</td>
                    <td>{r.script_name ?? `Script #${r.script_id}`}</td>
                    <td>
                      <span class={`badge bg-${statusColor(r.status)}`}>{r.status}</span>
                    </td>
                    <td>{formatDate(r.started_at)}</td>
                    <td>{duration(r.started_at, r.finished_at)}</td>
                    <td>{r.exit_code ?? "-"}</td>
                  </tr>
                ))}
                {runs.value.length === 0 && (
                  <tr>
                    <td colSpan={6} class="text-center text-muted py-3">
                      No runs yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="col-md-4">
        <RunDetail />
      </div>
    </div>
  );
}

function RunDetail() {
  const run = selectedRun.value;
  if (!run) {
    return (
      <div class="card">
        <div class="card-body text-muted text-center py-5">Select a run to view details</div>
      </div>
    );
  }

  return (
    <div class="card">
      <div class="card-header">Run #{run.id}</div>
      <div class="card-body">
        <dl class="row mb-0">
          <dt class="col-sm-5">Status</dt>
          <dd class="col-sm-7">
            <span class={`badge bg-${statusColor(run.status)}`}>{run.status}</span>
          </dd>
          <dt class="col-sm-5">Started</dt>
          <dd class="col-sm-7">{formatDate(run.started_at)}</dd>
          <dt class="col-sm-5">Finished</dt>
          <dd class="col-sm-7">{run.finished_at ? formatDate(run.finished_at) : "-"}</dd>
          <dt class="col-sm-5">Duration</dt>
          <dd class="col-sm-7">{duration(run.started_at, run.finished_at)}</dd>
          <dt class="col-sm-5">Exit Code</dt>
          <dd class="col-sm-7">{run.exit_code ?? "-"}</dd>
          <dt class="col-sm-5">Triggered By</dt>
          <dd class="col-sm-7">{run.triggered_by}</dd>
        </dl>
        {run.phase_runs && run.phase_runs.length > 0 && (
          <div class="mt-3">
            <h6>Phase Runs</h6>
            <table class="table table-sm">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Status</th>
                  <th>Exit</th>
                </tr>
              </thead>
              <tbody>
                {run.phase_runs.map((pr) => (
                  <tr key={pr.id}>
                    <td>{pr.phase_order}</td>
                    <td>
                      <span class={`badge bg-${statusColor(pr.status)}`}>{pr.status}</span>
                    </td>
                    <td>{pr.exit_code ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function statusColor(status: string): string {
  switch (status) {
    case "completed":
      return "success";
    case "running":
      return "primary";
    case "failed":
      return "danger";
    case "killed":
      return "warning";
    case "pending":
      return "secondary";
    case "skipped":
      return "light";
    default:
      return "secondary";
  }
}
