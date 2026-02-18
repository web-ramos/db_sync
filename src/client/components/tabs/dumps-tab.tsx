import { useEffect } from "preact/hooks";
import { Download, Play, RefreshCw, Trash2 } from "lucide-preact";
import { dumps, loadDumps, removeDump, selectedDumpId } from "../../store/dumps";
import { formatDate, formatSize } from "../../lib/format";
import { setTab } from "../../store/ui";

export function DumpsTab() {
  useEffect(() => {
    if (dumps.value.length === 0) loadDumps();
  }, []);

  return (
    <div>
      <div class="d-flex justify-content-between mb-2">
        <h5>SQL Dumps</h5>
        <button class="btn btn-sm btn-outline-primary" onClick={() => loadDumps()}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>
      <div class="table-responsive">
        <table class="table table-sm table-hover">
          <thead>
            <tr>
              <th>Filename</th>
              <th>Size</th>
              <th>Modified</th>
              <th>Script</th>
              <th>Source</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {dumps.value.map((d) => (
              <tr key={d.name}>
                <td>
                  <code>{d.name}</code>
                </td>
                <td>{formatSize(d.size)}</td>
                <td>{formatDate(d.modified)}</td>
                <td>
                  {d.script_name ? (
                    <span class="badge bg-secondary">{d.script_name}</span>
                  ) : (
                    <span class="text-muted">-</span>
                  )}
                </td>
                <td>
                  {d.source_db ? (
                    <code class="small">{d.source_db}</code>
                  ) : (
                    <span class="text-muted">-</span>
                  )}
                </td>
                <td class="text-end text-nowrap">
                  {d.dump_id && (
                    <button
                      class="btn btn-sm btn-outline-success me-1"
                      title="Import from this dump"
                      onClick={() => {
                        selectedDumpId.value = d.dump_id!;
                        setTab("scripts");
                      }}
                    >
                      <Play size={14} /> Import
                    </button>
                  )}
                  <a
                    class="btn btn-sm btn-outline-primary me-1"
                    href={`/api/dumps/${encodeURIComponent(d.name)}/download`}
                    download
                  >
                    <Download size={14} />
                  </a>
                  <button
                    class="btn btn-sm btn-outline-danger"
                    onClick={() => {
                      if (confirm(`Delete ${d.name}?`)) removeDump(d.name);
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {dumps.value.length === 0 && (
              <tr>
                <td colSpan={6} class="text-center text-muted py-3">
                  No dumps found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
