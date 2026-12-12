/**
 * AAROS Live Factory Command Stage
 * Full-width Deep Navy architectural cockpit displaying live 3-agent heartbeat pulses,
 * active job orchestration flows, and an interactive non-destructive "Preview live flow" showcase.
 */

import { esc } from "./api.js";

const NODES = [
  { id: "abdullah", title: "Director", role: "Executive direction", col: "left" },
  { id: "chatgpt", title: "Strategist", role: "Analyse & design", col: "mid-top" },
  { id: "claude", title: "Builder", role: "Code & verification", col: "mid-center" },
  { id: "neon", title: "Delivery Lead", role: "Engineering & audit", col: "mid-bottom" },
  { id: "output", title: "Verified Output", role: "Acceptance & live proof", col: "right" }
];

// Showcase script walks all 6 AAR OS v2 stations cleanly in ~14s without touching SQLite
export const SHOWCASE_STEPS = [
  {
    station: 0,
    from: "abdullah",
    to: "chatgpt",
    tone: "copper",
    actor: "chatgpt",
    label: "Station 01 · Business case",
    detail: "Codex frames the business case, clickable end-to-end journey, and draft BRD."
  },
  {
    station: 1,
    from: "chatgpt",
    to: "abdullah",
    tone: "copper",
    actor: "abdullah",
    label: "Station 02 · Executive direction",
    detail: "Recommendation returns to Abdullah for one consolidated go / delay / redirect call."
  },
  {
    station: 2,
    from: "abdullah",
    to: "chatgpt",
    tone: "copper",
    actor: "chatgpt",
    label: "Station 03 · Operating design",
    detail: "Codex maps actor handoffs, exception rules, and a concrete delivery plan."
  },
  {
    station: 3,
    from: "abdullah",
    to: "claude",
    tone: "copper",
    actor: "claude",
    label: "Station 04 · Delivery plan & review",
    detail: "Scope and acceptance example locked; Claude completes optional specialist review."
  },
  {
    station: 4,
    from: "claude",
    to: "output",
    tone: "teal",
    actor: "claude",
    label: "Station 05 · Build & Chromium verify",
    detail: "Claude builds the self-contained app and passes isolated bwrap Chromium checks."
  },
  {
    station: 5,
    from: "neon",
    to: "output",
    tone: "teal",
    actor: "neon",
    label: "Station 06 · Go live & prove",
    detail: "Neon coordinates authorized rollout, live proof verification, and operational handover."
  }
];

export function commandStageMarkup({ hasJob = false } = {}) {
  return `
    <section class="command-stage scheme-only-dark" aria-label="AAROS Live Factory Command Stage">
      <div class="command-grid-bg" aria-hidden="true"></div>

      <div class="command-hud">
        <div class="command-status-group">
          <span class="command-beacon" data-stage-beacon aria-hidden="true"></span>
          <strong data-stage-headline>FACTORY ONLINE</strong>
          <span class="hud-divider" aria-hidden="true"></span>
          <span class="hud-metric" data-stage-agents>Checking agents…</span>
          <span class="hud-chip" data-stage-sandbox>Chromium sandbox</span>
          <span class="hud-chip live" data-stage-sse>SSE live</span>
        </div>
        <div class="command-controls">
          ${
            !hasJob
              ? `<button type="button" class="hud-btn accent" data-stage-showcase>
                  <span class="hud-play-icon" aria-hidden="true">▶</span> Preview live flow
                </button>`
              : ""
          }
          <button type="button" class="hud-btn" data-stage-motion>Pause motion</button>
        </div>
      </div>

      <div class="command-topology" data-stage-board>
        <canvas aria-hidden="true"></canvas>
        ${NODES.map(
          (n) => `
          <div class="stage-node" data-stage-node="${n.id}" data-col="${n.col}">
            <div class="stage-node-top">
              <span class="stage-dot" aria-hidden="true"></span>
              <span class="stage-node-state" data-node-state>Standby</span>
            </div>
            <strong>${esc(n.title)}</strong>
            <small>${esc(n.role)}</small>
          </div>`
        ).join("")}
      </div>

      <div class="command-footer">
        <div class="command-caption">
          <span class="command-step-tag" data-stage-step>READY FOR DISPATCH</span>
          <span class="command-step-detail" data-stage-detail>All connected agents are standing by for your next AAROS brief.</span>
        </div>
        <div class="command-telemetry-mini" data-stage-clock>Real-time orchestration</div>
      </div>

      <div class="exec-console" data-exec-console hidden>
        <div class="exec-console-head">
          <span class="exec-console-title">LIVE EXECUTION STREAM</span>
          <span class="exec-console-elapsed" data-exec-elapsed>00:00</span>
        </div>
        <ol class="exec-log-list" data-exec-logs></ol>
      </div>
    </section>
  `;
}

