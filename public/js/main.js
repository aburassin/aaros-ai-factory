/**
 * AAROS Standalone SPA Entrypoint
 * Hash router, real-time SSE event stream, live topbar agent telemetry, and manual job modal.
 */

import { api, esc } from "./api.js";
import { createFactoryView } from "./factory-view.js";
import { createPrototypeView } from "./prototype-view.js";
import { createJobsView } from "./jobs-view.js";
import { createAgentsView } from "./agents-view.js";
import { createMethodView } from "./method-view.js";
import { createPodcastStage } from "./podcast-stage.js";

const view = document.getElementById("view");
const notice = document.getElementById("notice");
const toastRegion = document.getElementById("toast-region");
const locationEl = document.getElementById("location");
const agentPillsEl = document.getElementById("agent-pills");
const sseEl = document.getElementById("sse-indicator");
const podcastStageBtn = document.getElementById("podcast-stage-btn");
const sidebarToggle = document.getElementById("sidebar-toggle");
const newJobDialog = document.getElementById("new-job");
const newJobForm = document.getElementById("new-job-form");

let agentStatus = { roles: [], browserBuild: false, enabled: true, agents: {} };
let selectedEvidence = null;
let currentRoute = "";
let routeSeq = 0;
const liveFeed = [];

function pushFeed(kind, title, detail = "") {
  liveFeed.unshift({ id: crypto.randomUUID(), at: Date.now(), kind, title, detail });
  if (liveFeed.length > 24) liveFeed.length = 24;
}

function showToast(message, isError = false) {
  if (!toastRegion || !message) return;
  const item = document.createElement("div");
  item.className = `toast-item${isError ? " error" : ""}`;
  item.innerHTML = `<span class="toast-dot" aria-hidden="true"></span><span>${esc(message)}</span>`;
  toastRegion.appendChild(item);
  setTimeout(() => {
    item.remove();
  }, 6000);
}

function report(message, isError = false) {
  if (!message) {
    notice.hidden = true;
    notice.textContent = "";
    notice.classList.remove("error");
    return;
  }
  if (isError) {
    // Persistent inline notification for errors (PDS v4 Notification Decision Tree)
    notice.hidden = false;
    notice.textContent = message;
    notice.classList.add("error");
  } else {
    // Transient bottom-left toast for low-friction confirmations
    notice.hidden = true;
    showToast(message, false);
  }
}

// Native PDS v4 CSS color-scheme switcher (.scheme-only-light / .scheme-light-dark / .scheme-only-dark)
const VALID_SCHEMES = ["scheme-only-light", "scheme-light-dark", "scheme-only-dark"];
function applyScheme(scheme) {
  const chosen = VALID_SCHEMES.includes(scheme) ? scheme : "scheme-only-light";
  document.documentElement.classList.remove(...VALID_SCHEMES);
  document.documentElement.classList.add(chosen);
  for (const btn of document.querySelectorAll(".scheme-btn")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.scheme === chosen));
  }
  try {
    localStorage.setItem("aaros-color-scheme", chosen);
  } catch {
    /* optional persistence */
  }
}

for (const btn of document.querySelectorAll(".scheme-btn")) {
  btn.addEventListener("click", () => applyScheme(btn.dataset.scheme));
}
try {
  const savedScheme = localStorage.getItem("aaros-color-scheme");
  if (savedScheme) applyScheme(savedScheme);
} catch {
  /* ignore */
}

// Collapsible navigation rail (PDS v4 p-canvas pattern)
if (sidebarToggle) {
  sidebarToggle.addEventListener("click", () => {
    const collapsed = document.body.classList.toggle("sidebar-collapsed");
    sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
    sidebarToggle.setAttribute("aria-label", collapsed ? "Expand navigation" : "Collapse navigation");
  });
}

