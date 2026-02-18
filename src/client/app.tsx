import { useEffect } from "preact/hooks";
import { SunMoon } from "lucide-preact";
import { activeTab, initTheme, setTab, toggleTheme } from "./store/ui";
import { loadScripts } from "./store/scripts";
import { ScriptsTab } from "./components/tabs/scripts-tab";
import { EditorTab } from "./components/tabs/editor-tab";
import { CredentialsTab } from "./components/tabs/credentials-tab";
import { RunsTab } from "./components/tabs/runs-tab";
import { DumpsTab } from "./components/tabs/dumps-tab";
import type { Tab } from "./types";

const TABS: { id: Tab; label: string }[] = [
  { id: "scripts", label: "Scripts" },
  { id: "editor", label: "Editor" },
  { id: "credentials", label: "Credentials" },
  { id: "runs", label: "Runs" },
  { id: "dumps", label: "Dumps" },
];

export function App() {
  useEffect(() => {
    initTheme();
    loadScripts();
  }, []);

  return (
    <div class="container-fluid py-3">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h4 class="mb-0">DB Sync UI</h4>
        <span class="theme-toggle" onClick={toggleTheme} title="Toggle theme">
          <SunMoon size={20} />
        </span>
      </div>

      <ul class="nav nav-tabs mb-3">
        {TABS.map((t) => (
          <li key={t.id} class="nav-item">
            <a
              class={`nav-link ${activeTab.value === t.id ? "active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </a>
          </li>
        ))}
      </ul>

      <TabContent />
    </div>
  );
}

function TabContent() {
  switch (activeTab.value) {
    case "scripts":
      return <ScriptsTab />;
    case "editor":
      return <EditorTab />;
    case "credentials":
      return <CredentialsTab />;
    case "runs":
      return <RunsTab />;
    case "dumps":
      return <DumpsTab />;
  }
}
