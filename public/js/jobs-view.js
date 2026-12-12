/**
 * Job Records Queue & Manual Job Editor View
 */

import { aarLabels, aarPositions, aarStages } from "/shared/workflow.js";
import { MODE_LABELS, ROLE_NAMES, api, esc, formatTime } from "./api.js";

const RUN_STATUSES = {
  queued: "Queued",
  running: "In progress",
  completed: "Returned",
  failed: "Failed",
  interrupted: "Needs follow-up"
};

export function createJobsView({ view, report, openNewJobDialog }) {
  let jobs = [];
  let currentManual = null;
  const filters = { query: "", stage: "" };

  function isDelivered(job) {
    return Boolean(job.live_proof || ["proved", "closed", "build_done", "advice_closed"].includes(job.factory_state));
  }

  function renderQueueList() {
    const container = view.querySelector("#queue-list");
    if (!container) return;
    const q = filters.query.trim().toLowerCase();
    let rows = jobs.filter((job) => {
      const stageNum = job.factory_state ? aarPositions[job.factory_state] ?? job.stage : job.stage;
      const matchesStage =
        filters.stage === ""
          ? true
          : filters.stage === "delivered"
            ? isDelivered(job)
            : stageNum === Number(filters.stage);
      return matchesStage && `${job.title} ${job.brief}`.toLowerCase().includes(q);
    });

    if (!q) {
      const order = { High: 0, Normal: 1, Low: 2 };
      rows = [...rows].sort((a, b) => Number(isDelivered(a)) - Number(isDelivered(b)) || order[a.priority] - order[b.priority] || b.updated - a.updated);
    }

    if (!rows.length) {
      container.innerHTML = `<div class="panel empty-state">
        <h3>No matching jobs</h3>
        <p>Start a new AAROS factory job or adjust your filters.</p>
        <div class="action-bar center-actions">
          <a class="btn primary" href="#factory">Start AAROS job</a>
          <button type="button" class="btn secondary" data-open-new-job>Manual job record</button>
        </div>
      </div>`;
      return;
    }

    container.innerHTML = `<div class="panel p-0"><div class="job-list">${rows
      .map((job) => {
        const href = job.factory_state ? `#factory-run/${job.id}` : `#job/${job.id}`;
        const label = job.factory_state ? aarLabels[job.factory_state] ?? job.factory_state : aarStages[job.stage]?.name ?? "Stage";
        const pillClass = isDelivered(job) ? "ready" : job.factory_state === "direction" || job.factory_state === "plan" ? "pending" : "";
        return `<a class="job-row" href="${href}">
          <span>
            <strong>${esc(job.title)}</strong>
            <small>${esc(ROLE_NAMES[job.route] ?? job.route)} · ${esc(job.brief)}</small>
          </span>
          ${job.mode ? `<span class="pill navy">${esc(MODE_LABELS[job.mode] ?? job.mode)}</span>` : `<span></span>`}
          <span class="pill ${pillClass}">${esc(label)}</span>
          <span class="pill">${esc(job.priority)}</span>
        </a>`;
      })
      .join("")}</div></div>`;
  }

  async function loadQueue(stageFilter = "") {
    currentManual = null;
    filters.stage = stageFilter ?? "";
    const data = await api("/api/jobs");
    jobs = data.jobs || [];

    const total = jobs.length;
    const delivered = jobs.filter(isDelivered).length;
    const inRealise = jobs.filter((j) => (aarPositions[j.factory_state] ?? j.stage) >= 4 && !isDelivered(j)).length;
    const awaitingDecision = jobs.filter((j) => ["direction", "plan", "verified", "accepted"].includes(j.factory_state)).length;

    view.innerHTML = `
      <header class="page-header">
        <div>
          <span class="eyebrow">REGISTER</span>
          <h1>Job records</h1>
          <p>Every governed factory run and manual delivery record in one searchable ledger.</p>
        </div>
        <div class="header-tools">
          <button type="button" class="btn secondary" data-open-new-job>+ Manual job</button>
          <a class="btn primary" href="#factory">Start AAROS job</a>
        </div>
      </header>

      <div class="metrics-strip">
        <div class="metric-card"><span>Total records</span><strong>${total}</strong></div>
        <div class="metric-card"><span>Awaiting owner gate</span><strong>${awaitingDecision}</strong></div>
        <div class="metric-card"><span>In Realise</span><strong>${inRealise}</strong></div>
        <div class="metric-card"><span>Delivered / Closed</span><strong>${delivered}</strong></div>
      </div>

      <div class="filters-bar">
        <input id="jobs-search" type="search" placeholder="Search titles and briefs…" value="${esc(filters.query)}">
        <select id="jobs-stage-filter" aria-label="Filter by stage">
          <option value="">All stages</option>
          ${aarStages.map((s) => `<option value="${s.index}">0${s.index + 1} · ${esc(s.name)}</option>`).join("")}
          <option value="delivered">Delivered / Closed</option>
        </select>
      </div>
      <div id="queue-list"></div>
    `;
    view.querySelector("#jobs-stage-filter").value = filters.stage;
    renderQueueList();
  }

  function renderManualJob(data) {
    currentManual = data;
    const { job, runs } = data;
    const stage = aarStages[job.stage];
    const sel = (a, b) => (a === b ? " selected" : "");

    view.innerHTML = `
      <header class="page-header">
        <div>
          <a class="btn subtle small mb-8" href="#jobs">← Back to job records</a>
          <div><span class="eyebrow">${esc(stage.phase.toUpperCase())} · ${esc(stage.name.toUpperCase())} · BRIEF v${job.revision}</span></div>
          <h1>${esc(job.title)}</h1>
        </div>
        ${job.live_proof ? `<span class="pill ready">Verified live</span>` : ""}
      </header>

      <div class="factory-grid">
        <section class="panel">
          <h2>Job record</h2>
          <form id="manual-job-form">
            <label>Title<input name="title" maxlength="170" required value="${esc(job.title)}"></label>
            <label>Idea / outcome<textarea name="brief" maxlength="8000" rows="4" required>${esc(job.brief)}</textarea></label>
            <div class="field-row">
              <label>Lead
                <select name="route">
                  <option value="chatgpt"${sel(job.route, "chatgpt")}>Codex · ChatGPT</option>
                  <option value="neon"${sel(job.route, "neon")}>Neon</option>
                  <option value="claude"${sel(job.route, "claude")}>Claude</option>
                </select>
              </label>
              <label>Priority
                <select name="priority">
                  ${["Normal", "High", "Low"].map((p) => `<option${sel(job.priority, p)}>${p}</option>`).join("")}
                </select>
              </label>
            </div>
            <label>Current stage
              <select name="stage">
                ${aarStages
                  .slice(0, job.stage + 2)
                  .map((s) => `<option value="${s.index}"${sel(job.stage, s.index)}>0${s.index + 1} · ${esc(s.name)}</option>`)
                  .join("")}
              </select>
            </label>
            <label>Acceptance case<textarea name="acceptance" maxlength="4000" rows="2">${esc(job.acceptance)}</textarea></label>
            <label>Decision or next action<textarea name="decision" maxlength="4000" rows="2">${esc(job.decision)}</textarea></label>
            <details class="gate-details" ${job.stage >= 4 ? "open" : ""}>
              <summary>Evidence, acceptance &amp; release</summary>
              <div class="mt-10">
                <label>Verification evidence<textarea name="evidence" maxlength="8000" rows="2">${esc(job.evidence)}</textarea></label>
                <label>Business acceptance owner<input name="acceptance_owner" maxlength="180" value="${esc(job.acceptance_owner)}"></label>
                <label>Business acceptance decision<textarea name="accepted" maxlength="4000" rows="2">${esc(job.accepted)}</textarea></label>
                <label>Release owner<input name="release_owner" maxlength="180" value="${esc(job.release_owner)}"></label>
                <label>Release authorization<textarea name="authorized" maxlength="4000" rows="2">${esc(job.authorized)}</textarea></label>
                <label>Live proof<textarea name="live_proof" maxlength="8000" rows="2">${esc(job.live_proof)}</textarea></label>
              </div>
            </details>
            <div class="dialog-actions">
              <button type="button" class="btn danger" data-archive-job>Archive</button>
              <button type="submit" class="btn primary">Save changes</button>
            </div>
          </form>
        </section>

        <section class="panel">
          <h2>Direct AI assignments</h2>
          <form id="manual-dispatch-form" class="mb-16">
            <label>Assistant
              <select name="role">
                <option value="chatgpt"${sel(job.route, "chatgpt")}>Codex · ChatGPT</option>
                <option value="claude"${sel(job.route, "claude")}>Claude</option>
                <option value="neon"${sel(job.route, "neon")}>Neon</option>
              </select>
            </label>
            <label>Assignment<textarea name="ask" maxlength="2000" rows="3" placeholder="Give the assistant a specific question or review task."></textarea></label>
            <button type="submit" class="btn primary">Queue assignment</button>
          </form>
          <div id="manual-runs-list">
            ${
              runs.length
                ? runs
                    .map(
                      (r) => `
                    <details class="room-section" open>
                      <summary>${esc(ROLE_NAMES[r.role] ?? r.role)} · <span class="pill ${
                        r.status === "completed" ? "ready" : r.status === "failed" ? "error" : "pending"
                      }">${esc(RUN_STATUSES[r.status] ?? r.status)}</span></summary>
                      <p class="text-xs muted my-6">Brief v${r.revision} · ${esc(formatTime(r.created))}</p>
                      ${r.ask ? `<p class="text-sm"><strong>Ask:</strong> ${esc(r.ask)}</p>` : ""}
                      ${r.result ? `<div class="return-full">${esc(r.result)}</div>` : ""}
                    </details>`
                    )
                    .join("")
                : `<p class="muted">AI responses will appear here.</p>`
            }
          </div>
        </section>
      </div>
    `;
  }

  async function loadManual(jobId) {
    const data = await api(`/api/jobs/${encodeURIComponent(jobId)}`);
    renderManualJob(data);
  }

  view.addEventListener("input", (event) => {
    if (event.target.id === "jobs-search") {
      filters.query = event.target.value;
      renderQueueList();
    }
  });

  view.addEventListener("change", (event) => {
    if (event.target.id === "jobs-stage-filter") {
      filters.stage = event.target.value;
      renderQueueList();
    }
  });

  view.addEventListener("click", async (event) => {
    if (event.target.closest("[data-open-new-job]")) {
      openNewJobDialog();
      return;
    }
    if (event.target.closest("[data-archive-job]") && currentManual) {
      if (!confirm("Archive this job record?")) return;
      try {
        await api(`/api/jobs/${currentManual.job.id}`, "PATCH", {
          updated: currentManual.job.updated,
          archive: true
        });
        location.hash = "#jobs";
        report("Job archived.");
      } catch (err) {
        report(err.message, true);
      }
    }
  });

  view.addEventListener("submit", async (event) => {
    const saveForm = event.target.closest("#manual-job-form");
    if (saveForm && currentManual) {
      event.preventDefault();
      const btn = event.submitter;
      if (btn) btn.disabled = true;
      report("");
      try {
        const fd = new FormData(saveForm);
        const payload = Object.fromEntries(fd);
        payload.stage = Number(payload.stage);
        payload.updated = currentManual.job.updated;
        const updated = await api(`/api/jobs/${currentManual.job.id}`, "PATCH", payload);
        renderManualJob(updated);
        report("Changes saved.");
      } catch (err) {
        report(err.message, true);
      } finally {
        if (btn) btn.disabled = false;
      }
      return;
    }

    const dispatchForm = event.target.closest("#manual-dispatch-form");
    if (dispatchForm && currentManual) {
      event.preventDefault();
      const btn = event.submitter;
      if (btn) btn.disabled = true;
      report("");
      try {
        const fd = new FormData(dispatchForm);
        const payload = Object.fromEntries(fd);
        payload.id = crypto.randomUUID();
        payload.revision = currentManual.job.revision;
        const updated = await api(`/api/jobs/${currentManual.job.id}/runs`, "POST", payload);
        renderManualJob(updated);
        report("Assignment queued.");
      } catch (err) {
        report(err.message, true);
      } finally {
        if (btn) btn.disabled = false;
      }
    }
  });

  return { loadQueue, loadManual };
}
