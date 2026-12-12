/**
 * Derives the live 5-actor handoff state and formats returned agent receipts.
 */

const HANDOFF_ROUTES = {
  chatgpt: { name: "Codex · ChatGPT", send: 0, reply: 1 },
  neon: { name: "Neon", send: 2, reply: 7 },
  claude: { name: "Claude", send: 8, reply: 9 }
};

export const STATION_NAMES = {
  analyse: "Business case",
  architect: "Operating design",
  review: "Specialist review",
  handoff: "Engineering handoff",
  browser: "App build & browser checks",
  workspace: "3-Agent Git workspace build & tests"
};

const JOB_STOPS = {
  direction: ["abdullah", "Abdullah", "Your direction is needed", "Review the recommendation and record how this idea should proceed."],
  plan: ["abdullah", "Abdullah", "Delivery plan decision", "Review the proposed scope and acceptance example before authorizing work."],
  build: ["owners", "Delivery owner", "Build & verify", "Record the actual artifact and the observed result of the agreed test."],
  verified: ["owners", "Business acceptance owner", "Business acceptance required", "Accept the tested revision or return the work for changes."],
  accepted: ["owners", "Release authority", "Release decision required", "Authorize the exact accepted revision and target before release."],
  authorized: ["owners", "Release executor", "Authorized for release", "Record the actual deployment of the authorized revision."],
  released: ["owners", "Live verification owner", "Live evidence required", "Run the agreed case in the released environment and record what happened."],
  proved: ["owners", "Operational owner", "Operational handover required", "Record who takes over, the follow-up measure and the recovery path."],
  closed: ["owners", "Operational owner", "Delivered with evidence", "The live check and operational handover are recorded."],
  build_done: ["owners", "Business acceptance owner", "Test scope delivered", "The business accepted the tested result. This job ended at the agreed scope."],
  advice_closed: ["abdullah", "Abdullah", "Decision recorded", "The advice was closed without a delivery assignment."],
  parked: ["abdullah", "Abdullah", "Parked", "The job is paused until the decision is reopened."],
  redirected: ["abdullah", "Abdullah", "Redirected", "The latest decision records where the work goes next."]
};

export function jobHandoffState(job, onlineRoles = [], browserOnline = false) {
  const flow = job.workflow;
  const stage = flow?.state ?? job.state;
  const work = job.work ?? [];
  const station =
    stage === "build"
      ? flow?.mode === "webapp"
        ? "browser"
        : flow?.mode === "workspace"
          ? "workspace"
          : "handoff"
      : stage;
  const latest = work.findLast((item) => item.factory_station === station);
  const expectedRole = { analyse: "chatgpt", architect: "chatgpt", review: "claude", browser: "claude", workspace: "claude" }[station];

  const receipts = work
    .filter((item) => item.result && ["completed", "failed"].includes(item.status))
    .sort((a, b) => (b.finished ?? b.created) - (a.finished ?? a.created) || b.id.localeCompare(a.id));
  const latestReceipt = receipts[0] ?? null;

  let [actor, name, status, detail] = JOB_STOPS[stage] ?? [
    "abdullah",
    "Workspace owner",
    "Job recorded",
    "Open the job record for details."
  ];

  if (flow?.mode === "webapp" && stage === "build_done") {
    status = "Private artifact delivered";
    detail = "The business accepted the tested app. Open the delivered artifact from this job.";
  }

  let transit = null;
  if (job.current_revision !== job.revision) {
    [actor, name, status, detail] = ["abdullah", "Abdullah", "Brief revised", "Submit the revised brief for a fresh run."];
  } else if (latest && HANDOFF_ROUTES[latest.role] && ["running", "queued", "interrupted", "failed"].includes(latest.status)) {
    const route = HANDOFF_ROUTES[latest.role];
    actor = latest.role;
    name = route.name;
    if (latest.status === "running") {
      status = "In progress";
      detail = `${STATION_NAMES[station] ?? "Assignment"} is running with ${name}.`;
      transit = { id: `${latest.id}:claim`, path: route.send };
    } else if (latest.status === "queued") {
      const ready = station === "browser" ? browserOnline : onlineRoles.includes(latest.role);
      status = ready ? "Queued" : "Waiting for agent";
      detail = ready ? `Queued for ${name}.` : `Waiting for ${name} to connect.`;
    } else {
      actor = "abdullah";
      name = "Workspace owner";
      status = latest.status === "failed" ? "Needs attention" : "Assignment interrupted";
      detail = "Review the receipt below and retry when the agent is ready.";
    }
  } else if (expectedRole && !latest) {
    actor = expectedRole;
    name = HANDOFF_ROUTES[expectedRole].name;
    status = "Awaiting assignment";
    detail = "Waiting for orchestrator dispatch.";
  } else if (stage === "build" && flow?.plan?.owner) {
    name = flow.plan.owner;
  } else if (stage === "authorized" && flow?.authority?.actor) {
    detail = `Authorized by ${flow.authority.actor} for ${flow.authority.target}. Record the actual deployment.`;
  } else if (stage === "closed" && flow?.operation?.owner) {
    name = flow.operation.owner;
  }

  return { stage, actor, name, status, detail, transit, latestReceipt, receipts };
}

export function receiptRoute(receipt) {
  return receipt?.status === "completed" ? HANDOFF_ROUTES[receipt.role]?.reply ?? null : null;
}

export function receiptTitle(receipt) {
  const role = HANDOFF_ROUTES[receipt.role]?.name ?? receipt.role;
  const station = STATION_NAMES[receipt.factory_station] ?? "Assignment";
  return `${role} · ${station}${receipt.status === "failed" ? " · failed" : ""}`;
}

export function receiptOutput(receipt) {
  let result = receipt?.result || "";
  if (receipt?.factory_station === "architect" && receipt.status === "completed") {
    try {
      const proposal = JSON.parse(result.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, ""));
      result = [proposal.design, proposal.delivery].filter(Boolean).join("\n\n") || result;
    } catch {
      /* keep raw result */
    }
  }
  return result;
}
