/**
 * AAR OS v2 — 6-Stage Governed Workflow State Machine
 * Shared by both the Node server and the browser UI.
 */

export const aarLabels = {
  analyse: "Business case in progress",
  direction: "Decision required",
  architect: "Design in progress",
  plan: "Review the delivery plan",
  review: "Claude review in progress",
  build: "Build & verify",
  verified: "Business acceptance required",
  accepted: "Release decision required",
  authorized: "Ready to release",
  released: "Live check required",
  proved: "Operational handover required",
  closed: "Closed with evidence",
  advice_closed: "Decision recorded",
  parked: "Parked",
  redirected: "Redirected",
  build_done: "Build accepted"
};

export const aarPositions = {
  analyse: 0,
  direction: 1,
  architect: 2,
  plan: 3,
  review: 3,
  build: 4,
  verified: 4,
  accepted: 5,
  authorized: 5,
  released: 5,
  proved: 5,
  closed: 5,
  advice_closed: 1,
  parked: 1,
  redirected: 1,
  build_done: 4
};

export const aarTerminal = ["closed", "advice_closed", "parked", "redirected", "build_done"];

export const aarStages = [
  { index: 0, phase: "Analyse", name: "Business case", verb: "Observe the work", description: "Intake, research, listening and evidence inspection. Start with a real transaction and the people doing it." },
  { index: 1, phase: "Analyse", name: "Executive direction", verb: "Choose the outcome", description: "Decide what to build, delay, redirect or backlog. Give the owner one decision supported by a representative case." },
  { index: 2, phase: "Architect", name: "Operating design", verb: "Design the workflow", description: "Map and validate the journey, design the solution, and walk through the main path and exception." },
  { index: 3, phase: "Architect", name: "Delivery plan", verb: "Agree how to deliver", description: "Define the requirements, dependencies, acceptance cases and the lead responsible for delivery." },
  { index: 4, phase: "Realise", name: "Build & verify", verb: "Make and test it", description: "Build the agreed workflow, review the result and execute its acceptance checks against a known version." },
  { index: 5, phase: "Realise", name: "Go live & prove", verb: "Release and observe", description: "Authorize the release, prove a representative case in live use and carry forward what the team learned." }
];

export function aarPrototypeContext(flow) {
  return !flow ? "legacy" : flow.release ? "release:" + flow.release.at : "preview";
}

export function aarText(input, label, limit = 1000) {
  if (typeof input !== "string" || !input.trim() || input.trim().length > limit) {
    throw new Error(`${label} is required and must be ${limit} characters or fewer.`);
  }
  return input.trim();
}

export function aarBusinessCase(input) {
  const rows = (value, minimum, maximum, fields) => {
    if (!Array.isArray(value) || value.length < minimum || value.length > maximum) {
      throw new Error("Incomplete business case.");
    }
    return value.map((row) =>
      Object.fromEntries(fields.map((field) => [field, aarText(row?.[field], field, 360)]))
    );
  };
  return {
    outcome: aarText(input?.outcome, "Business outcome", 600),
    evidence: aarText(input?.evidence, "Evidence and assumptions", 900),
    recommendation: aarText(input?.recommendation, "Recommendation", 600),
    tradeoff: aarText(input?.tradeoff, "Tradeoff and deciding evidence", 600),
    decision: aarText(input?.decision, "Decision requested", 420),
    scope: aarText(input?.scope, "Delivery scope", 700),
    limits: aarText(input?.limits, "Scope limits", 520),
    success: aarText(input?.success, "Success measure", 450),
    journey: rows(input?.journey, 2, 7, ["stage", "owner", "input", "handoff", "exception"]),
    requirements: rows(input?.requirements, 2, 7, ["rule", "expected"])
  };
}

export function aarStart(input, now = Date.now()) {
  if (!["decide", "deliver"].includes(input.entry)) {
    throw new Error("Choose how this idea enters the factory.");
  }
  if (
    !["advice", "project", "prototype", "webapp", "workspace"].includes(input.mode) ||
    (["advice", "webapp"].includes(input.mode) && input.entry !== "decide")
  ) {
    throw new Error("Choose the outcome you need.");
  }
  const agreed = input.entry === "deliver";
  const start = agreed ? (input.mode === "prototype" ? "architect" : "build") : "analyse";
  const flow = { version: 2, entry: input.entry, mode: input.mode, state: start, events: [] };
  if (agreed) {
    flow.plan = {
      scope: aarText(input.scope, "Agreed scope"),
      acceptance: aarText(input.acceptance, "Acceptance example"),
      target: aarText(input.target, "Authorized work environment", 110),
      owner: aarText(input.owner, "Delivery owner", 110)
    };
  }
  flow.events.push({
    action: "intake",
    state: start,
    actor: "Request owner",
    at: now,
    summary: agreed
      ? "Agreed delivery entered with scope and an acceptance case"
      : "Decision or new idea entered for analysis"
  });
  return flow;
}

