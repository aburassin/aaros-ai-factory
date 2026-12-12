/**
 * Interactive 5-actor handoff canvas (Abdullah, Codex/ChatGPT, Neon, Claude, Accountable Owners).
 * Works both in Live Job mode and in Method Tour mode.
 */

const ACTORS = {
  abdullah: ["Abdullah", "Executive direction"],
  chatgpt: ["Codex · ChatGPT", "Analysis & design"],
  neon: ["Neon", "Engineering delivery"],
  claude: ["Claude", "Review & browser build"],
  owners: ["Accountable owners", "Acceptance · Release authority"]
};

const PATHS = [
  ["abdullah", "chatgpt", "Decision or idea to think through", "copper"],
  ["chatgpt", "abdullah", "Business case, recommendation & design", "copper"],
  ["abdullah", "neon", "Agreed scope & acceptance case", "teal"],
  ["neon", "claude", "Targeted design or review request", "copper"],
  ["claude", "neon", "Specialist findings returned", "copper"],
  ["neon", "owners", "Working result & verification evidence", "teal"],
  ["owners", "neon", "Acceptance or requested changes", "teal"],
  ["neon", "abdullah", "Engineering handoff returned", "teal"],
  ["abdullah", "claude", "Specialist review or approved browser build", "copper"],
  ["claude", "abdullah", "Findings or Chromium-verified artifact returned", "copper"]
];

const TOURS = {
  all: [0, 1, 2, 3, 4, 5, 6],
  decision: [0, 1],
  delivery: [2, 5, 6],
  review: [8, 9]
};

const COLORS = { copper: "#E0A17B", teal: "#91D0CE" };

function actorCards(browserBuild = false) {
  return Object.entries(ACTORS)
    .map(
      ([id, [name, role]]) =>
        `<div class="handoff-actor" data-actor="${id}"><strong>${name}</strong><small>${
          browserBuild && id === "claude" ? "Build & Chromium checks" : role
        }</small></div>`
    )
    .join("");
}

export function jobHandoffMarkup(browserBuild = false) {
  return `
    <section class="panel handoff-panel job-handoffs" aria-label="Live handoffs">
      <div class="handoff-head">
        <div>
          <span class="eyebrow">LIVE HANDOFFS</span>
          <h2>Team flow</h2>
          <p class="handoff-holder" data-job-holder role="status"></p>
          <p data-job-stop></p>
        </div>
        <div class="header-tools">
          <a class="btn teal small" data-job-artifact hidden>Open tested app</a>
          <button type="button" class="btn small" data-job-jump>Open current step</button>
        </div>
      </div>
      <div class="handoff-board">
        <canvas aria-hidden="true"></canvas>
        ${actorCards(browserBuild)}
      </div>
      <div class="handoff-return" data-job-return hidden>
        <div class="handoff-return-bar">
          <label>Returned work
            <select data-job-receipt></select>
          </label>
          <button type="button" class="btn small" data-job-replay>Replay return</button>
        </div>
        <p class="return-excerpt" data-job-excerpt></p>
        <details>
          <summary>Read full receipt</summary>
          <div class="return-full" data-job-output></div>
        </details>
      </div>
      <p class="return-excerpt" data-job-evidence hidden></p>
    </section>
  `;
}

export function methodHandoffMarkup() {
  return `
    <section class="panel handoff-panel method-handoffs">
      <div class="handoff-head">
        <div>
          <span class="eyebrow">AAR OS v2 FLOW</span>
          <h2>How work moves across the 3-agent team</h2>
          <p>Walk through the governed routes and receipts between Abdullah, Codex, Claude, Neon and accountable owners.</p>
        </div>
        <button type="button" class="btn small" data-motion>Pause animation</button>
      </div>
      <div class="action-bar" role="group" aria-label="Choose a handoff tour">
        ${Object.entries({
          all: "All handoffs",
          decision: "Think it through (Codex)",
          delivery: "Deliver agreed work (Neon)",
          review: "Build or review (Claude)"
        })
          .map(
            ([id, label]) =>
              `<button type="button" class="btn small" data-tour="${id}" aria-pressed="${id === "all"}">${label}</button>`
          )
          .join("")}
      </div>
      <div class="handoff-board tall">
        <canvas aria-hidden="true"></canvas>
        ${actorCards(true)}
      </div>
      <div class="handoff-return-bar">
        <div>
          <span class="eyebrow" data-endpoints></span>
          <div class="text-bold-navy" data-transfer></div>
        </div>
        <button type="button" class="btn small" data-next-handoff>Next handoff →</button>
      </div>
    </section>
  `;
}

