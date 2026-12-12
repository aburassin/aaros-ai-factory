/**
 * Shared Project Room — Simplified 4-Tab Executive Workspace
 * Cuts vertical scroll by ~70% using clean PDS v4 tabs:
 *  1) Overview & Proof (Scorecard, Visual Horizontal Journey Cards, Artifact/Workspace Banner, Screenshot Gallery)
 *  2) Business Case & BRD (Structured Business Case + BR-1..BR-n)
 *  3) Engineering & Code (File Explorer, Git Diff, Test Log, Codex Audit, Neon Blueprint, Team Handoffs, Revisions)
 *  4) Delivery & Evidence (Authorized Scope, Verification, Acceptance, Live Proof)
 */

import { ROLE_NAMES, esc, formatTime } from "./api.js";
import { STATION_NAMES, receiptOutput } from "./handoff-status.js";

function kvGrid(entries) {
  return (
    '<dl class="kv-grid">' +
    entries
      .map(
        ([label, value]) =>
          `<div class="kv-item"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`
      )
      .join("") +
    "</dl>"
  );
}

function formatDuration(ms) {
  if (ms === null || ms === undefined) return "In progress";
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}m ${String(sec).padStart(2, "0")}s`;
}

export function renderProjectRoom(job, activeTab = "overview") {
  const flow = job.workflow;
  const brief = flow?.analysis;
  const metrics = job.metrics;
  const ws = flow.workspace;
  const preview = job.workspacePreview || { running: false, url: null };
  const screenshots = flow.artifact?.screenshots || [];
  const revisions = job.revisions || [];

  const statuses = {
    queued: "Queued",
    running: "In progress",
    completed: "Returned",
    failed: "Needs attention",
    interrupted: "Interrupted",
    cancelled: "Cancelled"
  };

  const decisionCallout = {
    direction: ["Abdullah", brief?.decision || "Review the business case and choose direction"],
    plan: ["Accountable owner", "Approve the scope, expected result and delivery owner"],
    verified: ["Business owner", "Try the tested result and accept it or return it"],
    accepted: ["Release authority", "Decide whether this revision may be released"],
    authorized: ["Release executor", "Record the authorized deployment"],
    released: ["Verification owner", "Run the representative case in the live environment"],
    proved: ["Operational owner", "Take ownership of the result and follow-up"]
  }[flow.state];

  const scorecardHtml = metrics
    ? `<div class="scorecard-grid" aria-label="AAR OS v2 Executive Scorecard">
        <div class="score-tile">
          <span>Abdullah Decisions</span>
          <strong>${metrics.abdullahPrompts} / ${metrics.promptBudget}</strong>
          <small class="${metrics.abdullahPrompts <= metrics.promptBudget ? "ok" : "warn"}">
            ${metrics.abdullahPrompts <= metrics.promptBudget ? "Within AAR OS v2 budget" : "Extended iteration"}
          </small>
        </div>
        <div class="score-tile">
          <span>Verification Attempts</span>
          <strong>${metrics.verificationAttempts}</strong>
          <small>${metrics.checksPassed ? `${metrics.checksPassed} verified checks/files` : "Awaiting verification"}</small>
        </div>
        <div class="score-tile">
          <span>Queue-to-Verified</span>
          <strong>${esc(formatDuration(metrics.cycleTimeMs))}</strong>
          <small>${metrics.cycleTimeMs !== null ? "End-to-end cycle time" : "Live run active"}</small>
        </div>
        <div class="score-tile">
          <span>Proof Artifacts</span>
          <strong>${ws ? ws.files.length : metrics.screenshotsCount}</strong>
          <small>${ws ? `Git ${ws.commit.slice(0, 7)} · ${ws.testSummary}` : "Chromium sandbox captures"}</small>
        </div>
      </div>`
    : "";

  const visualJourneyHtml = brief?.journey?.length
    ? `<div class="room-block">
        <span class="eyebrow">VISUAL END-TO-END PROCESS JOURNEY</span>
        <div class="visual-journey-row light-surface">
          ${brief.journey
            .map(
              (step, idx) => `
              <div class="vj-step">
                <div class="vj-step-top">
                  <span class="vj-num">0${idx + 1}</span>
                  <span class="vj-owner">${esc(step.owner)}</span>
                </div>
                <strong>${esc(step.stage)}</strong>
                <p>${esc(step.handoff)}</p>
                <span class="vj-exc">Guard: ${esc(step.exception)}</span>
              </div>`
            )
            .join("")}
        </div>
      </div>`
    : "";

  const workspaceBanner =
    ws && job.current_revision === job.revision
      ? `<div class="artifact-banner">
          <div>
            <h3>${esc(ws.title)}</h3>
            <p>${esc(ws.summary)}</p>
            <p class="mono-meta mt-4">Git commit: ${esc(ws.commit.slice(0, 10))} · ${ws.files.length} files · Tests: ${esc(ws.testSummary)}</p>
          </div>
          <div class="header-tools">
            ${
              preview.running && preview.url
                ? `<a class="btn teal" href="${esc(preview.url)}" target="_blank" rel="noopener noreferrer">Open live full-stack app ↗</a>
                   <button type="button" class="btn subtle small" data-workspace-stop>Stop server</button>`
                : `<button type="button" class="btn teal" data-workspace-launch>Launch live full-stack app</button>`
            }
          </div>
        </div>`
      : "";

  const artifactBanner =
    flow.artifact && job.current_revision === job.revision
      ? `<div class="artifact-banner">
          <div>
            <h3>${esc(flow.artifact.title)}</h3>
            <p>${esc(flow.artifact.summary)} · <strong>${flow.artifact.checks.length} passing Chromium checks</strong></p>
          </div>
          <div class="header-tools">
            <a class="btn teal" href="/build-preview?job=${esc(job.job_id)}">Open working app</a>
            <a class="btn subtle small" href="/api/factory/${esc(job.job_id)}/artifact?build=${esc(flow.artifact.run)}&source=1">Download source</a>
          </div>
        </div>`
      : "";

  const galleryHtml =
    flow.artifact && screenshots.length && job.current_revision === job.revision
      ? `<div class="room-block">
          <span class="eyebrow">VISUAL VERIFICATION GALLERY (${screenshots.length} CHROMIUM CAPTURES)</span>
          <div class="proof-gallery">
            ${screenshots
              .map((shot) => {
                const src = `/api/factory/${encodeURIComponent(job.job_id)}/screenshot?build=${encodeURIComponent(
                  flow.artifact.run
                )}&index=${shot.index}`;
                return `
                <button type="button" class="proof-card" data-lightbox-src="${esc(src)}" data-lightbox-caption="${esc(shot.name)}">
                  <img src="${esc(src)}" alt="Verified screenshot: ${esc(shot.name)}" loading="lazy">
                  <span class="proof-card-meta">
                    <span class="proof-pass-badge">✓ PASS</span>
                    <strong>${esc(shot.name)}</strong>
                  </span>
                </button>`;
              })
              .join("")}
          </div>
        </div>`
      : "";

  // Tab 1: Overview & Proof
  const overviewTabHtml = `
    ${scorecardHtml}
    ${workspaceBanner}
    ${artifactBanner}
    ${visualJourneyHtml}
    ${galleryHtml}
    ${
      !workspaceBanner && !artifactBanner && !visualJourneyHtml
        ? `<p class="muted text-sm mt-8">Visual journey and verified artifacts will appear here as agents complete each stage.</p>`
        : ""
    }
  `;

  // Tab 2: Business Case & BRD
  const brdTabHtml = brief
    ? `
      <div class="room-block">
        <span class="eyebrow">EXECUTIVE BUSINESS CASE</span>
        ${kvGrid([
          ["Outcome", brief.outcome],
          ["Recommendation", brief.recommendation],
          ["Tradeoff & deciding evidence", brief.tradeoff],
          ["Evidence & assumptions", brief.evidence],
          ["Success measure", brief.success]
        ])}
      </div>
      <div class="room-block">
        <span class="eyebrow">BUSINESS REQUIREMENTS (${brief.requirements.length} RULES)</span>
        ${kvGrid([
          ["Proposed scope", brief.scope],
          ["Scope limits", brief.limits]
        ])}
        <ol class="room-list">
          ${brief.requirements
            .map(
              (req, idx) => `
              <li>
                <strong>BR-${idx + 1}</strong>
                <p class="my-4">${esc(req.rule)}</p>
                <p class="m-0 text-sm"><strong>Expected:</strong> ${esc(req.expected)}</p>
              </li>`
            )
            .join("")}
        </ol>
      </div>`
    : `<p class="muted text-sm mt-8">This job entered directly at Delivery with an agreed scope (no discovery BRD generated).</p>`;

  // Tab 3: Engineering & Code
  const workspaceEngHtml =
    ws && job.current_revision === job.revision
      ? `
        <details class="room-section" open>
          <summary>Isolated Git Workspace · File Explorer (${ws.files.length} files)</summary>
          <div class="workspace-files" role="group" aria-label="Workspace files">
            ${ws.files
              .map(
                (f) =>
                  `<button type="button" class="file-chip" data-workspace-file="${esc(f.path)}">${esc(f.path)} <small>${(
                    f.bytes / 1024
                  ).toFixed(1)} KB</small></button>`
              )
              .join("")}
          </div>
          <div id="workspace-file-viewer" class="code-viewer" hidden></div>
        </details>
        <details class="room-section">
          <summary>Git Diff &amp; Real Automated Test Log (${esc(ws.testSummary)})</summary>
          <div class="action-bar mb-8">
            <button type="button" class="btn subtle small" data-workspace-diff>Load full git diff &amp; test log</button>
          </div>
          ${ws.diffStat ? `<pre class="code-viewer">${esc(ws.diffStat)}</pre>` : ""}
          <div id="workspace-diff-viewer" hidden></div>
        </details>
        ${
          ws.codexAudit
            ? `<details class="room-section" open>
                <summary>Independent 2nd-Model Audit · Codex</summary>
                <div class="return-full">${esc(ws.codexAudit)}</div>
              </details>`
            : ""
        }
        ${
          ws.neonBlueprint
            ? `<details class="room-section">
                <summary>Engineering Blueprint · Neon</summary>
                <div class="return-full">${esc(ws.neonBlueprint)}</div>
              </details>`
            : ""
        }`
      : "";

  const handoffsHtml = job.work.length
    ? `<ol class="room-list">${job.work
        .map(
          (w) => `
          <li>
            <div class="row-between">
              <strong>${esc(STATION_NAMES[w.factory_station] ?? "Assignment")}</strong>
              <span class="pill ${w.status === "completed" ? "ready" : w.status === "failed" ? "error" : "pending"}">
                ${esc(ROLE_NAMES[w.role] ?? w.role)} · ${esc(statuses[w.status] ?? w.status)}
              </span>
            </div>
            ${
              w.result
                ? `<details class="mt-6"><summary>Open return</summary><div class="return-full">${esc(receiptOutput(w))}</div></details>`
                : ""
            }
          </li>`
        )
        .join("")}</ol>`
    : `<p class="muted text-sm">No agent assignment recorded yet.</p>`;

  const revisionsHtml =
    revisions.length > 0
      ? `<details class="room-section">
          <summary>Build Revision History (${revisions.length})</summary>
          <ol class="room-list">
            ${revisions
              .map(
                (rev, idx) => `
                <li>
                  <div class="row-between">
                    <strong>Build #${revisions.length - idx} · ${esc(rev.title || "Working artifact")}</strong>
                    <span class="pill ${flow.artifact?.run === rev.run ? "ready" : ""}">
                      ${flow.artifact?.run === rev.run ? "Active revision" : "Prior revision"} · ${rev.checks.length} checks
                    </span>
                  </div>
                  <p class="mono-meta my-4">SHA-256: ${esc(rev.sha256)} · ${esc(formatTime(rev.finished))}</p>
                  <div class="action-bar mt-6">
                    <a class="btn subtle small" href="/api/factory/${esc(job.job_id)}/artifact?build=${esc(rev.run)}&source=1">Download source</a>
                  </div>
                </li>`
              )
              .join("")}
          </ol>
        </details>`
      : "";

  const engineeringTabHtml = `
    ${workspaceEngHtml}
    <details class="room-section" open>
      <summary>Team handoffs (${job.work.length})</summary>
      ${handoffsHtml}
    </details>
    ${revisionsHtml}
  `;

  // Tab 4: Delivery & Evidence
  const deliveryTabHtml = flow.plan
    ? `<div class="room-block">
        <span class="eyebrow">AUTHORIZED DELIVERY &amp; PROOF</span>
        ${kvGrid([
          ["Delivery lead", flow.plan.owner],
          ["Environment", flow.plan.target],
          ["Agreed scope", flow.plan.scope],
          ["Acceptance example", flow.plan.acceptance],
          ...(flow.check ? [["Tested revision", flow.check.revision], ["Observed result", flow.check.observed]] : []),
          ...(flow.business ? [["Business acceptance", `${flow.business.actor} · ${flow.business.note}`]] : []),
          ...(flow.authority ? [["Release authorization", `${flow.authority.actor} → ${flow.authority.target}`]] : []),
          ...(flow.live ? [["Live evidence", flow.live.observed]] : [])
        ])}
      </div>`
    : `<p class="muted text-sm mt-8">Delivery plan and acceptance evidence will appear once scope is authorized.</p>`;

  const tabs = [
    { id: "overview", label: "Overview & Proof" },
    { id: "brd", label: "Business Case & BRD" },
    { id: "engineering", label: `Engineering & Code (${ws ? ws.files.length : job.work.length})` },
    { id: "delivery", label: "Delivery & Evidence" }
  ];

  const tabBody =
    activeTab === "brd"
      ? brdTabHtml
      : activeTab === "engineering"
        ? engineeringTabHtml
        : activeTab === "delivery"
          ? deliveryTabHtml
          : overviewTabHtml;

  return `
    <div class="room-header">
      <div>
        <span class="eyebrow">SHARED PROJECT ROOM</span>
        <h2>${esc(job.title)}</h2>
        ${
          decisionCallout
            ? `<div class="room-decision-callout"><strong>${esc(decisionCallout[0])}:</strong> ${esc(decisionCallout[1])}</div>`
            : ""
        }
      </div>
      <div class="header-tools">
        <button type="button" class="btn subtle small" data-open-stage>Podcast Stage</button>
        ${brief ? `<a class="btn subtle small" href="/api/factory/${esc(job.job_id)}/brief">Download BRD</a>` : ""}
        <a class="btn subtle small" href="/api/factory/${esc(job.job_id)}/export">Export record</a>
        ${decisionCallout ? `<button type="button" class="btn primary small" data-job-jump>Open decision</button>` : ""}
      </div>
    </div>

    <div class="room-tabs" role="tablist" aria-label="Project room sections">
      ${tabs
        .map(
          (t) =>
            `<button type="button" class="room-tab" role="tab" data-room-tab="${t.id}" aria-selected="${activeTab === t.id}">${esc(
              t.label
            )}</button>`
        )
        .join("")}
    </div>

    <div class="room-tab-body">${tabBody}</div>
  `;
}
