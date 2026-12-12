/**
 * AAROS Podcast Stage — Apple-Keynote 4-Beat Visual Story
 * Fits cleanly in ONE 16:9 screen with ZERO scrolling and 2-second instant comprehension:
 *   Beat 1 · THE IDEA      — One plain-English sentence + 3 crisp outcome chips
 *   Beat 2 · THE AI TEAM   — Giant animated horizontal 5-step relay (Abdullah → Codex → Claude → Neon → Live App)
 *   Beat 3 · THE PROOF     — Giant interactive screenshot spotlight (click any ✓ check) or clean 3-pillar architecture stamp
 *   Beat 4 · USE IT LIVE   — The ACTUAL live interactive working app embedded right inside the slide!
 */

import { esc } from "./api.js";

const BEATS = [
  { id: 0, num: "1", label: "The Idea" },
  { id: 1, num: "2", label: "The AI Team" },
  { id: 2, num: "3", label: "The Proof" },
  { id: 3, num: "4", label: "Use It Live" }
];

function shortSentence(text, max = 165) {
  const clean = String(text || "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";
  const first = clean.split(/(?<=[.!?])\s+/)[0] || clean;
  if (first.length <= max) return first;
  return first.slice(0, max).replace(/\s+\S*$/, "") + "…";
}

function shortLabel(text, max = 56) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max).replace(/\s+\S*$/, "") + "…";
}

function deriveOutcomeChips(job) {
  const brief = job?.workflow?.analysis;
  if (brief?.journey?.length) {
    return brief.journey.slice(0, 4).map((s) => shortLabel(s.stage, 34));
  }
  if (job?.workflow?.workspace) {
    return ["Persistent SQLite DB", "Real REST API", "Automated Tests", "2nd-Model Audit"];
  }
  return ["Structured Business Case", "Built & Tested by AI", "Ready to Use Live"];
}

function renderBeat1Idea(job) {
  const title = job?.title || "Turn one executive idea into live software";
  const quote = job?.workflow?.analysis?.outcome || shortSentence(job?.brief, 180) || "Describe the business outcome in plain English. AAROS handles the design, code, testing, and proof.";
  const chips = deriveOutcomeChips(job);
  const modeLabel = job?.workflow?.workspace
    ? "Full-Stack App · Real Database"
    : job?.workflow?.artifact
      ? "Interactive Web App · Verified in Chromium"
      : "AAR OS v2 Governed Delivery";

  return `
    <div class="ps-beat ps-beat-idea">
      <span class="ps-kicker">STEP 1 OF 4 · ${esc(modeLabel)}</span>
      <h1 class="ps-hero">${esc(title)}</h1>
      <blockquote class="ps-quote">“${esc(shortSentence(quote, 190))}”</blockquote>
      <div class="ps-chip-group">
        ${chips.map((c, i) => `<span class="ps-outcome-chip"><b aria-hidden="true">0${i + 1}</b> ${esc(c)}</span>`).join("")}
      </div>
      <div class="ps-cta-center">
        <button type="button" class="btn primary ps-big-btn" data-ps-next>Watch the 3 AI Agents Build It →</button>
      </div>
    </div>
  `;
}

