/**
 * Shared client utilities: API fetch wrapper, HTML escaping, time formatting.
 */

export const ROLE_NAMES = {
  chatgpt: "Strategist",
  claude: "Builder",
  neon: "Delivery Lead"
};

export const MODE_LABELS = {
  workspace: "Full-stack code workspace",
  webapp: "Working browser app",
  project: "Software delivery record",
  advice: "Decision or advice",
  prototype: "Working workflow prototype"
};

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}

export function formatTime(ts) {
  if (!ts) return "";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(ts);
}

export function formatShortTime(ts) {
  if (!ts) return "";
  return new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(ts);
}

export async function api(path, method = "GET", data = undefined) {
  const response = await fetch(path, {
    method,
    headers: data !== undefined ? { "Content-Type": "application/json" } : {},
    body: data !== undefined ? JSON.stringify(data) : undefined,
    cache: "no-store"
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status}).`);
  }
  return payload;
}