export function mountCommandStage(container, { onShowcaseChange } = {}) {
  const board = container.querySelector("[data-stage-board]");
  const canvas = board?.querySelector("canvas");
  const ctx = canvas?.getContext("2d");
  if (!board || !canvas || !ctx) return null;

  const nodes = Object.fromEntries([...board.querySelectorAll("[data-stage-node]")].map((el) => [el.dataset.stageNode, el]));
  const beaconEl = container.querySelector("[data-stage-beacon]");
  const headlineEl = container.querySelector("[data-stage-headline]");
  const agentsEl = container.querySelector("[data-stage-agents]");
  const sandboxEl = container.querySelector("[data-stage-sandbox]");
  const showcaseBtn = container.querySelector("[data-stage-showcase]");
  const motionBtn = container.querySelector("[data-stage-motion]");
  const stepTagEl = container.querySelector("[data-stage-step]");
  const detailEl = container.querySelector("[data-stage-detail]");
  const clockEl = container.querySelector("[data-stage-clock]");
  const consoleEl = container.querySelector("[data-exec-console]");
  const elapsedEl = container.querySelector("[data-exec-elapsed]");
  const logsEl = container.querySelector("[data-exec-logs]");

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reduced.matches;
  let showcaseActive = false;
  let showcaseIndex = 0;
  let showcaseTimer = null;
  let liveLogs = [];
  let elapsedTimer = null;

  function formatMmSs(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function renderLogs() {
    if (!consoleEl || !logsEl) return;
    const job = latestState.activeJob;
    const runningWork = job?.work?.findLast((w) => w.status === "running");
    const hasLogs = liveLogs.length > 0;
    consoleEl.hidden = !runningWork && !hasLogs;
    if (consoleEl.hidden) return;

    if (elapsedEl) {
      const refStart = runningWork?.claimed || liveLogs[0]?.at || Date.now();
      elapsedEl.textContent = runningWork ? formatMmSs(Date.now() - refStart) : formatMmSs(liveLogs.at(-1)?.elapsedMs || 0);
    }
    const items = liveLogs.slice(-8);
    logsEl.innerHTML = items
      .map(
        (entry) => `
        <li class="exec-log-row level-${esc(entry.level || "info")}">
          <span class="exec-log-time">+${esc(formatMmSs(entry.elapsedMs || 0))}</span>
          <span class="exec-log-glyph" aria-hidden="true">${entry.level === "pass" ? "✓" : entry.level === "error" ? "✕" : "▸"}</span>
          <span class="exec-log-msg">${esc(entry.message)}</span>
        </li>`
      )
      .join("");
  }

  elapsedTimer = setInterval(() => {
    if (latestState.activeJob?.work?.some((w) => w.status === "running")) {
      renderLogs();
    }
  }, 1000);

  let width = 0;
  let height = 0;
  let scale = 1;
  let frame = 0;
  let startTime = performance.now();
  let curves = {};
  let latestState = {
    agentStatus: { roles: [], browserBuild: false, agents: {} },
    activeJob: null
  };

  function computeCurves() {
    const rect = board.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));

    const box = {};
    for (const [id, el] of Object.entries(nodes)) {
      const r = el.getBoundingClientRect();
      box[id] = { x: r.left - rect.left, y: r.top - rect.top, w: r.width, h: r.height };
    }

    const pt = (id, side, ratio = 0.5) => {
      const b = box[id];
      if (!b) return [0, 0];
      if (side === "right") return [b.x + b.w, b.y + b.h * ratio];
      if (side === "left") return [b.x, b.y + b.h * ratio];
      if (side === "top") return [b.x + b.w * ratio, b.y];
      return [b.x + b.w * ratio, b.y + b.h];
    };

    const link = (aId, aSide, bId, bSide, aRatio = 0.5, bRatio = 0.5) => {
      const p0 = pt(aId, aSide, aRatio);
      const p3 = pt(bId, bSide, bRatio);
      const dx = Math.abs(p3[0] - p0[0]) * 0.48;
      const c1 = [p0[0] + (aSide === "right" ? dx : -dx), p0[1]];
      const c2 = [p3[0] + (bSide === "left" ? -dx : dx), p3[1]];
      return [p0, c1, c2, p3];
    };

    curves = {
      "abdullah->chatgpt": link("abdullah", "right", "chatgpt", "left", 0.28, 0.5),
      "chatgpt->abdullah": link("chatgpt", "left", "abdullah", "right", 0.65, 0.4),
      "abdullah->claude": link("abdullah", "right", "claude", "left", 0.5, 0.5),
      "claude->abdullah": link("claude", "left", "abdullah", "right", 0.62, 0.58),
      "abdullah->neon": link("abdullah", "right", "neon", "left", 0.72, 0.5),
      "neon->abdullah": link("neon", "left", "abdullah", "right", 0.62, 0.8),
      "chatgpt->output": link("chatgpt", "right", "output", "left", 0.5, 0.28),
      "claude->output": link("claude", "right", "output", "left", 0.5, 0.5),
      "neon->output": link("neon", "right", "output", "left", 0.5, 0.72)
    };
  }

  function bezierPoint(curve, t) {
    const r = 1 - t;
    return [
      r * r * r * curve[0][0] + 3 * r * r * t * curve[1][0] + 3 * r * t * t * curve[2][0] + t * t * t * curve[3][0],
      r * r * r * curve[0][1] + 3 * r * r * t * curve[1][1] + 3 * r * t * t * curve[2][1] + t * t * t * curve[3][1]
    ];
  }

  function getActiveSignal() {
    if (showcaseActive) {
      const s = SHOWCASE_STEPS[showcaseIndex];
      return { key: `${s.from}->${s.to}`, from: s.from, to: s.to, tone: s.tone, mode: "showcase", step: s };
    }
    const job = latestState.activeJob;
    if (!job?.workflow) return null;
    const state = job.workflow.state;
    const work = job.work || [];
    const running = work.findLast((w) => w.status === "running");
    if (running) {
      const from = "abdullah";
      const to = running.role;
      return {
        key: `${from}->${to}`,
        from,
        to,
        tone: running.role === "neon" ? "teal" : "copper",
        mode: "live-running",
        label: `ACTIVE · ${running.factory_station?.toUpperCase() || "ASSIGNMENT"}`,
        detail: `${running.role === "chatgpt" ? "Codex" : running.role === "claude" ? "Claude" : "Neon"} is executing this station now.`
      };
    }
    if (state === "direction") {
      return {
        key: "chatgpt->abdullah",
        from: "chatgpt",
        to: "abdullah",
        tone: "copper",
        mode: "live-gate",
        label: "OWNER GATE · EXECUTIVE DIRECTION",
        detail: "Codex returned the business case. Awaiting Abdullah's direction."
      };
    }
    if (state === "plan") {
      return {
        key: "chatgpt->abdullah",
        from: "chatgpt",
        to: "abdullah",
        tone: "copper",
        mode: "live-gate",
        label: "OWNER GATE · DELIVERY PLAN",
        detail: "Operating design ready. Approve scope and acceptance example to proceed."
      };
    }
    if (["verified", "build_done", "closed", "proved"].includes(state)) {
      const src = job.workflow.mode === "webapp" ? "claude" : "neon";
      return {
        key: `${src}->output`,
        from: src,
        to: "output",
        tone: "teal",
        mode: "live-verified",
        label: state === "verified" ? "VERIFIED · READY FOR ACCEPTANCE" : "DELIVERED WITH EVIDENCE",
        detail:
          job.workflow.artifact
            ? `${job.workflow.artifact.title} passed ${job.workflow.artifact.checks.length} isolated Chromium checks.`
            : "Verification evidence recorded on the shared project record."
      };
    }
    return null;
  }

  function syncDom() {
    const status = latestState.agentStatus || { roles: [], browserBuild: false, agents: {} };
    const onlineCount = status.roles?.length ?? 0;
    const active = getActiveSignal();

    // Update HUD status
    if (showcaseActive) {
      headlineEl.textContent = "LIVE FLOW PREVIEW";
      beaconEl.dataset.state = "busy";
    } else if (active?.mode === "live-running") {
      headlineEl.textContent = "FACTORY EXECUTING";
      beaconEl.dataset.state = "busy";
    } else if (onlineCount > 0) {
      headlineEl.textContent = "FACTORY ONLINE";
      beaconEl.dataset.state = "online";
    } else {
      headlineEl.textContent = "AGENTS OFFLINE";
      beaconEl.dataset.state = "offline";
    }

    agentsEl.textContent = `${onlineCount}/3 Agents Ready`;
    sandboxEl.classList.toggle("live", Boolean(status.browserBuild));
    sandboxEl.textContent = status.browserBuild ? "Chromium Sandbox Armed" : "Chromium Sandbox Standby";

    if (showcaseBtn) {
      showcaseBtn.innerHTML = showcaseActive
        ? `<span class="hud-play-icon" aria-hidden="true">■</span> Stop preview`
        : `<span class="hud-play-icon" aria-hidden="true">▶</span> Preview live flow`;
      showcaseBtn.classList.toggle("active", showcaseActive);
    }
    if (motionBtn) {
      motionBtn.textContent = paused ? "Resume motion" : "Pause motion";
    }

    // Update caption bar
    if (showcaseActive) {
      const s = SHOWCASE_STEPS[showcaseIndex];
      stepTagEl.textContent = `${s.label.toUpperCase()} (${showcaseIndex + 1}/6)`;
      detailEl.textContent = s.detail;
      clockEl.textContent = "Interactive showcase · SQLite untouched";
    } else if (active) {
      stepTagEl.textContent = active.label;
      detailEl.textContent = active.detail;
      clockEl.textContent = "Live job telemetry";
    } else {
      stepTagEl.textContent = onlineCount === 3 ? "ALL 3 AGENTS ARMED & READY" : "FACTORY STANDBY";
      detailEl.textContent =
        onlineCount === 3
          ? "Codex, Claude (+ Chromium sandbox), and Neon are connected over local SSE."
          : `${onlineCount} of 3 agents online. Submit an idea below or inspect Agents.`;
      clockEl.textContent = "Zero-latency local dispatch";
    }

    // Update node visual states
    for (const [id, el] of Object.entries(nodes)) {
      const stateEl = el.querySelector("[data-node-state]");
      const isAgent = ["chatgpt", "claude", "neon"].includes(id);
      const agentInfo = isAgent ? status.agents?.[id] : null;
      const isOnline = isAgent ? Boolean(agentInfo?.online) : true;
      const isBusy = isAgent ? Boolean(agentInfo?.busy) : false;

      let signal = "";
      if (active && (active.from === id || active.to === id)) {
        signal = active.tone;
      } else if (isBusy) {
        signal = "copper";
      }

      el.dataset.signal = signal;
      el.dataset.online = String(isOnline);

      if (showcaseActive && active && active.to === id) {
        stateEl.textContent = "Receiving";
      } else if (showcaseActive && active && active.from === id) {
        stateEl.textContent = "Dispatching";
      } else if (isBusy) {
        stateEl.textContent = "Executing";
      } else if (isAgent) {
        stateEl.textContent = isOnline ? "Online" : "Offline";
      } else if (id === "abdullah") {
        stateEl.textContent = active?.to === "abdullah" ? "Decision gate" : "Command";
      } else {
        stateEl.textContent = active?.to === "output" ? "Verified" : "Evidence gate";
      }
    }
  }

  function draw(now) {
    if (!board.isConnected) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const status = latestState.agentStatus || { roles: [] };
    const onlineSet = new Set(status.roles || []);
    const active = getActiveSignal();
    const tSec = (now - startTime) / 1000;

    // 1. Draw base architectural network rails
    const basePairs = [
      ["abdullah->chatgpt", onlineSet.has("chatgpt")],
      ["abdullah->claude", onlineSet.has("claude")],
      ["abdullah->neon", onlineSet.has("neon")],
      ["chatgpt->output", onlineSet.has("chatgpt")],
      ["claude->output", onlineSet.has("claude")],
      ["neon->output", onlineSet.has("neon")]
    ];

    for (const [key, isOnline] of basePairs) {
      const c = curves[key];
      if (!c) continue;
      ctx.beginPath();
      ctx.moveTo(...c[0]);
      ctx.bezierCurveTo(...c[1], ...c[2], ...c[3]);
      ctx.strokeStyle = isOnline ? "rgba(145, 208, 206, 0.24)" : "rgba(250, 246, 239, 0.08)";
      ctx.lineWidth = isOnline ? 1.5 : 1;
      ctx.stroke();

      // Subtle idle-alive heartbeat pulse for every online agent when nothing else dominates
      if (!paused && isOnline && !active && key.startsWith("abdullah->")) {
        const offset = key.endsWith("chatgpt") ? 0 : key.endsWith("claude") ? 0.33 : 0.66;
        const p = (tSec * 0.24 + offset) % 1;
        const [px, py] = bezierPoint(c, p);
        const alpha = Math.sin(p * Math.PI) * 0.65;
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(126, 212, 214, ${alpha.toFixed(3)})`;
        ctx.fill();
      }
    }

    // 2. Draw highlighted active flow packet with luminous trail
    if (active && curves[active.key]) {
      const c = curves[active.key];
      const strokeColor = active.tone === "teal" ? "#6AD6D9" : "#E3A57A";
      const glowColor = active.tone === "teal" ? "rgba(77, 198, 201, 0.45)" : "rgba(208, 138, 90, 0.45)";

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(...c[0]);
      ctx.bezierCurveTo(...c[1], ...c[2], ...c[3]);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.8;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.restore();

      // Arrowhead at destination
      const near = bezierPoint(c, 0.92);
      const end = c[3];
      const angle = Math.atan2(end[1] - near[1], end[0] - near[0]);
      ctx.beginPath();
      ctx.moveTo(end[0], end[1]);
      ctx.lineTo(end[0] - 9 * Math.cos(angle - 0.42), end[1] - 9 * Math.sin(angle - 0.42));
      ctx.lineTo(end[0] - 9 * Math.cos(angle + 0.42), end[1] - 9 * Math.sin(angle + 0.42));
      ctx.closePath();
      ctx.fillStyle = strokeColor;
      ctx.fill();

      // Animated traveling signal comet
      const head = paused ? 0.55 : (tSec * 0.52) % 1;
      for (let i = 4; i >= 0; i--) {
        const at = head - i * 0.032;
        if (at < 0) continue;
        const [px, py] = bezierPoint(c, at);
        ctx.beginPath();
        ctx.arc(px, py, i === 0 ? 5.5 : 3.5 - i * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = strokeColor;
        ctx.globalAlpha = 1 - i * 0.19;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    if (!paused) {
      frame = requestAnimationFrame(draw);
    }
  }

  function startLoop() {
    cancelAnimationFrame(frame);
    if (!paused) {
      frame = requestAnimationFrame(draw);
    } else {
      draw(performance.now());
    }
  }

  function stopShowcase() {
    if (!showcaseActive) return;
    showcaseActive = false;
    clearInterval(showcaseTimer);
    showcaseTimer = null;
    syncDom();
    onShowcaseChange?.(null);
    startLoop();
  }

  function startShowcase() {
    showcaseActive = true;
    showcaseIndex = 0;
    paused = false;
    syncDom();
    onShowcaseChange?.(SHOWCASE_STEPS[0]);
    startLoop();
    clearInterval(showcaseTimer);
    showcaseTimer = setInterval(() => {
      showcaseIndex = (showcaseIndex + 1) % SHOWCASE_STEPS.length;
      syncDom();
      onShowcaseChange?.(SHOWCASE_STEPS[showcaseIndex]);
    }, 2400);
  }

  showcaseBtn?.addEventListener("click", () => {
    if (showcaseActive) stopShowcase();
    else startShowcase();
  });

  motionBtn?.addEventListener("click", () => {
    paused = !paused;
    syncDom();
    startLoop();
  });

  const resize = new ResizeObserver(() => {
    computeCurves();
    draw(performance.now());
  });
  resize.observe(board);

  computeCurves();
  syncDom();
  startLoop();

  return {
    update(nextState) {
      latestState = { ...latestState, ...nextState };
      if (Array.isArray(nextState.liveLogs) && nextState.liveLogs.length >= liveLogs.length) {
        liveLogs = [...nextState.liveLogs];
      }
      if (latestState.activeJob && showcaseActive) stopShowcase();
      syncDom();
      renderLogs();
      if (paused) draw(performance.now());
    },
    appendLog(entry) {
      if (!entry) return;
      if (latestState.activeJob && entry.jobId && entry.jobId !== latestState.activeJob.job_id) return;
      liveLogs.push(entry);
      if (liveLogs.length > 60) liveLogs.shift();
      renderLogs();
    },
    isShowcaseActive: () => showcaseActive,
    stopShowcase,
    destroy() {
      clearInterval(showcaseTimer);
      clearInterval(elapsedTimer);
      cancelAnimationFrame(frame);
      resize.disconnect();
    }
  };
}
