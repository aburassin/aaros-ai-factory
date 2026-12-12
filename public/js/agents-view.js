/**
 * 3-Agent Orchestrator Control Room View (#agents)
 * Live status for Codex, Claude (+ Chromium sandbox), and Neon (agy),
 * with one-click live CLI probe, health refresh, dispatch toggle, and recent queue history.
 */

import { ROLE_NAMES, api, esc, formatTime } from "./api.js";
import { STATION_NAMES } from "./handoff-status.js";

export function createAgentsView({ view, report, onStatusUpdate }) {
  let latest = null;
  const probeResults = {};

  function render() {
    if (!latest) return;
    const cards = ["chatgpt", "claude", "neon"].map((role) => {
      const a = latest.agents[role];
      const probe = probeResults[role];
      const badgeClass = a.busy ? "pending" : a.online ? "ready" : "error";
      const badgeText = a.busy ? "Running assignment" : a.online ? "Online" : "Offline";
      return `
        <article class="panel agent-card">
          <div class="agent-card-head">
            <div>
              <span class="eyebrow">${esc(a.cli.toUpperCase())} CLI</span>
              <h3>${esc(a.label)}</h3>
            </div>
            <span class="pill ${badgeClass}">${badgeText}</span>
          </div>
          <p class="text-sm m-0">${esc(a.reason)}</p>
          <div class="agent-meta">${esc(a.path || `${a.cli} not found on PATH`)}</div>
          ${
            role === "claude"
              ? `<div><span class="pill ${a.browserBuild ? "ready" : "pending"}">${
                  a.browserBuild ? "Isolated Chromium sandbox ready" : "Chromium sandbox unavailable"
                }</span></div>`
              : ""
          }
          ${
            a.activeRun
              ? `<div class="gate-note m-0">Active: <strong>${esc(
                  STATION_NAMES[a.activeRun.station] ?? a.activeRun.station
                )}</strong> on <a href="#factory-run/${esc(a.activeRun.jobId)}">job ${esc(a.activeRun.jobId.slice(0, 8))}</a></div>`
              : ""
          }
          ${
            probe
              ? `<div class="probe-output ${probe.verified ? "" : "error"}">${
                  probe.verified
                    ? `✓ Live probe verified in ${(probe.durationMs / 1000).toFixed(1)}s`
                    : `✕ Probe failed: ${esc(probe.error || probe.replyPreview || "No match")}`
                }</div>`
              : ""
          }
          <div class="card-footer">
            <button type="button" class="btn small" data-probe-role="${role}" ${!a.online ? "disabled" : ""}>
              Test live connection
            </button>
          </div>
        </article>
      `;
    });

    const runs = latest.recentRuns || [];
    view.innerHTML = `
      <header class="page-header">
        <div>
          <span class="eyebrow">DIRECT ORCHESTRATOR</span>
          <h1>3-Agent Control Room</h1>
          <p>Runs Codex, Claude (+ isolated Chromium sandbox) and Neon directly from this server with parallel per-role dispatch.</p>
        </div>
        <div class="header-tools">
          <button type="button" class="btn subtle small" data-refresh-agents>Refresh CLI status</button>
          <button type="button" class="btn ${latest.enabled ? "secondary" : "teal"} small" data-toggle-dispatch>
            ${latest.enabled ? "Pause dispatch" : "Resume dispatch"}
          </button>
        </div>
      </header>

      <div class="agents-grid">${cards.join("")}</div>

      <section class="panel">
        <span class="eyebrow">RECENT ACTIVITY</span>
        <h2>Orchestrator runs</h2>
        ${
          runs.length
            ? `<div class="table-scroll"><table class="runs-table">
                <thead><tr><th>Job</th><th>Agent</th><th>Station</th><th>Status</th><th>Created</th></tr></thead>
                <tbody>
                  ${runs
                    .map(
                      (r) => `
                    <tr>
                      <td><a href="#${r.factory_station ? "factory-run" : "job"}/${esc(r.job_id)}">${esc(r.title)}</a></td>
                      <td>${esc(ROLE_NAMES[r.role] ?? r.role)}</td>
                      <td>${esc(STATION_NAMES[r.factory_station] ?? "Manual assignment")}</td>
                      <td><span class="pill ${
                        r.status === "completed" ? "ready" : r.status === "failed" ? "error" : "pending"
                      }">${esc(r.status)}</span></td>
                      <td>${esc(formatTime(r.created))}</td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table></div>`
            : `<p class="muted">No agent runs recorded yet.</p>`
        }
      </section>
    `;
  }

  async function load() {
    latest = await api("/api/agents");
    onStatusUpdate?.(latest);
    render();
  }

  view.addEventListener("click", async (event) => {
    const refreshBtn = event.target.closest("[data-refresh-agents]");
    if (refreshBtn) {
      refreshBtn.disabled = true;
      report("");
      try {
        await api("/api/agents/refresh", "POST", {});
        await load();
        report("Agent status refreshed.");
      } catch (err) {
        report(err.message, true);
      } finally {
        refreshBtn.disabled = false;
      }
      return;
    }

    const toggleBtn = event.target.closest("[data-toggle-dispatch]");
    if (toggleBtn && latest) {
      toggleBtn.disabled = true;
      try {
        await api("/api/agents/toggle", "POST", { enabled: !latest.enabled });
        await load();
        report(latest.enabled ? "Agent dispatch resumed." : "Agent dispatch paused.");
      } catch (err) {
        report(err.message, true);
      } finally {
        toggleBtn.disabled = false;
      }
      return;
    }

    const probeBtn = event.target.closest("[data-probe-role]");
    if (probeBtn) {
      const role = probeBtn.dataset.probeRole;
      probeBtn.disabled = true;
      probeBtn.textContent = "Probing…";
      report("");
      try {
        probeResults[role] = await api("/api/agents/probe", "POST", { role });
        await load();
      } catch (err) {
        probeResults[role] = { verified: false, error: err.message };
        render();
      }
    }
  });

  return { load };
}
