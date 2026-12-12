/**
 * AAROS Factory Floor View — PDS v4 Executive Command Cockpit
 * Integrates:
 *  - Full-width Live Factory Command Stage (3-agent heartbeat & showcase canvas)
 *  - Connected 6-Station Assembly Line with illuminated progress track & role chips
 *  - Live Telemetry & Real-Time SSE Pulse Panel (with Station Inspector toggle)
 *  - Intake Desk, Shared Project Room, AAR OS v2 Stage Gates, and Audit Trail
 */

import { aarLabels, aarPositions, aarStageStatus, aarStages } from "/shared/workflow.js";
import { MODE_LABELS, ROLE_NAMES, api, esc, formatShortTime } from "./api.js";
import { commandStageMarkup, mountCommandStage } from "./command-stage.js";
import { animateHandoffs, jobHandoffMarkup } from "./handoffs.js";
import { jobHandoffState, receiptOutput, receiptRoute, receiptTitle } from "./handoff-status.js";
import { renderProjectRoom } from "./project-room.js";

const STATION_OWNERS = [
  "Codex",
  "Abdullah",
  "Codex",
  "Abdullah · Claude",
  "Claude · Neon",
  "Release · Ops"
];

function inputField(name, label, value = "", rows = 0, required = true) {
  return `<label>${esc(label)}${
    rows
      ? `<textarea name="${name}" rows="${rows}" maxlength="1300"${required ? " required" : ""}>${esc(value)}</textarea>`
      : `<input name="${name}" value="${esc(value)}" maxlength="130"${required ? " required" : ""}>`
  }</label>`;
}

function planFields(plan = {}, defaultOwner = "") {
  return (
    inputField("scope", "Agreed delivery scope", plan.scope || "", 2) +
    inputField("acceptance", "Acceptance example and expected result", plan.acceptance || "", 2) +
    `<div class="field-row">${inputField("owner", "Delivery owner", plan.owner ?? defaultOwner)}${inputField(
      "target",
      "Authorized environment",
      plan.target || ""
    )}</div>`
  );
}

function taskForm(action, heading, fieldsHtml, cta, note = "") {
  return `<form class="aar-task" data-aar-action="${action}">
    <h3>${esc(heading)}</h3>
    ${note ? `<p class="gate-note">${esc(note)}</p>` : ""}
    ${fieldsHtml}
    <button class="btn primary" type="submit">${esc(cta)}</button>
  </form>`;
}

function editSpecControls(spec) {
  if (!spec) return "";
  return `
    <div class="evidence-box">
      <small>PROTOTYPE SPECIFICATION</small>
      <p><strong>${esc(spec.name)}</strong><br>${esc(spec.fields.map((f) => f.label).join(" · "))}<br>${esc(spec.statuses.join(" → "))}</p>
    </div>
    <details class="gate-details mb-12">
      <summary>Edit prototype fields and statuses before building</summary>
      <div class="mt-10">
        <label>Name<input name="name" maxlength="90" required value="${esc(spec.name)}"></label>
        <label>Purpose<textarea name="purpose" rows="2" maxlength="400" required>${esc(spec.purpose)}</textarea></label>
        <label>Item label<input name="record" maxlength="40" required value="${esc(spec.record)}"></label>
        <fieldset><legend>Fields</legend>
          ${spec.fields
            .map(
              (f, i) => `
              <div class="spec-field-row">
                <input name="label-${i}" aria-label="Field ${i + 1} label" required maxlength="50" value="${esc(f.label)}">
                <select name="type-${i}" aria-label="Field ${i + 1} type">
                  ${["text", "number", "date"].map((t) => `<option${t === f.type ? " selected" : ""}>${t}</option>`).join("")}
                </select>
                <label class="check-row m-0"><input type="checkbox" name="required-${i}"${f.required ? " checked" : ""}> Req</label>
              </div>`
            )
            .join("")}
        </fieldset>
        <label>Statuses (one per line)<textarea name="statuses" rows="3" required>${esc(spec.statuses.join("\n"))}</textarea></label>
      </div>
    </details>`;
}