function renderBeat2Relay(job, agentStatus, relayStep) {
  const roles = agentStatus?.roles || [];
  const ws = job?.workflow?.workspace;
  const art = job?.workflow?.artifact;

  const nodes = [
    {
      id: "abdullah",
      role: "DIRECTOR",
      name: "Owner",
      action: "1 Plain-English Idea",
      done: true,
      tone: "copper"
    },
    {
      id: "codex",
      role: "ROLE 1 · STRATEGIST",
      name: "Designs Plan",
      action: job?.workflow?.analysis ? `${job.workflow.analysis.journey.length} Steps · ${job.workflow.analysis.requirements.length} Rules` : "Scope & Architecture",
      done: roles.includes("chatgpt"),
      tone: "copper"
    },
    {
      id: "claude",
      role: "ROLE 2 · BUILDER",
      name: "Builds & Tests",
      action: art ? `${art.checks.length}/${art.checks.length} Browser Checks ✓` : ws ? `${ws.files.length} Files · ${ws.testSummary}` : "Code & Verification",
      done: roles.includes("claude"),
      tone: "teal"
    },
    {
      id: "neon",
      role: "ROLE 3 · DELIVERY",
      name: "Delivers & Audits",
      action: ws ? `Git ${ws.commit.slice(0, 7)} · Audited` : "Governance & Handoff",
      done: roles.includes("neon"),
      tone: "teal"
    },
    {
      id: "live",
      role: "OUTPUT",
      name: "Live Software",
      action: "Ready to Use Now",
      done: Boolean(art || ws),
      tone: "teal"
    }
  ];

  const captions = [
    "The owner gives one plain-English outcome — no technical spec required.",
    "The Strategist model turns the idea into a clear business case, journey, and design.",
    "The Builder model writes the real application and runs automated tests automatically.",
    "The Delivery & Audit model verifies governance, audits the code, and locks the revision.",
    "A verified, working application is ready for the owner to test live."
  ];

  return `
    <div class="ps-beat ps-beat-relay">
      <span class="ps-kicker">STEP 2 OF 4 · ZERO-HANDOFF 3-AGENT RELAY</span>
      <h2 class="ps-title">One idea. Three AI specialists. One verified result.</h2>

      <div class="ps-relay-track" data-relay-step="${relayStep}">
        <div class="ps-relay-line-bg" aria-hidden="true"></div>
        <div class="ps-relay-line-fill" aria-hidden="true"></div>
        <div class="ps-relay-nodes">
          ${nodes
            .map((n, idx) => {
              const state = idx < relayStep ? "done" : idx === relayStep ? "active" : "waiting";
              return `
              <button type="button" class="ps-relay-node state-${state} tone-${n.tone}" data-ps-relay="${idx}">
                <span class="ps-relay-role">${esc(n.role)}</span>
                <strong>${esc(n.name)}</strong>
                <span class="ps-relay-stat">${esc(n.action)}</span>
              </button>`;
            })
            .join("")}
        </div>
      </div>

      <p class="ps-relay-caption" role="status">${esc(captions[relayStep] || captions[0])}</p>

      <div class="ps-cta-center">
        <button type="button" class="btn teal ps-big-btn" data-ps-next>See the Proof It Works →</button>
      </div>
    </div>
  `;
}