export function animateHandoffs(panel, { live = false } = {}) {
  const canvas = panel.querySelector("canvas");
  const board = panel.querySelector(".handoff-board");
  const context = canvas.getContext("2d");
  const cards = Object.fromEntries([...panel.querySelectorAll("[data-actor]")].map((c) => [c.dataset.actor, c]));
  const caption = panel.querySelector("[data-transfer]");
  const endpoints = panel.querySelector("[data-endpoints]");
  const motionBtn = panel.querySelector("[data-motion]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  let running = !live && !reduced.matches;
  let tour = "all";
  let index = 0;
  let elapsed = 0;
  let last = 0;
  let frame = 0;
  let geometry = [];
  let livePath = null;
  let liveEvent = null;
  let holder = null;
  let livePaused = false;
  let width = 0;
  let height = 0;
  let scale = 1;
  const duration = 2600;

  function place() {
    const base = board.getBoundingClientRect();
    width = base.width;
    height = base.height;
    scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const sides = {};
    for (const [id, node] of Object.entries(cards)) {
      const r = node.getBoundingClientRect();
      sides[id] = { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
    }
    const edge = (id, side, at) => {
      const { x, y, w, h } = sides[id];
      if (side === "top" || side === "bottom") return [x + w * at, y + (side === "bottom" ? h : 0)];
      return [x + (side === "right" ? w : 0), y + h * at];
    };
    const betweenRows = (from, to, fromAt, toAt, bend) => {
      const a = edge(from, "bottom", fromAt);
      const b = edge(to, "top", toAt);
      const mid = a[1] + (b[1] - a[1]) * bend;
      return [a, [a[0], mid], [b[0], mid], b];
    };
    const across = (from, to, reversed) => {
      const a = edge(from, reversed ? "right" : "left", reversed ? 0.37 : 0.68);
      const b = edge(to, reversed ? "left" : "right", reversed ? 0.79 : 0.67);
      const span = Math.abs(a[0] - b[0]);
      return [a, [a[0] + span * (reversed ? 0.52 : -0.52), a[1]], [b[0] + span * (reversed ? -0.52 : 0.52), b[1]], b];
    };
    geometry = [
      betweenRows("abdullah", "chatgpt", 0.19, 0.53, 0.42),
      betweenRows("abdullah", "chatgpt", 0.39, 0.76, 0.62).reverse(),
      betweenRows("abdullah", "neon", 0.75, 0.49, 0.54),
      across("neon", "claude", false),
      across("claude", "neon", true),
      betweenRows("neon", "owners", 0.35, 0.36, 0.5),
      betweenRows("neon", "owners", 0.72, 0.72, 0.5).reverse(),
      betweenRows("abdullah", "neon", 0.89, 0.72, 0.64).reverse(),
      [edge("abdullah", "left", 0.38), [width * 0.03, height * 0.12], [width * 0.02, height * 0.82], edge("claude", "left", 0.43)],
      [edge("claude", "left", 0.62), [width * 0.05, height * 0.84], [width * 0.08, height * 0.16], edge("abdullah", "left", 0.66)]
    ];
    draw();
  }

  function point(curve, t) {
    const r = 1 - t;
    return [0, 1].map((i) => r * r * r * curve[0][i] + 3 * r * r * t * curve[1][i] + 3 * r * t * t * curve[2][i] + t * t * t * curve[3][i]);
  }

  function draw() {
    if (!context || !geometry.length) return;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    const active = live ? livePath : TOURS[tour][index];
    const drawPath = (curve, i) => {
      const on = i === active;
      const color = on ? COLORS[PATHS[i][3]] : "#4B6578";
      const [a, b, c, d] = curve;
      context.beginPath();
      context.moveTo(...a);
      context.bezierCurveTo(...b, ...c, ...d);
      context.strokeStyle = color;
      context.lineWidth = on ? 3 : 1.25;
      context.setLineDash(i === 3 || i === 4 ? [6, 6] : []);
      context.stroke();
      context.setLineDash([]);
      const earlier = point(curve, 0.93);
      const angle = Math.atan2(d[1] - earlier[1], d[0] - earlier[0]);
      context.beginPath();
      context.moveTo(...d);
      context.lineTo(d[0] - 10 * Math.cos(angle - 0.4), d[1] - 10 * Math.sin(angle - 0.4));
      context.lineTo(d[0] - 10 * Math.cos(angle + 0.4), d[1] - 10 * Math.sin(angle + 0.4));
      context.fillStyle = color;
      context.fill();
      if (!on) return;
      const travel = Math.min(0.97, elapsed / (duration - 350));
      for (let trail = 2; trail >= 0; trail--) {
        const at = travel - trail * 0.06;
        if (at < 0) continue;
        context.globalAlpha = 1 - trail * 0.25;
        context.beginPath();
        context.arc(...point(curve, at), trail ? 4 : 7, 0, Math.PI * 2);
        context.fillStyle = color;
        context.fill();
      }
      context.globalAlpha = 1;
    };
    geometry.forEach((curve, i) => {
      if (i !== active && (live || i < 7 || TOURS[tour].includes(i))) drawPath(curve, i);
    });
    if (geometry[active]) drawPath(geometry[active], active);
  }

  function updateLabels() {
    if (live) {
      for (const [id, card] of Object.entries(cards)) {
        card.dataset.signal = id === holder ? "teal" : "";
      }
      return;
    }
    const [from, to, description, tone] = PATHS[TOURS[tour][index]];
    if (endpoints) endpoints.textContent = `${ACTORS[from][0]} → ${ACTORS[to][0]}`;
    if (caption) caption.textContent = description;
    for (const [id, card] of Object.entries(cards)) {
      card.dataset.signal = id === from || id === to ? tone : "";
    }
    if (motionBtn) motionBtn.textContent = running ? "Pause animation" : "Play animation";
  }

  function tick(now) {
    if (!running || !panel.isConnected) return;
    if (last) elapsed += Math.min(now - last, 100);
    last = now;
    if (elapsed >= duration) {
      if (live) {
        running = false;
        livePath = null;
        draw();
        return;
      }
      elapsed = 0;
      index = (index + 1) % TOURS[tour].length;
      updateLabels();
    }
    draw();
    frame = requestAnimationFrame(tick);
  }

  function play() {
    cancelAnimationFrame(frame);
    last = 0;
    updateLabels();
    draw();
    if (running && context) frame = requestAnimationFrame(tick);
  }

  if (!live) {
    panel.addEventListener("click", (event) => {
      const btn = event.target.closest("button");
      if (!btn) return;
      if (btn.hasAttribute("data-motion")) {
        running = !running;
      } else if (btn.hasAttribute("data-next-handoff")) {
        index = (index + 1) % TOURS[tour].length;
        elapsed = running ? 0 : duration * 0.55;
      } else if (btn.dataset.tour) {
        tour = btn.dataset.tour;
        index = 0;
        elapsed = running ? 0 : duration * 0.55;
        for (const choice of panel.querySelectorAll("[data-tour]")) {
          choice.setAttribute("aria-pressed", String(choice === btn));
        }
      } else {
        return;
      }
      play();
    });
  }

  const resize = new ResizeObserver(place);
  resize.observe(board);
  play();

  const stop = () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
  };
  stop.show = ({ actor, path, id, paused }, replay = false) => {
    holder = actor;
    const changed = id !== liveEvent;
    if (changed || replay) {
      liveEvent = id;
      livePath = path;
      elapsed = 0;
    }
    if (changed || replay || paused !== livePaused) {
      if (paused || reduced.matches) {
        if (changed || replay) elapsed = duration * 0.5;
        running = false;
      } else {
        running = livePath !== null;
      }
      livePaused = paused;
      play();
    } else {
      updateLabels();
    }
  };
  return stop;
}