function gateFormHtml(job, onlineRoles, chosenEvidenceRef) {
  const flow = job.workflow;
  const state = flow.state;
  const isProto = flow.mode === "prototype";
  const isWeb = flow.mode === "webapp";
  const isWorkspace = flow.mode === "workspace";
  const isOnline = (role) => onlineRoles.includes(role);
  const protoLink = (label) => `<a class="btn" href="#prototype/${esc(job.job_id)}">${esc(label)}</a>`;

  const optionalReopen = ["verified", "accepted", "authorized", "released", "proved", "closed", "build_done"].includes(state)
    ? `<details class="gate-details"><summary>Return to Build &amp; verify</summary>${taskForm(
        "reopen",
        "Reopen failed or changed case",
        inputField("actor", "Accountable owner", "Abdullah") + inputField("note", "Failed example or change needed", "", 2),
        "Return to Build & verify"
      )}</details>`
    : "";

  if (["analyse", "architect", "review"].includes(state)) {
    const role = { analyse: "chatgpt", architect: "chatgpt", review: "claude" }[state];
    const work = job.work.findLast((w) => w.factory_station === state);
    const failed = ["failed", "interrupted"].includes(work?.status);
    return (
      `<p class="gate-note">${esc(
        failed
          ? work.result || "The assignment was interrupted."
          : !isOnline(role)
            ? `Waiting for ${ROLE_NAMES[role]} to connect. Your brief is saved.`
            : work?.status === "running"
              ? `${ROLE_NAMES[role]} is actively working on this station…`
              : `Queued for ${ROLE_NAMES[role]}.`
      )}</p>` +
      (failed ? `<button type="button" class="btn" data-factory-action="retry">Retry ${esc(ROLE_NAMES[role])}</button>` : "") +
      (state === "review"
        ? `<details class="gate-details"><summary>Continue without Claude review</summary>${taskForm(
            "skipReview",
            "Skip optional specialist review",
            inputField("actor", "Decision owner", "Abdullah") + inputField("note", "Reason to continue", "", 2),
            "Return to delivery plan"
          )}</details>`
        : "")
    );
  }

  if (state === "direction") {
    const choices = ["", ...(flow.mode === "advice" ? [] : ["proceed"]), "conclude", "delay", "backlog", "redirect"];
    const labels = {
      "": "Choose a decision",
      proceed: "Proceed to Operating design",
      conclude: "Record the decision and close",
      delay: "Delay for a dependency",
      backlog: "Move to backlog",
      redirect: "Redirect to another owner"
    };
    const select = `<label>Decision<select name="choice" required>${choices
      .map((c) => `<option value="${c}">${esc(labels[c])}</option>`)
      .join("")}</select></label>`;
    return taskForm(
      "direction",
      "Make the executive call",
      select + inputField("actor", "Decision owner", "Abdullah") + inputField("note", "Decision, reason or dependency", "", 2),
      "Record decision",
      "Review the business case in the Project Room above before moving forward."
    );
  }

  if (state === "parked") {
    return taskForm(
      "resume",
      "Ready to reconsider?",
      inputField("actor", "Decision owner", "Abdullah") + inputField("note", "What changed", "", 2),
      "Reopen decision"
    );
  }

  if (state === "plan") {
    const draft = flow.analysis
      ? {
          scope: flow.analysis.scope,
          acceptance: flow.analysis.requirements.map((r) => r.expected).join("\n").slice(0, 1000)
        }
      : {};
    const base = flow.plan ?? draft;
    const inputs =
      isWeb || isWorkspace
        ? inputField("scope", "Agreed delivery scope", base.scope || "", 2) +
          inputField("acceptance", "Acceptance example and expected result", base.acceptance || "", 2)
        : planFields(base, isProto ? "AAROS prototype builder" : "Neon");

    const reviewBlock = isOnline("claude")
      ? `<details class="gate-details"><summary>Optional: Ask Claude for a targeted review</summary>${taskForm(
          "requestReview",
          "Specialist assignment",
          inputField("actor", "Request owner", "Abdullah") + inputField("note", "Specific question for Claude", "", 2),
          "Request Claude review"
        )}</details>`
      : `<p class="gate-note mt-12">Claude is currently offline. Specialist review is optional.</p>`;

    return (
      taskForm(
        "plan",
        isWorkspace
          ? "Authorize 3-Agent Code Factory build"
          : isWeb
            ? "Authorize Claude to build & test"
            : isProto
              ? "Authorize the prototype build"
              : "Agree the delivery plan",
        inputs + inputField("actor", "Plan owner", "Abdullah") + (isProto ? editSpecControls(job.spec) : ""),
        isWorkspace
          ? "Approve scope & start 3-Agent build"
          : isWeb
            ? "Approve scope & start Claude build"
            : isProto
              ? "Authorize & build prototype"
              : "Authorize delivery",
        isWorkspace
          ? "Neon drafts the SQLite/API blueprint, Claude builds the multi-file Node 24 repo & runs real node --test checks, and Codex audits the git diff."
          : isWeb
            ? "Claude will build a self-contained single-page app and verify it inside isolated Chromium."
            : "Record the approved scope and concrete acceptance example before execution begins."
      ) + reviewBlock
    );
  }

  if (state === "build") {
    if (isWorkspace) {
      const wsRun = job.work.findLast((w) => w.factory_station === "workspace");
      const failed = ["failed", "interrupted"].includes(wsRun?.status);
      return (
        `<p class="gate-note">${esc(
          failed
            ? wsRun.result || "The 3-Agent workspace build was interrupted."
            : wsRun?.status === "running"
              ? "3-Agent Code Factory running: Neon blueprint → Claude multi-file Node 24 + SQLite build & node --test → Codex diff audit…"
              : "Workspace build is queued and will start immediately."
        )}</p>` +
        (failed ? `<button type="button" class="btn" data-factory-action="retry">Retry 3-Agent build</button>` : "")
      );
    }
    if (isWeb) {
      const build = job.work.findLast((w) => w.factory_station === "browser");
      const failed = ["failed", "interrupted"].includes(build?.status);
      return (
        `<p class="gate-note">${esc(
          failed
            ? build.result || "Claude's browser build was interrupted."
            : build?.status === "running"
              ? "Claude is generating the app and running isolated Chromium verification checks…"
              : "Claude's build is queued and will start immediately."
        )}</p>` +
        (failed ? `<button type="button" class="btn" data-factory-action="retry">Retry Claude build</button>` : "")
      );
    }

    const scope = flow.plan;
    const handoffWork = job.work.findLast((w) => w.factory_station === "handoff");
    const assigned = handoffWork && ["queued", "running", "completed"].includes(handoffWork.status);
    const neonBox = !isProto
      ? `<div class="evidence-box">
          <small>ENGINEERING LEAD · ${esc(scope.owner)}</small>
          <p>${esc(
            assigned
              ? `Neon handoff is ${handoffWork.status}.`
              : isOnline("neon")
                ? "Neon is online and ready for a scoped delivery handoff."
                : "Neon is offline. Run agy in WSL to sign in, or share the authorized scope directly."
          )}</p>
          ${
            isOnline("neon") && !assigned
              ? `<details class="mt-8"><summary>Send scoped handoff to Neon</summary>${taskForm(
                  "handoff",
                  "Dispatch to Neon",
                  inputField("actor", "Request owner", "Abdullah"),
                  "Ask Neon"
                )}</details>`
              : ""
          }
        </div>`
      : `<div class="action-bar mb-10">${protoLink("Open prototype & select test record")}</div>`;

    const envInputs = isProto
      ? ""
      : `<div class="field-row">${inputField("revision", "Tested revision", "")}${inputField(
          "environment",
          "Test environment",
          scope.target
        )}</div>`;

    return (
      neonBox +
      taskForm(
        "verify",
        "Record verification evidence",
        inputField("actor", "Who ran the check", "") +
          envInputs +
          inputField("ref", isProto ? "Selected record reference" : "Artifact or evidence reference", chosenEvidenceRef || "") +
          inputField("observed", "Observed result", "", 2),
        "Record passing check",
        `Expected result · ${scope.acceptance}`
      )
    );
  }

  if (state === "verified") {
    return (
      taskForm(
        "accept",
        "Record business acceptance",
        inputField("actor", "Business acceptance owner", "Abdullah") +
          inputField("note", "Acceptance decision", "", 2) +
          (isWeb
            ? ""
            : `<label class="check-row"><input name="testOnly" type="checkbox"> This assignment ends at test-scope acceptance</label>`),
        isWeb ? "Accept private delivery" : "Accept tested revision",
        `Tested revision · ${flow.check.revision}`
      ) + optionalReopen
    );
  }

  if (state === "accepted") {
    return (
      taskForm(
        "authorize",
        "Authorize release",
        inputField("actor", "Release authority", "Abdullah") +
          (isProto ? "" : inputField("target", "Release target", "")) +
          inputField("note", "Authorization and scope", "", 2),
        "Authorize release",
        `Accepted revision · ${flow.check.revision}`
      ) + optionalReopen
    );
  }

  if (state === "authorized") {
    return (
      taskForm(
        "release",
        isProto ? "Release the private prototype" : "Record actual deployment",
        inputField("actor", "Release executor", "") +
          (isProto ? "" : inputField("ref", "Deployment or release reference", "")),
        isProto ? "Release privately" : "Record deployment",
        `${flow.authority.revision} · ${flow.authority.target}`
      ) + optionalReopen
    );
  }

  if (state === "released") {
    return (
      (isProto ? `<div class="action-bar mb-10">${protoLink("Open release & select live record")}</div>` : "") +
      taskForm(
        "prove",
        "Record representative live result",
        inputField("actor", "Who ran the live check", "") +
          inputField("ref", isProto ? "Selected live record reference" : "Live evidence reference", chosenEvidenceRef || "") +
          inputField("observed", "Observed live result", "", 2),
        "Record live evidence",
        `Expected result · ${flow.plan.acceptance}`
      ) +
      optionalReopen
    );
  }

  if (state === "proved") {
    return (
      taskForm(
        "close",
        "Transfer operational ownership",
        inputField("actor", "Handover owner", "Abdullah") +
          inputField("owner", "Operational owner", "") +
          inputField("measure", "Success measure and follow-up date", "", 2) +
          inputField("recovery", "Recovery or escalation path", "", 2),
        "Close with operational handover"
      ) + optionalReopen
    );
  }

  return (isProto && job.proof ? `<div class="action-bar">${protoLink("Open prototype")}</div>` : "") + optionalReopen;
}

