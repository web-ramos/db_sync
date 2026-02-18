import { signal } from "@preact/signals";
import type { Tab } from "../types";

export const activeTab = signal<Tab>("scripts");
export const theme = signal<"light" | "dark">(
  (typeof document !== "undefined" &&
    (document.documentElement.getAttribute("data-bs-theme") as "light" | "dark")) ||
    "light",
);

export function setTab(tab: Tab): void {
  activeTab.value = tab;
}

export function toggleTheme(): void {
  theme.value = theme.value === "light" ? "dark" : "light";
  document.documentElement.setAttribute("data-bs-theme", theme.value);
  localStorage.setItem("theme", theme.value);
}

export function initTheme(): void {
  const saved = localStorage.getItem("theme") as "light" | "dark" | null;
  if (saved) {
    theme.value = saved;
    document.documentElement.setAttribute("data-bs-theme", saved);
  }
}