function setNav(title, navKey) {
  locationEl.textContent = title;
  for (const link of document.querySelectorAll("aside nav a")) {
    if (link.dataset.nav === navKey) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

function renderTopbarAgents(status) {
  if (!status?.agents) return;
  agentStatus = status;
  const order = [
    ["chatgpt", "Strategist"],
    ["claude", "Builder"],
    ["neon", "Delivery"]
  ];
  agentPillsEl.innerHTML = order
    .map(([role, label]) => {
      const a = status.agents[role];
      const cls = a?.busy ? "busy" : a?.online ? "online" : "";
      const title = a?.reason || "";
      return `<a href="#agents" class="agent-pill ${cls}" title="${esc(title)}">${label}${a?.busy ? " · busy" : ""}</a>`;
    })
    .join("");
}

const factoryView = createFactoryView({
  view,
  report,
  getAgentStatus: () => agentStatus,
  getLiveFeed: () => liveFeed,
  pushFeed,
  getSelectedEvidence: () => selectedEvidence,
  clearSelectedEvidence: () => {
    selectedEvidence = null;
  }
});

const prototypeView = createPrototypeView({
  view,
  report,
  setSelectedEvidence: (ev) => {
    selectedEvidence = ev;
  }
});

const jobsView = createJobsView({
  view,
  report,
  openNewJobDialog: () => {
    newJobForm.reset();
    newJobForm.querySelector(".form-error").hidden = true;
    newJobDialog.showModal();
  }
});

const agentsView = createAgentsView({
  view,
  report,
  onStatusUpdate: renderTopbarAgents
});

const methodView = createMethodView({ view });

let stageJobCache = null;
let stageRecentCache = [];

const podcastStage = createPodcastStage({
  getCurrentJob: () => factoryView.getCurrentJob() || stageJobCache,
  getRecentJobs: () => (factoryView.getRecentJobs()?.length ? factoryView.getRecentJobs() : stageRecentCache),
  getAgentStatus: () => agentStatus,
  onSelectJob: async (jobId) => {
    stageJobCache = await api(`/api/factory/${encodeURIComponent(jobId)}`);
    if (location.hash.startsWith("#factory-run/")) {
      location.hash = `#factory-run/${jobId}`;
    }
  },
  onLaunchWorkspace: async (jobId) => {
    const status = await api(`/api/factory/${encodeURIComponent(jobId)}/launch`, "POST", {});
    stageJobCache = await api(`/api/factory/${encodeURIComponent(jobId)}`);
    report(`Live full-stack server running at ${status.url}`);
  }
});

if (podcastStageBtn) {
  podcastStageBtn.addEventListener("click", async () => {
    try {
      const queue = await api("/api/factory");
      stageRecentCache = queue.jobs || [];
      if (!factoryView.getCurrentJob() && stageRecentCache.length) {
        stageJobCache = await api(`/api/factory/${encodeURIComponent(stageRecentCache[0].job_id)}`);
      } else {
        stageJobCache = factoryView.getCurrentJob();
      }
      podcastStage.open(0);
    } catch (err) {
      report(err.message, true);
    }
  });
}

async function route() {
  const seq = ++routeSeq;
  const fragment = location.hash.slice(1) || "factory";
  currentRoute = fragment;
  report("");

  factoryView.destroy();
  methodView.destroy();

  try {
    if (fragment === "factory" || fragment === "") {
      setNav("Factory floor", "factory");
      await factoryView.load(null);
    } else if (fragment.startsWith("factory-run/")) {
      setNav("Project room", "factory");
      await factoryView.load(fragment.slice("factory-run/".length));
    } else if (fragment.startsWith("prototype/")) {
      setNav("Working prototype", "factory");
      await prototypeView.load(fragment.slice("prototype/".length));
    } else if (fragment === "jobs" || fragment.startsWith("jobs/")) {
      setNav("Job records", "jobs");
      await jobsView.loadQueue(fragment.includes("/") ? fragment.split("/")[1] : "");
    } else if (fragment.startsWith("job/")) {
      setNav("Job record", "jobs");
      await jobsView.loadManual(fragment.slice("job/".length));
    } else if (fragment === "agents") {
      setNav("Agents", "agents");
      await agentsView.load();
    } else if (fragment === "method") {
      setNav("AAR method", "method");
      methodView.load();
    } else {
      location.hash = "#factory";
    }
  } catch (err) {
    if (seq !== routeSeq) return;
    view.innerHTML = `<div class="panel"><h2>Unable to load view</h2><p>${esc(err.message)}</p><a class="btn small" href="#factory">Return to Factory floor</a></div>`;
    report(err.message, true);
  }
}

function connectSSE() {
  const es = new EventSource("/api/events");
  es.addEventListener("hello", (event) => {
    sseEl.textContent = "Live";
    sseEl.classList.add("live");
    try {
      const payload = JSON.parse(event.data);
      if (payload.agents) {
        renderTopbarAgents(payload.agents);
        const count = payload.agents.roles?.length ?? 0;
        pushFeed(
          "ok",
          `SSE stream connected · ${count}/3 agents online`,
          payload.agents.browserBuild ? "Isolated Chromium sandbox armed" : "Standard CLI dispatch ready"
        );
        if (currentRoute === "factory" || currentRoute.startsWith("factory-run/")) {
          factoryView.onLiveUpdate?.();
        }
      }
    } catch {
      /* ignore */
    }
  });

  es.addEventListener("agents:status", (event) => {
    try {
      const status = JSON.parse(event.data);
      renderTopbarAgents(status);
      const busyRoles = Object.values(status.agents || {}).filter((a) => a.busy).map((a) => a.label);
      pushFeed(
        busyRoles.length ? "active" : "ok",
        busyRoles.length ? `Agent executing: ${busyRoles.join(", ")}` : `Agent heartbeat · ${status.roles.length}/3 ready`,
        status.browserBuild ? "Chromium sandbox verified" : ""
      );
      if (currentRoute === "agents") agentsView.load();
      else if (currentRoute === "factory" || currentRoute.startsWith("factory-run/")) factoryView.onLiveUpdate?.();
    } catch {
      /* ignore */
    }
  });

  const handleJobChange = (event) => {
    try {
      const data = JSON.parse(event.data || "{}");
      if (event.type === "job:created") {
        pushFeed("active", `Job created: ${data.title || data.jobId?.slice(0, 8)}`, "Queued for immediate dispatch");
      } else if (data.state) {
        pushFeed("ok", `Job advanced to ${data.state}`, data.jobId?.slice(0, 8) || "");
      } else if (data.status) {
        pushFeed(data.status === "failed" ? "error" : "ok", `Agent run ${data.status}`, data.jobId?.slice(0, 8) || "");
      }
    } catch {
      /* ignore */
    }
    if (currentRoute === "factory" || currentRoute.startsWith("factory-run/")) {
      factoryView.refresh();
    } else if (currentRoute === "jobs" || currentRoute.startsWith("jobs/")) {
      jobsView.loadQueue(currentRoute.includes("/") ? currentRoute.split("/")[1] : "");
    } else if (currentRoute.startsWith("job/")) {
      jobsView.loadManual(currentRoute.slice("job/".length));
    } else if (currentRoute === "agents") {
      agentsView.load();
    }
    podcastStage.refresh();
  };

  es.addEventListener("job:created", handleJobChange);
  es.addEventListener("job:updated", handleJobChange);

  es.addEventListener("run:log", (event) => {
    try {
      const entry = JSON.parse(event.data);
      if (entry.level === "pass" || entry.level === "error") {
        pushFeed(entry.level === "pass" ? "ok" : "error", entry.message, entry.station || "");
      }
      if (currentRoute === "factory" || currentRoute.startsWith("factory-run/")) {
        factoryView.onRunLog?.(entry);
      }
    } catch {
      /* ignore */
    }
  });

  es.onerror = () => {
    sseEl.textContent = "Reconnecting…";
    sseEl.classList.remove("live");
    pushFeed("error", "SSE connection interrupted", "Attempting automatic reconnect");
  };
}

// Manual job modal
for (const btn of newJobDialog.querySelectorAll("[data-close]")) {
  btn.addEventListener("click", () => newJobDialog.close());
}

newJobForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const errEl = newJobForm.querySelector(".form-error");
  errEl.hidden = true;
  const submitBtn = event.submitter;
  if (submitBtn) submitBtn.disabled = true;
  try {
    const fd = new FormData(newJobForm);
    const payload = {
      id: crypto.randomUUID(),
      title: fd.get("title"),
      brief: fd.get("brief"),
      route: fd.get("route"),
      priority: fd.get("priority"),
      runId: fd.has("dispatch") ? crypto.randomUUID() : undefined
    };
    const created = await api("/api/jobs", "POST", payload);
    newJobDialog.close();
    location.hash = `#job/${created.job.id}`;
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

// Boot
api("/api/config")
  .then((cfg) => {
    const avatar = document.getElementById("owner-avatar");
    const nameEl = document.getElementById("owner-name");
    const wsEl = document.getElementById("workspace-label");
    if (avatar && cfg.ownerInitials) avatar.textContent = cfg.ownerInitials;
    if (nameEl && cfg.ownerName) nameEl.textContent = cfg.ownerName;
    if (wsEl && cfg.workspaceLabel) wsEl.textContent = cfg.workspaceLabel;
  })
  .catch(() => {});

api("/api/agents")
  .then((status) => renderTopbarAgents(status))
  .catch(() => {});

connectSSE();
window.addEventListener("hashchange", route);
route();