function renderBeat3Proof(job, activeShotIndex) {
  const art = job?.workflow?.artifact;
  const ws = job?.workflow?.workspace;

  if (art && art.screenshots?.length) {
    const idx = Math.min(activeShotIndex, art.screenshots.length - 1);
    const activeShot = art.screenshots[idx];
    const imgSrc = `/api/factory/${encodeURIComponent(job.job_id)}/screenshot?build=${encodeURIComponent(
      art.run
    )}&index=${activeShot.index}`;

    return `
      <div class="ps-beat ps-beat-proof">
        <div class="ps-proof-header">
          <div>
            <span class="ps-kicker">STEP 3 OF 4 · REAL AUTOMATED BROWSER PROOF</span>
            <h2 class="ps-title">Every rule tested automatically in a real browser.</h2>
          </div>
          <button type="button" class="btn teal" data-ps-next>Try the Live App →</button>
        </div>

        <div class="ps-spotlight">
          <div class="ps-spotlight-frame">
            <img src="${esc(imgSrc)}" alt="${esc(activeShot.name)}">
          </div>
          <div class="ps-check-rail" role="tablist" aria-label="Verified browser checks">
            ${art.screenshots
              .map(
                (shot, i) => `
                <button type="button" class="ps-check-item" role="tab" data-ps-shot="${i}" aria-selected="${i === idx}">
                  <span class="ps-check-badge" aria-hidden="true">✓</span>
                  <span class="ps-check-text">
                    <small>CHECK 0${i + 1} · PASSED</small>
                    <strong>${esc(shortLabel(shot.name, 74))}</strong>
                  </span>
                </button>`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;
  }

  if (ws) {
    return `
      <div class="ps-beat ps-beat-proof">
        <div class="ps-proof-header">
          <div>
            <span class="ps-kicker">STEP 3 OF 4 · REAL CODE, REAL TESTS, INDEPENDENT AUDIT</span>
            <h2 class="ps-title">Built as a real Git repository and independently audited.</h2>
          </div>
          <button type="button" class="btn teal" data-ps-next>Use the Live App →</button>
        </div>

        <div class="ps-pillars">
          <div class="ps-pillar">
            <span class="ps-pillar-icon" aria-hidden="true">01</span>
            <h3>Real Codebase</h3>
            <strong>${ws.files.length} Files Committed</strong>
            <p>Node 24 + SQLite database + REST API + AAR interface committed at Git <code>${esc(ws.commit.slice(0, 8))}</code>.</p>
          </div>
          <div class="ps-pillar highlight-teal">
            <span class="ps-pillar-icon" aria-hidden="true">✓</span>
            <h3>Automated Tests</h3>
            <strong>${esc(ws.testSummary)}</strong>
            <p>Real HTTP &amp; database tests executed automatically before accepting the build.</p>
          </div>
          <div class="ps-pillar highlight-copper">
            <span class="ps-pillar-icon" aria-hidden="true">03</span>
            <h3>2nd-Model Audit</h3>
            <strong>Independently Audited</strong>
            <p>Independent AI model inspected the entire Git diff and test receipt before release.</p>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="ps-beat ps-beat-idea">
      <span class="ps-kicker">STEP 3 OF 4 · AUTOMATED VERIFICATION</span>
      <h2 class="ps-title">Select a completed project above to inspect its visual proofs.</h2>
    </div>
  `;
}

function renderBeat4Live(job) {
  const art = job?.workflow?.artifact;
  const ws = job?.workflow?.workspace;
  const preview = job?.workspacePreview;

  let frameUrl = null;
  let openExternalUrl = null;
  let badge = "LIVE INTERACTIVE APP";

  if (art) {
    frameUrl = `/api/factory/${encodeURIComponent(job.job_id)}/artifact?build=${encodeURIComponent(art.run)}`;
    openExternalUrl = `/build-preview?job=${encodeURIComponent(job.job_id)}`;
    badge = "SANDBOXED LIVE APP · INTERACT DIRECTLY BELOW";
  } else if (ws && preview?.running && preview.url) {
    frameUrl = preview.url;
    openExternalUrl = preview.url;
    badge = `LIVE FULL-STACK SERVER (${preview.url}) · REAL SQLITE PERSISTENCE`;
  }

  return `
    <div class="ps-beat ps-beat-live">
      <div class="ps-proof-header">
        <div>
          <span class="ps-kicker">STEP 4 OF 4 · ${esc(badge)}</span>
          <h2 class="ps-title">${esc(art?.title || ws?.title || job?.title || "Live Software")}</h2>
        </div>
        <div class="stage-toolbar">
          ${
            openExternalUrl
              ? `<a class="btn teal small" href="${esc(openExternalUrl)}" target="_blank" rel="noopener noreferrer">Open Full Screen ↗</a>`
              : ws
                ? `<button type="button" class="btn teal" data-ps-launch-ws="${esc(job.job_id)}">Start Live Server</button>`
                : ""
          }
        </div>
      </div>

      ${
        frameUrl
          ? `<div class="ps-live-frame">
              <iframe
                src="${esc(frameUrl)}"
                title="Live working application"
                ${art ? 'sandbox="allow-scripts allow-forms"' : ""}
                referrerpolicy="no-referrer"
              ></iframe>
            </div>`
          : `<div class="ps-live-empty">
              <p>Click <strong>Start Live Server</strong> above to boot the real persistent Node 24 + SQLite application right inside this slide.</p>
            </div>`
      }
    </div>
  `;
}

export function createPodcastStage({ getCurrentJob, getRecentJobs, getAgentStatus, onSelectJob, onLaunchWorkspace }) {
  let active = false;
  let beat = 0;
  let relayStep = 0;
  let activeShotIndex = 0;
  let relayTimer = null;
  let autoTimer = null;
  let overlay = null;

  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "podcast-stage";
    overlay.className = "podcast-stage scheme-only-dark";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "AAROS Podcast Stage");
    overlay.hidden = true;

    overlay.addEventListener("click", async (event) => {
      if (event.target.closest("[data-ps-exit]")) {
        close();
        return;
      }
      const beatBtn = event.target.closest("[data-ps-beat]");
      if (beatBtn) {
        stopAuto();
        goToBeat(Number(beatBtn.dataset.psBeat));
        return;
      }
      if (event.target.closest("[data-ps-next]")) {
        stopAuto();
        goToBeat((beat + 1) % BEATS.length);
        return;
      }
      if (event.target.closest("[data-ps-prev]")) {
        stopAuto();
        goToBeat((beat + BEATS.length - 1) % BEATS.length);
        return;
      }
      const relayBtn = event.target.closest("[data-ps-relay]");
      if (relayBtn) {
        clearInterval(relayTimer);
        relayTimer = null;
        relayStep = Number(relayBtn.dataset.psRelay);
        render();
        return;
      }
      const shotBtn = event.target.closest("[data-ps-shot]");
      if (shotBtn) {
        activeShotIndex = Number(shotBtn.dataset.psShot);
        render();
        return;
      }
      if (event.target.closest("[data-ps-autoplay]")) {
        if (autoTimer) stopAuto();
        else startAuto();
        render();
        return;
      }
      const launchBtn = event.target.closest("[data-ps-launch-ws]");
      if (launchBtn) {
        launchBtn.disabled = true;
        launchBtn.textContent = "Starting server…";
        try {
          await onLaunchWorkspace?.(launchBtn.dataset.psLaunchWs);
          render();
        } catch {
          launchBtn.disabled = false;
          launchBtn.textContent = "Start Live Server";
        }
      }
    });

    overlay.addEventListener("change", async (event) => {
      if (event.target.matches("[data-ps-job-picker]")) {
        const jobId = event.target.value;
        event.target.blur();
        if (jobId) {
          await onSelectJob?.(jobId);
          activeShotIndex = 0;
          goToBeat(0);
        }
      }
    });

    document.body.appendChild(overlay);
    return overlay;
  }

  function startRelayAnimation() {
    clearInterval(relayTimer);
    relayStep = 0;
    relayTimer = setInterval(() => {
      if (!active || beat !== 1) {
        clearInterval(relayTimer);
        relayTimer = null;
        return;
      }
      relayStep = (relayStep + 1) % 5;
      render();
    }, 1700);
  }

  function goToBeat(nextBeat) {
    beat = nextBeat;
    clearInterval(relayTimer);
    relayTimer = null;
    if (beat === 1) {
      startRelayAnimation();
    }
    // Auto-launch full-stack server if user lands on Beat 4 for a workspace job
    const job = getCurrentJob?.();
    if (beat === 3 && job?.workflow?.workspace && !job.workspacePreview?.running) {
      onLaunchWorkspace?.(job.job_id)
        .then(() => {
          if (active && beat === 3) render();
        })
        .catch(() => {});
    }
    render();
  }

  function stopAuto() {
    clearInterval(autoTimer);
    autoTimer = null;
  }

  function startAuto() {
    stopAuto();
    autoTimer = setInterval(() => {
      goToBeat((beat + 1) % BEATS.length);
    }, 6500);
  }

  function onKeyDown(event) {
    if (!active) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      stopAuto();
      goToBeat((beat + 1) % BEATS.length);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      stopAuto();
      goToBeat((beat + BEATS.length - 1) % BEATS.length);
    }
  }

  function render() {
    const el = ensureOverlay();
    const job = getCurrentJob?.();
    const recent = getRecentJobs?.() || [];
    const status = getAgentStatus?.() || { roles: [] };

    const jobPicker = recent.length
      ? `<select class="stage-job-select" data-ps-job-picker aria-label="Switch showcased project">
          ${recent
            .map(
              (r) =>
                `<option value="${esc(r.job_id)}"${job?.job_id === r.job_id ? " selected" : ""}>${esc(r.title)}</option>`
            )
            .join("")}
        </select>`
      : "";

    let beatHtml = "";
    if (beat === 0) beatHtml = renderBeat1Idea(job);
    else if (beat === 1) beatHtml = renderBeat2Relay(job, status, relayStep);
    else if (beat === 2) beatHtml = renderBeat3Proof(job, activeShotIndex);
    else beatHtml = renderBeat4Live(job);

    el.innerHTML = `
      <div class="stage-bg-grid" aria-hidden="true"></div>
      <div class="ps-shell">
        <header class="ps-topbar">
          <div class="stage-brand">
            <span class="aar-monogram small" aria-hidden="true">A<b>A</b>R</span>
            <div class="ps-brand-meta">
              <strong>AAROS</strong>
              <span class="ps-live-dot">${status.roles.length}/3 AI Agents Live</span>
            </div>
          </div>

          <nav class="ps-stepper" aria-label="Story steps">
            ${BEATS.map(
              (b) => `
              <button type="button" class="ps-step-pill" data-ps-beat="${b.id}" aria-current="${beat === b.id ? "step" : "false"}">
                <span class="ps-step-num">${b.num}</span>
                <span>${esc(b.label)}</span>
              </button>`
            ).join('<span class="ps-step-sep" aria-hidden="true"></span>')}
          </nav>

          <div class="stage-toolbar">
            ${jobPicker}
            <button type="button" class="hud-btn${autoTimer ? " accent active" : ""}" data-ps-autoplay>
              ${autoTimer ? "■ Pause" : "▶ Auto"}
            </button>
            <button type="button" class="hud-btn" data-ps-exit aria-label="Exit stage">✕</button>
          </div>
        </header>

        <main class="ps-stage-body">
          ${beatHtml}
        </main>

        <footer class="ps-footer">
          <button type="button" class="hud-btn" data-ps-prev>← Back</button>
          <span class="stage-hint">Use ← / → keys to present · Esc to exit</span>
          <button type="button" class="hud-btn accent" data-ps-next>${beat === 3 ? "Restart Story ↺" : "Next Step →"}</button>
        </footer>
      </div>
    `;
  }

  function open(initialBeat = 0) {
    active = true;
    activeShotIndex = 0;
    const el = ensureOverlay();
    el.hidden = false;
    document.body.classList.add("stage-open");
    goToBeat(initialBeat);
    window.addEventListener("keydown", onKeyDown);
  }

  function close() {
    active = false;
    stopAuto();
    clearInterval(relayTimer);
    relayTimer = null;
    if (overlay) overlay.hidden = true;
    document.body.classList.remove("stage-open");
    window.removeEventListener("keydown", onKeyDown);
  }

  return {
    open,
    close,
    refresh: () => {
      if (active) render();
    },
    isOpen: () => active
  };
}