export function createFactoryView({
  view,
  report,
  getAgentStatus,
  getLiveFeed,
  pushFeed,
  getSelectedEvidence,
  clearSelectedEvidence
}) {
  let current = null;
  let recent = [];
  let allJobs = [];
  let selectedStation = -1;
  let rightTab = "telemetry"; // "telemetry" | "inspector"
  let roomTab = "overview"; // "overview" | "brd" | "engineering" | "delivery"
  let showcaseStep = null;
  let stageController = null;
  let stopHandoff = null;
  let activeReceiptId = null;
  let receiptKey = "";
  let replayUntil = 0;
  let paused = false;
  let lastActionSig = "";
  let activeJobId = null;

  function progressFor() {
    if (showcaseStep) return showcaseStep.station;
    return current?.workflow ? aarPositions[current.workflow.state] ?? 0 : -1;
  }

  function stateLabel(state) {
    return aarLabels[state] ?? "Ready";
  }

  function intakeHtml() {
    return `
      <section class="panel">
        <span class="eyebrow">START HERE</span>
        <h2>Launch an AAROS job</h2>
        <form id="factory-intake-form">
          <fieldset class="entry-options">
            <legend>Choose entry point</legend>
            <label class="entry-option">
              <input type="radio" name="entry" value="decide" checked>
              <span><strong>Think it through</strong>
              <small>Codex frames the business case, journey &amp; BRD. You decide what moves forward.</small></span>
            </label>
            <label class="entry-option">
              <input type="radio" name="entry" value="deliver">
              <span><strong>Deliver an agreed change</strong>
              <small>Skip discovery and send the agreed scope &amp; acceptance case straight to delivery.</small></span>
            </label>
          </fieldset>

          <label for="intake-brief">Describe the outcome or decision in your words
            <textarea id="intake-brief" name="brief" dir="auto" rows="4" maxlength="8000" required
              placeholder="Example: Build a compact internal desk where staff request employment verification letters, HR tracks pending requests, asks for clarification if needed, and closes with a visible response."></textarea>
          </label>

          <div class="field-row">
            <label>Deliverable mode
              <select name="mode">
                <option value="workspace">Full-stack code project · Neon + Claude + Codex Git workspace</option>
                <option value="webapp">Working browser app · Claude builds &amp; Chromium tests</option>
                <option value="project">Software delivery record · Neon engineering handoff</option>
                <option value="advice">Decision or advice · Codex executive framing</option>
                <option value="prototype">Working workflow prototype · Built-in records tool</option>
              </select>
            </label>
            <label>Priority
              <select name="priority">
                <option>Normal</option>
                <option>High</option>
                <option>Low</option>
              </select>
            </label>
          </div>

          <fieldset id="known-scope-fields" hidden disabled>
            <legend>Agreed scope &amp; acceptance case</legend>
            ${planFields({}, "Neon")}
          </fieldset>

          <div class="intake-foot">
            <button class="btn primary" type="submit">Start AAROS job</button>
          </div>
        </form>
      </section>
    `;
  }

  function telemetryPanelHtml() {
    const status = getAgentStatus();
    const onlineCount = status.roles?.length ?? 0;
    const delivered = allJobs.filter((j) =>
      Boolean(j.live_proof || ["proved", "closed", "build_done", "advice_closed"].includes(j.factory_state))
    ).length;
    const gates = allJobs.filter((j) => ["direction", "plan", "verified", "accepted"].includes(j.factory_state)).length;
    const activeCount = Math.max(0, allJobs.length - delivered);

    const agentRows = [
      ["chatgpt", "Codex · ChatGPT", "Analyse & Operating Design"],
      ["claude", "Claude", status.browserBuild ? "Review & Chromium Sandbox" : "Specialist Review"],
      ["neon", "Neon · Antigravity", "Engineering Delivery"]
    ]
      .map(([role, label, duty]) => {
        const a = status.agents?.[role];
        const cls = a?.busy ? "busy" : a?.online ? "online" : "offline";
        const stateText = a?.busy ? `Running · ${a.activeRun?.station || "work"}` : a?.online ? "Standby · Ready" : "Offline";
        return `
          <a class="telemetry-agent-row" href="#agents">
            <span class="t-dot ${cls}" aria-hidden="true"></span>
            <span class="t-agent-main">
              <strong>${esc(label)}</strong>
              <small>${esc(duty)}</small>
            </span>
            <span class="pill ${a?.busy ? "pending" : a?.online ? "ready" : "error"}">${esc(stateText)}</span>
          </a>`;
      })
      .join("");

    const feed = (getLiveFeed?.() || []).slice(0, 5);
    const feedHtml = feed.length
      ? `<ul class="sse-feed-list">${feed
          .map(
            (ev) => `
            <li>
              <span class="t-dot ${ev.kind === "error" ? "offline" : ev.kind === "active" ? "busy" : "online"}" aria-hidden="true"></span>
              <span class="sse-feed-body">
                <strong>${esc(ev.title)}</strong>
                ${ev.detail ? `<small>${esc(ev.detail)}</small>` : ""}
              </span>
              <time>${esc(formatShortTime(ev.at))}</time>
            </li>`
          )
          .join("")}</ul>`
      : `<p class="muted text-sm">Listening for live SSE factory telemetry…</p>`;

    return `
      <div class="cockpit-kpi-grid">
        <div class="cockpit-kpi"><span>Agents Online</span><strong>${onlineCount}/3</strong></div>
        <div class="cockpit-kpi"><span>Active</span><strong>${activeCount}</strong></div>
        <div class="cockpit-kpi"><span>Owner Gates</span><strong>${gates}</strong></div>
        <div class="cockpit-kpi"><span>Delivered</span><strong>${delivered}</strong></div>
      </div>

      <div class="telemetry-block">
        <div class="row-between mb-8">
          <span class="eyebrow mb-0">AGENT READINESS MATRIX</span>
          <a href="#agents" class="text-xs">Control room →</a>
        </div>
        <div class="telemetry-agents">${agentRows}</div>
      </div>

      <div class="telemetry-block">
        <span class="eyebrow">LIVE SSE FACTORY STREAM</span>
        ${feedHtml}
      </div>
    `;
  }

  function stationInspectorContentHtml() {
    const idx = selectedStation < 0 ? Math.max(progressFor(), 0) : selectedStation;
    const stage = aarStages[idx];
    let evidence = "";

    const stationMap = ["analyse", "analyse", "architect", "review"];
    const stationKey = stationMap[idx];
    if (current && stationKey) {
      const done = current.work.findLast((w) => w.factory_station === stationKey && w.status === "completed");
      if (done) {
        let out = done.result;
        if (stationKey === "architect") {
          try {
            out = JSON.parse(out.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, "")).design || out;
          } catch {
            /* keep raw */
          }
        }
        evidence += `<div class="evidence-box"><small>${esc(ROLE_NAMES[done.role] ?? done.role)}${
          done.finished ? " · " + esc(formatShortTime(done.finished)) : ""
        }</small><p>${esc(out)}</p></div>`;
      }
    }

    if (current?.workflow && idx === 3) {
      const design = current.work.findLast((w) => w.factory_station === "architect" && w.status === "completed");
      if (design) {
        try {
          const delivery = JSON.parse(design.result.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, "")).delivery;
          if (delivery) {
            evidence = `<div class="evidence-box"><small>DRAFT DELIVERY PLAN</small><p>${esc(delivery)}</p></div>` + evidence;
          }
        } catch {
          /* ignore */
        }
      }
    }

    if (current?.workflow?.check && idx === 4) {
      evidence += `<div class="evidence-box"><small>ACCEPTANCE CHECK · ${esc(current.workflow.check.revision)}</small><p><strong>Expected:</strong> ${esc(
        current.workflow.check.expected
      )}\n\n<strong>Observed:</strong> ${esc(current.workflow.check.observed)}</p></div>`;
    }

    if (current?.proof && idx >= 4) {
      evidence += `<ul class="receipt-list">${current.proof
        .map((p) => `<li><div><strong>${esc(p.check)}</strong><div>${esc(p.observed)}</div></div></li>`)
        .join("")}</ul>`;
    }

    if (current?.workflow && idx === 5) {
      const flow = current.workflow;
      if (flow.release) {
        evidence += `<p class="gate-note">Release recorded · ${esc(flow.release.revision)} → ${esc(flow.release.target)}</p>`;
      }
      if (flow.live) {
        evidence += `<div class="evidence-box"><small>LIVE OBSERVATION</small><p>${esc(flow.live.observed)}</p></div>`;
      }
    }

    if (showcaseStep && showcaseStep.station === idx) {
      evidence += `<div class="evidence-box"><small>LIVE FLOW PREVIEW</small><p>${esc(showcaseStep.detail)}</p></div>`;
    }

    return `
      <span class="eyebrow">STATION 0${idx + 1} · ${esc(stage.phase.toUpperCase())}</span>
      <h2>${esc(stage.name)}</h2>
      <p>${esc(stage.description)}</p>
      <div class="mt-8"><span class="pill navy">Owner · ${esc(STATION_OWNERS[idx])}</span></div>
      ${evidence}
    `;
  }

  function rightCockpitHtml() {
    if (current) {
      return `<section class="panel" id="station-inspector">${stationInspectorContentHtml()}</section>`;
    }
    return `
      <section class="panel" id="cockpit-right">
        <div class="cockpit-tab-bar" role="tablist" aria-label="Factory readout mode">
          <button type="button" class="cockpit-tab" role="tab" data-right-tab="telemetry" aria-selected="${rightTab === "telemetry"}">Live telemetry</button>
          <button type="button" class="cockpit-tab" role="tab" data-right-tab="inspector" aria-selected="${rightTab === "inspector"}">Station inspector</button>
        </div>
        <div id="cockpit-right-body">
          ${rightTab === "telemetry" ? telemetryPanelHtml() : stationInspectorContentHtml()}
        </div>
      </section>
    `;
  }

  function assemblyLineHtml() {
    return `
      <section class="stepper-frame" aria-label="Connected 6-station AAR OS v2 assembly line">
        <div class="assembly-header">
          <div class="phase-banner" aria-hidden="true">
            <span class="phase-chip p0">ANALYSE · 01–02</span>
            <span class="phase-chip p1">ARCHITECT · 03–04</span>
            <span class="phase-chip p2">REALISE · 05–06</span>
          </div>
        </div>
        <div class="assembly-track" data-assembly-track data-progress="0">
          <div class="assembly-rail-bg" aria-hidden="true"></div>
          <div class="assembly-rail-fill" aria-hidden="true"></div>
          <div class="station-rail" role="group" aria-label="AAR OS v2 stations">
            ${aarStages
              .map(
                (s) => `
                <button type="button" class="station-btn phase-${Math.floor(s.index / 2)}" data-station="${s.index}">
                  <div class="station-top-row">
                    <span class="station-num">0${s.index + 1}</span>
                    <span class="station-indicator" data-station-indicator aria-hidden="true"></span>
                  </div>
                  <strong>${esc(s.name)}</strong>
                  <span class="station-owner-chip">${esc(STATION_OWNERS[s.index])}</span>
                  <small data-station-state>Ready</small>
                </button>`
              )
              .join("")}
          </div>
        </div>
      </section>
    `;
  }

  function timelineHtml() {
    if (!current?.workflow) return "";
    return `
      <section class="panel mb-18">
        <span class="eyebrow">AUDIT TRAIL</span>
        <h2>Run history</h2>
        <ol class="timeline">
          ${current.workflow.events
            .map(
              (ev) => `
              <li>
                <div>
                  <strong>${esc(ev.summary)}</strong>
                  ${
                    ev.detail
                      ? `<details class="mt-3"><summary class="summary-subtle">Details</summary><p class="text-xs mt-4">${esc(
                          Object.values(ev.detail).join(" · ")
                        )}</p></details>`
                      : ""
                  }
                </div>
                <span class="tl-actor">${esc(ev.actor)}</span>
                <time>${esc(formatShortTime(ev.at))}</time>
              </li>`
            )
            .join("")}
        </ol>
      </section>
    `;
  }

  function recentJobsHtml() {
    return `
      <section class="panel">
        <div class="handoff-head mb-6">
          <div>
            <span class="eyebrow">QUEUE</span>
            <h2>Recent factory jobs</h2>
          </div>
          <a class="btn subtle small" href="#jobs">All job records →</a>
        </div>
        ${
          recent.length
            ? `<div class="recent-list">${recent
                .slice(0, 6)
                .map(
                  (j) => `
                  <a class="recent-item" href="#factory-run/${esc(j.job_id)}">
                    <span>
                      <strong>${esc(j.title)}</strong>
                      <span class="pill ml-8">${esc(MODE_LABELS[j.mode] ?? "Factory")}</span>
                    </span>
                    <small>${esc(stateLabel(j.state))}</small>
                  </a>`
                )
                .join("")}</div>`
            : `<p class="muted">Submitted jobs will appear here.</p>`
        }
      </section>
    `;
  }

  function updateHandoffBoard(replay = false) {
    if (!stopHandoff || !current) return;
    const panel = view.querySelector(".job-handoffs");
    if (!panel) return;
    const status = getAgentStatus();
    const state = jobHandoffState(current, status.roles, status.browserBuild);

    panel.querySelector("[data-job-holder]").textContent = `${state.status} · ${state.name}`;
    panel.querySelector("[data-job-stop]").textContent = state.detail;
    panel.querySelector("[data-job-jump]").textContent = ["direction", "plan"].includes(state.stage)
      ? "Open decision"
      : "Open current step";

    const artLink = panel.querySelector("[data-job-artifact]");
    artLink.hidden = !current.workflow?.artifact || current.current_revision !== current.revision;
    if (!artLink.hidden) artLink.href = `/build-preview?job=${encodeURIComponent(current.job_id)}`;

    const retBox = panel.querySelector("[data-job-return]");
    retBox.hidden = !state.receipts.length;
    const picker = panel.querySelector("[data-job-receipt]");
    const chosen = state.receipts.find((r) => r.id === activeReceiptId) ?? state.latestReceipt;
    const nextKey = state.receipts.map((r) => `${r.id}:${r.status}`).join("|");
    if (receiptKey !== nextKey) {
      receiptKey = nextKey;
      picker.replaceChildren(...state.receipts.map((r) => new Option(receiptTitle(r), r.id)));
    }
    if (chosen) picker.value = chosen.id;

    const output = chosen ? receiptOutput(chosen) : "";
    panel.querySelector("[data-job-output]").textContent = output;
    const excerpt = output.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
    panel.querySelector("[data-job-excerpt]").textContent = excerpt.length > 220 ? excerpt.slice(0, 219) + "…" : excerpt;
    panel.querySelector("[data-job-replay]").disabled = receiptRoute(chosen) === null;

    const evNote = panel.querySelector("[data-job-evidence]");
    const ev = current.workflow?.live ?? current.workflow?.check;
    evNote.hidden = !ev;
    if (ev) evNote.textContent = `Recorded evidence · ${ev.observed}`;

    const latestRoute = receiptRoute(state.latestReceipt);
    const recentReturn = latestRoute !== null && (state.latestReceipt.finished ?? 0) >= Date.now() - 8000;
    const transition =
      replay && chosen
        ? { id: `${chosen.id}:return`, path: receiptRoute(chosen) }
        : recentReturn
          ? { id: `${state.latestReceipt.id}:return`, path: latestRoute }
          : state.transit;

    if (replay) replayUntil = Date.now() + 2700;
    else if (!paused && Date.now() < replayUntil) return;

    stopHandoff.show({ actor: state.actor, path: transition?.path ?? null, id: transition?.id ?? null, paused }, replay);
  }

  function syncDynamic() {
    const stage = progressFor();
    const track = view.querySelector("[data-assembly-track]");
    if (track) {
      track.dataset.progress = String(stage < 0 ? 0 : Math.min(6, stage + 1));
    }

    for (const btn of view.querySelectorAll("[data-station]")) {
      const i = Number(btn.dataset.station);
      const focused = i === (selectedStation < 0 ? Math.max(stage, 0) : selectedStation);
      const isCurrent = (Boolean(current) || Boolean(showcaseStep)) && i === stage;
      const isPassed = (Boolean(current) || Boolean(showcaseStep)) && stage > i;

      btn.setAttribute("aria-pressed", String(focused));
      btn.classList.toggle("current", isCurrent);
      btn.classList.toggle("passed", isPassed);

      const indicator = btn.querySelector("[data-station-indicator]");
      if (indicator) {
        indicator.textContent = isPassed ? "✓" : "";
      }

      const labelEl = btn.querySelector("[data-station-state]");
      if (labelEl) {
        labelEl.textContent = showcaseStep
          ? isCurrent
            ? "Previewing"
            : isPassed
              ? "Complete"
              : "Upcoming"
          : current?.workflow
            ? aarStageStatus(current.workflow, i)
            : "Standby";
      }
    }

    stageController?.update({
      agentStatus: getAgentStatus(),
      activeJob: current,
      liveLogs: current?.liveLogs || []
    });

    if (!current) {
      const rightBody = view.querySelector("#cockpit-right-body");
      if (rightBody) {
        rightBody.innerHTML = rightTab === "telemetry" ? telemetryPanelHtml() : stationInspectorContentHtml();
      }
      for (const tabBtn of view.querySelectorAll("[data-right-tab]")) {
        tabBtn.setAttribute("aria-selected", String(tabBtn.dataset.rightTab === rightTab));
      }
      return;
    }

    const inspector = view.querySelector("#station-inspector");
    if (inspector) inspector.innerHTML = stationInspectorContentHtml();

    updateHandoffBoard();

    const room = view.querySelector("#project-room");
    if (room) {
      const roomKey = JSON.stringify([
        roomTab,
        current.updated,
        current.work,
        current.metrics,
        current.revisions?.length,
        current.workspacePreview
      ]);
      if (room.dataset.key !== roomKey) {
        const openStates = new Map(
          [...room.querySelectorAll("details")].map((d) => [d.firstElementChild?.textContent, d.open])
        );
        room.innerHTML = renderProjectRoom(current, roomTab);
        for (const d of room.querySelectorAll("details")) {
          const label = d.firstElementChild?.textContent;
          if (openStates.has(label)) d.open = openStates.get(label);
        }
        room.dataset.key = roomKey;
      }
    }

    const runState = view.querySelector("#run-state-text");
    if (runState) runState.textContent = stateLabel(current.state);

    const actionsBox = view.querySelector("#gate-actions");
    const status = getAgentStatus();
    const chosenEv = getSelectedEvidence();
    const evRef = chosenEv?.jobId === current.job_id ? chosenEv.ref : null;
    const actionSig = JSON.stringify([current.state, current.updated, current.work, status.roles, evRef]);
    if (actionsBox && actionSig !== lastActionSig && !actionsBox.contains(document.activeElement)) {
      actionsBox.innerHTML = gateFormHtml(current, status.roles, evRef);
      lastActionSig = actionSig;
    }

    const traceSlot = view.querySelector("#trace-slot");
    if (traceSlot) traceSlot.innerHTML = timelineHtml();
  }

  function renderFull() {
    stageController?.destroy();
    stageController = null;
    stopHandoff?.();
    stopHandoff = null;
    lastActionSig = "";
    activeReceiptId = null;
    receiptKey = "";
    showcaseStep = null;

    const headerHtml = `
      <header class="page-header">
        <div>
          <span class="eyebrow">AAR OPERATING SYSTEM v2</span>
          <h1>${current ? esc(current.title) : "AAROS Factory"}</h1>
          <p>${
            current
              ? `${esc(MODE_LABELS[current.workflow?.mode] ?? "Factory job")} · Priority: ${esc(current.priority)} · Brief v${current.revision}`
              : "Direct 3-agent orchestration across Codex, Claude (+ isolated Chromium sandbox), and Neon on one governed record."
          }</p>
        </div>
        <div class="header-tools">
          ${
            current
              ? `<a class="btn subtle small" href="#factory">+ New idea</a>`
              : `<button type="button" class="btn primary small" data-open-stage>▶ Present on Podcast Stage</button>
                 <a class="btn subtle small" href="#agents">3-Agent Control Room</a>`
          }
        </div>
      </header>
    `;

    if (!current) {
      view.innerHTML = `
        ${headerHtml}
        ${commandStageMarkup({ hasJob: false })}
        <div class="factory-grid">
          ${intakeHtml()}
          ${rightCockpitHtml()}
        </div>
        ${recentJobsHtml()}
      `;
    } else {
      view.innerHTML = `
        ${headerHtml}
        ${commandStageMarkup({ hasJob: true })}
        <section class="panel project-room" id="project-room"></section>
        ${assemblyLineHtml()}
        <div class="factory-grid">
          <section class="panel" id="current-job-panel">
            <span class="eyebrow">CURRENT GATE</span>
            <h2>${esc(current.title)}</h2>
            <div class="run-status-badge"><span id="run-state-text"></span></div>
            <div id="gate-actions"></div>
            <details class="gate-details">
              <summary>Original brief</summary>
              <p class="mt-8 pre-wrap" dir="auto">${esc(current.brief)}</p>
            </details>
          </section>
          ${rightCockpitHtml()}
        </div>
        ${jobHandoffMarkup(current.workflow?.mode === "webapp")}
        <div id="trace-slot"></div>
        ${recentJobsHtml()}
      `;
      const handoffEl = view.querySelector(".job-handoffs");
      if (handoffEl) stopHandoff = animateHandoffs(handoffEl, { live: true });
    }

    const stageEl = view.querySelector(".command-stage");
    if (stageEl) {
      stageController = mountCommandStage(stageEl, {
        onShowcaseChange: (step) => {
          showcaseStep = step;
          if (step) {
            selectedStation = step.station;
            pushFeed?.("active", `Preview · ${step.label}`, step.detail);
          } else {
            selectedStation = -1;
          }
          syncDynamic();
        }
      });
    }

    syncDynamic();
  }

  function parseEditedSpec(form) {
    const fd = new FormData(form);
    return {
      name: fd.get("name"),
      purpose: fd.get("purpose"),
      record: fd.get("record"),
      statuses: String(fd.get("statuses") || "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
      fields: current.spec.fields.map((_, i) => ({
        label: fd.get(`label-${i}`),
        type: fd.get(`type-${i}`),
        required: fd.has(`required-${i}`)
      }))
    };
  }

  async function load(jobId = null) {
    activeJobId = jobId;
    selectedStation = -1;
    rightTab = "telemetry";
    roomTab = "overview";
    const [queueRes, jobsRes, jobRes] = await Promise.all([
      api("/api/factory"),
      api("/api/jobs"),
      jobId ? api(`/api/factory/${encodeURIComponent(jobId)}`) : Promise.resolve(null)
    ]);
    recent = queueRes.jobs || [];
    allJobs = jobsRes.jobs || [];
    current = jobRes;
    renderFull();
  }

  async function refresh() {
    try {
      const [queueRes, jobsRes, jobRes] = await Promise.all([
        api("/api/factory"),
        api("/api/jobs"),
        activeJobId ? api(`/api/factory/${encodeURIComponent(activeJobId)}`) : Promise.resolve(null)
      ]);
      recent = queueRes.jobs || [];
      allJobs = jobsRes.jobs || [];
      if (jobRes) {
        const stageChanged = jobRes.state !== current?.state;
        current = jobRes;
        if (stageChanged) selectedStation = -1;
      }
      syncDynamic();
    } catch {
      /* ignore transient refresh errors */
    }
  }

  function onLiveUpdate() {
    syncDynamic();
  }

  function onRunLog(entry) {
    stageController?.appendLog(entry);
    if (!current) syncDynamic();
  }

  function openLightbox(src, caption) {
    let dlg = document.getElementById("proof-lightbox");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "proof-lightbox";
      dlg.className = "lightbox-dialog";
      dlg.innerHTML = `
        <div class="dialog-heading">
          <h3 id="lightbox-caption"></h3>
          <button type="button" class="icon-close" data-close-lightbox aria-label="Close">×</button>
        </div>
        <img id="lightbox-img" class="lightbox-img" alt="">
      `;
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg || e.target.closest("[data-close-lightbox]")) dlg.close();
      });
      document.body.appendChild(dlg);
    }
    dlg.querySelector("#lightbox-caption").textContent = caption;
    const img = dlg.querySelector("#lightbox-img");
    img.src = src;
    img.alt = caption;
    dlg.showModal();
  }

  function destroy() {
    stageController?.destroy();
    stageController = null;
    stopHandoff?.();
    stopHandoff = null;
    showcaseStep = null;
    activeJobId = null;
  }

  view.addEventListener("change", (event) => {
    const form = event.target.closest("#factory-intake-form");
    if (form) {
      const entry = form.querySelector('input[name="entry"]:checked')?.value;
      const scopeBox = form.querySelector("#known-scope-fields");
      const modeSelect = form.querySelector('select[name="mode"]');
      const deliver = entry === "deliver";
      scopeBox.hidden = !deliver;
      scopeBox.disabled = !deliver;
      for (const opt of modeSelect.options) {
        opt.disabled = deliver && ["advice", "webapp"].includes(opt.value);
      }
      if (deliver && ["advice", "webapp"].includes(modeSelect.value)) {
        form.dataset.lastDecideMode = modeSelect.value;
        modeSelect.value = "project";
      } else if (!deliver && event.target.name === "entry" && form.dataset.lastDecideMode) {
        modeSelect.value = form.dataset.lastDecideMode;
      }
      return;
    }

    if (event.target.matches("[data-job-receipt]")) {
      activeReceiptId = event.target.value;
      updateHandoffBoard();
    }
  });

  view.addEventListener("click", async (event) => {
    const lightboxBtn = event.target.closest("[data-lightbox-src]");
    if (lightboxBtn) {
      openLightbox(lightboxBtn.dataset.lightboxSrc, lightboxBtn.dataset.lightboxCaption || "Verified capture");
      return;
    }

    const launchBtn = event.target.closest("[data-workspace-launch]");
    if (launchBtn && current) {
      launchBtn.disabled = true;
      launchBtn.textContent = "Launching server…";
      report("");
      try {
        const status = await api(`/api/factory/${current.job_id}/launch`, "POST", {});
        current.workspacePreview = status;
        syncDynamic();
        report(`Live full-stack server running at ${status.url}`);
      } catch (err) {
        report(err.message, true);
        launchBtn.disabled = false;
        launchBtn.textContent = "Launch live full-stack app";
      }
      return;
    }

    const stopBtn = event.target.closest("[data-workspace-stop]");
    if (stopBtn && current) {
      stopBtn.disabled = true;
      report("");
      try {
        const status = await api(`/api/factory/${current.job_id}/stop`, "POST", {});
        current.workspacePreview = status;
        syncDynamic();
        report("Workspace server stopped.");
      } catch (err) {
        report(err.message, true);
      }
      return;
    }

    const fileBtn = event.target.closest("[data-workspace-file]");
    if (fileBtn && current) {
      const relPath = fileBtn.dataset.workspaceFile;
      const viewer = view.querySelector("#workspace-file-viewer");
      if (!viewer) return;
      for (const chip of view.querySelectorAll("[data-workspace-file]")) {
        chip.classList.toggle("active", chip === fileBtn);
      }
      viewer.hidden = false;
      viewer.textContent = "Loading " + relPath + "…";
      try {
        const data = await api(`/api/factory/${current.job_id}/file?path=${encodeURIComponent(relPath)}`);
        viewer.textContent = `// ${data.path}\n\n${data.content}`;
      } catch (err) {
        viewer.textContent = err.message;
      }
      return;
    }

    const diffBtn = event.target.closest("[data-workspace-diff]");
    if (diffBtn && current) {
      const viewer = view.querySelector("#workspace-diff-viewer");
      if (!viewer) return;
      diffBtn.disabled = true;
      try {
        const data = await api(`/api/factory/${current.job_id}/diff`);
        const diffLines = String(data.diff || "")
          .split("\n")
          .map((line) => {
            const cls = line.startsWith("+") && !line.startsWith("+++")
              ? "diff-add"
              : line.startsWith("-") && !line.startsWith("---")
                ? "diff-del"
                : line.startsWith("@@") || line.startsWith("diff --git")
                  ? "diff-hunk"
                  : "";
            return `<div class="diff-line ${cls}">${esc(line)}</div>`;
          })
          .join("");
        viewer.innerHTML = `
          <span class="eyebrow mt-10">AUTOMATED TEST OUTPUT (${esc(data.testSummary)})</span>
          <pre class="code-viewer">${esc(data.testLog)}</pre>
          <span class="eyebrow mt-10">GIT DIFF · ${esc(data.commit.slice(0, 10))}</span>
          <div class="code-viewer diff-box">${diffLines}</div>
        `;
        viewer.hidden = false;
      } catch (err) {
        report(err.message, true);
      } finally {
        diffBtn.disabled = false;
      }
      return;
    }

    const roomTabBtn = event.target.closest("[data-room-tab]");
    if (roomTabBtn) {
      roomTab = roomTabBtn.dataset.roomTab;
      syncDynamic();
      return;
    }

    if (event.target.closest("[data-open-stage]")) {
      document.getElementById("podcast-stage-btn")?.click();
      return;
    }

    const tabBtn = event.target.closest("[data-right-tab]");
    if (tabBtn) {
      rightTab = tabBtn.dataset.rightTab;
      syncDynamic();
      return;
    }

    const stationBtn = event.target.closest("[data-station]");
    if (stationBtn) {
      selectedStation = Number(stationBtn.dataset.station);
      if (!current) rightTab = "inspector";
      syncDynamic();
      return;
    }

    if (event.target.closest("[data-job-jump]")) {
      view.querySelector("#current-job-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (event.target.closest("[data-job-replay]")) {
      updateHandoffBoard(true);
      return;
    }

    const retryBtn = event.target.closest('[data-factory-action="retry"]');
    if (retryBtn && current) {
      retryBtn.disabled = true;
      report("");
      try {
        current = await api(`/api/factory/${current.job_id}/retry`, "POST", { version: current.updated });
        lastActionSig = "";
        syncDynamic();
        report("Retried station assignment.");
      } catch (err) {
        report(err.message, true);
      } finally {
        retryBtn.disabled = false;
      }
    }
  });

  view.addEventListener("submit", async (event) => {
    const intakeForm = event.target.closest("#factory-intake-form");
    if (intakeForm) {
      event.preventDefault();
      const submitBtn = event.submitter;
      if (submitBtn) submitBtn.disabled = true;
      report("");
      try {
        const fd = new FormData(intakeForm);
        const payload = Object.fromEntries(fd);
        payload.id = crypto.randomUUID();
        const created = await api("/api/factory", "POST", payload);
        location.hash = `#factory-run/${created.job_id}`;
      } catch (err) {
        report(err.message, true);
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
      return;
    }

    const aarForm = event.target.closest("form[data-aar-action]");
    if (aarForm && current) {
      event.preventDefault();
      const actionName = aarForm.dataset.aarAction;
      const submitBtn = event.submitter;
      if (submitBtn) submitBtn.disabled = true;
      report("");
      try {
        const fd = new FormData(aarForm);
        const payload = Object.fromEntries(fd);
        payload.testOnly = fd.has("testOnly");
        payload.version = current.updated;
        if (actionName === "plan" && current.workflow.mode === "prototype") {
          payload.spec = parseEditedSpec(aarForm);
        }
        submitBtn?.blur();
        current = await api(`/api/factory/${current.job_id}/${actionName}`, "POST", payload);
        if (actionName === "verify" || actionName === "prove") clearSelectedEvidence();
        selectedStation = -1;
        lastActionSig = "";
        syncDynamic();
        report("Decision recorded.");
      } catch (err) {
        report(err.message, true);
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    }
  });

  return {
    load,
    refresh,
    onLiveUpdate,
    onRunLog,
    destroy,
    getCurrentJob: () => current,
    getRecentJobs: () => recent
  };
}