export function aarAdvance(flow, action, input = {}, now = Date.now()) {
  if (!flow || flow.version !== 2) {
    throw new Error("This run uses an unsupported workflow version.");
  }
  const next = structuredClone(flow);
  const { state } = flow;
  let event;

  const actor = (label) => aarText(input.actor, label, 110);
  const note = (label) => aarText(input.note, label, 1600);
  const requireState = (...permitted) => {
    if (!permitted.includes(state)) {
      throw new Error("This action belongs to another stage. Refresh the run.");
    }
  };
  const record = (newState, person, summary) => {
    next.state = newState;
    event = { action, state: newState, at: now, actor: person, summary };
  };

  switch (action) {
    case "analysisReady":
      requireState("analyse");
      if (input.analysis) next.analysis = input.analysis;
      record("direction", "Codex · ChatGPT", "Business case and recommendation returned");
      break;

    case "direction": {
      requireState("direction");
      const choices = {
        proceed: "architect",
        delay: "parked",
        backlog: "parked",
        redirect: "redirected",
        conclude: "advice_closed"
      };
      const destination = choices[input.choice];
      if (!destination || (flow.mode === "advice" && input.choice === "proceed")) {
        throw new Error("Choose the disposition for this decision.");
      }
      next.direction = {
        choice: input.choice,
        note: note("Decision and reason"),
        actor: actor("Decision owner")
      };
      const labels = {
        proceed: "Direction recorded. Proceed to design",
        delay: "Delayed pending a dependency",
        backlog: "Moved to the backlog",
        redirect: "Redirected to the appropriate owner",
        conclude: "Decision recorded. Advice closed"
      };
      record(destination, next.direction.actor, labels[input.choice]);
      break;
    }

    case "resume":
      requireState("parked");
      record("direction", actor("Decision owner"), "Reopened for a decision · " + note("What changed"));
      break;

    case "designReady":
      requireState("architect");
      record("plan", aarText(input.role, "Design contributor", 40), "Draft design and delivery plan returned");
      break;

    case "requestReview":
      requireState("plan");
      next.reviewAsked = note("Specialist assignment");
      record("review", actor("Request owner"), "Claude asked to review a specific question");
      break;

    case "reviewReady":
      requireState("review");
      record("plan", "Claude", "Specialist findings returned to the delivery record");
      break;

    case "skipReview":
      requireState("review");
      record("plan", actor("Decision owner"), "Continued without the optional specialist · " + note("Reason"));
      break;

    case "plan":
      requireState("plan");
      next.plan = {
        scope: aarText(input.scope, "Delivery scope"),
        acceptance: aarText(input.acceptance, "Acceptance example"),
        target:
          flow.mode === "webapp"
            ? "Private AAROS browser preview"
            : flow.mode === "workspace"
              ? "Isolated local Git workspace (Node 24 + SQLite)"
              : aarText(input.target, "Authorized work environment", 110),
        owner:
          flow.mode === "webapp"
            ? "Claude"
            : flow.mode === "workspace"
              ? "3-Agent Factory (Neon · Claude · Codex)"
              : aarText(input.owner, "Delivery owner", 110)
      };
      record("build", actor("Plan owner"), "Authorized delivery scope and agreed acceptance example");
      break;

    case "handoff":
      requireState("build");
      if (flow.mode !== "project") {
        throw new Error("Engineering handoff is for software delivery records.");
      }
      record("build", actor("Request owner"), "Neon asked for a delivery handoff within the agreed scope");
      break;

    case "verify":
      requireState("build");
      next.check = {
        actor: actor("Who ran the check"),
        revision: aarText(input.revision, "Tested revision", 130),
        environment: aarText(input.environment, "Test environment", 110),
        expected: flow.plan.acceptance,
        observed: aarText(input.observed, "Observed result", 1300),
        ref: aarText(input.ref, "Artifact or evidence reference", 700)
      };
      record("verified", next.check.actor, "Agreed acceptance example verified");
      break;

    case "browserReady":
      requireState("build");
      if (flow.mode !== "webapp") {
        throw new Error("This job does not use browser delivery.");
      }
      next.artifact = input.artifact;
      next.check = {
        actor: "Claude Code · isolated Chromium",
        revision: input.artifact.sha256,
        environment: flow.plan.target,
        expected: flow.plan.acceptance,
        observed: input.artifact.checks.join("\n"),
        ref: "artifact:" + input.artifact.run
      };
      record("verified", "Claude", "Working browser app returned with passing browser checks");
      break;

    case "workspaceReady":
      requireState("build");
      if (flow.mode !== "workspace") {
        throw new Error("This job does not use workspace delivery.");
      }
      next.workspace = input.workspace;
      next.check = {
        actor: "3-Agent Factory · Git + node --test + Codex Audit",
        revision: input.workspace.commit,
        environment: flow.plan.target,
        expected: flow.plan.acceptance,
        observed: `${input.workspace.files.length} files committed (${input.workspace.commit.slice(0, 8)}). Tests passed (${input.workspace.testSummary}).`,
        ref: "workspace:" + input.workspace.run
      };
      record("verified", "3-Agent Factory", "Full-stack Git workspace built, tested, and independently audited");
      break;

    case "accept": {
      requireState("verified");
      next.business = {
        actor: actor("Business acceptance owner"),
        note: note("Acceptance decision"),
        revision: flow.check.revision
      };
      const privateDelivery = flow.mode === "webapp" || input.testOnly === true;
      record(
        privateDelivery ? "build_done" : "accepted",
        next.business.actor,
        flow.mode === "webapp"
          ? "Business accepted the artifact for private delivery"
          : privateDelivery
            ? "Business accepted the result. Delivery scope ended here"
            : "Business accepted the tested revision"
      );
      break;
    }

    case "authorize":
      requireState("accepted");
      next.authority = {
        actor: actor("Release authority"),
        note: note("Release authorization"),
        revision: flow.check.revision,
        target: aarText(input.target, "Release target", 110)
      };
      record("authorized", next.authority.actor, "Release authorized for " + next.authority.target);
      break;

    case "release":
      requireState("authorized");
      next.release = {
        actor: actor("Release executor"),
        ref: aarText(input.ref, "Deployment or release reference", 700),
        revision: flow.authority.revision,
        target: flow.authority.target,
        at: now
      };
      record("released", next.release.actor, "Deployment recorded in " + next.release.target);
      break;

    case "prove":
      requireState("released");
      next.live = {
        actor: actor("Who ran the live check"),
        observed: aarText(input.observed, "Observed live behavior", 1300),
        ref: aarText(input.ref, "Live evidence reference", 700),
        expected: flow.plan.acceptance,
        at: now
      };
      record("proved", next.live.actor, "Representative live workflow checked");
      break;

    case "close":
      requireState("proved");
      next.operation = {
        owner: aarText(input.owner, "Operational owner", 110),
        measure: aarText(input.measure, "Measure and follow-up", 1000),
        recovery: aarText(input.recovery, "Recovery or escalation path", 1000)
      };
      record("closed", actor("Handover owner"), "Operational handover recorded");
      break;

    case "reopen":
      requireState("verified", "accepted", "authorized", "released", "proved", "closed", "build_done");
      delete next.check;
      delete next.artifact;
      delete next.workspace;
      delete next.business;
      delete next.authority;
      delete next.release;
      delete next.live;
      delete next.operation;
      record("build", actor("Accountable owner"), "Returned to delivery · " + note("Failed example or change needed"));
      break;

    default:
      throw new Error("Unknown workflow action.");
  }

  const detailKeys = {
    direction: "direction",
    plan: "plan",
    verify: "check",
    browserReady: "check",
    workspaceReady: "check",
    accept: "business",
    authorize: "authority",
    release: "release",
    prove: "live",
    close: "operation"
  };
  if (detailKeys[action]) event.detail = next[detailKeys[action]];
  next.events.push(event);
  return next;
}

export function aarStageStatus(flow, station) {
  const state = flow.state;
  const active = aarPositions[state];
  if (station === active && !aarTerminal.includes(state)) return "Current";
  if (station === 0) {
    return flow.events.some((event) => event.action === "analysisReady")
      ? "Complete"
      : flow.entry === "deliver"
        ? "Already agreed"
        : "Pending";
  }
  if (station === 1) {
    return flow.direction ? "Decision recorded" : flow.entry === "deliver" ? "Already agreed" : "Pending";
  }
  if (station === 2) {
    return flow.events.some((event) => event.action === "designReady")
      ? "Complete"
      : flow.entry === "deliver" && flow.mode === "project"
        ? "Existing design"
        : "Pending";
  }
  if (station === 3) return flow.plan ? "Authorized scope" : "Pending";
  if (station === 4) return flow.business ? "Accepted" : flow.check ? "Verified" : "Pending";
  return state === "closed"
    ? "Handed over"
    : state === "build_done"
      ? "Out of scope"
      : flow.live
        ? "Observed live"
        : "Pending";
}
