/**
 * AAROS Standalone REST API Router
 * Full parity with AAROS AI Factory + Agent Control Room + Markdown Project Record export.
 */

import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  aarAdvance,
  aarPositions,
  aarPrototypeContext,
  aarStart
} from "../shared/workflow.js";
import { prototypeNext, prototypeSpec, prototypeValues, verifyPrototype } from "../shared/prototype.js";
import { ARTIFACTS_DIR, RUNNER_LEASE_MS } from "./runner.js";
import { ARTIFACT_CSP, HttpError, NO_CACHE_HEADERS, check, readJsonBody, strValue } from "./security.js";
import { readWorkspaceFile } from "./workspace-builder.js";

const ROLES = ["neon", "chatgpt", "claude"];
const PRIORITIES = ["Normal", "High", "Low"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AAR_RUNNER_ROLES = {
  analyse: "chatgpt",
  architect: "chatgpt",
  review: "claude",
  handoff: "neon",
  browser: "claude",
  workspace: "claude"
};
const JOB_FIELDS = {
  acceptance: 4000,
  evidence: 8000,
  decision: 4000,
  acceptance_owner: 180,
  accepted: 4000,
  release_owner: 180,
  authorized: 4000,
  live_proof: 8000
};

function sendJson(res, payload, status = 200) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...NO_CACHE_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function sendText(res, text, headers = {}, status = 200) {
  res.writeHead(status, {
    ...NO_CACHE_HEADERS,
    "Content-Length": Buffer.byteLength(text, "utf8"),
    ...headers
  });
  res.end(text, "utf8");
}

function computeExecutiveMetrics(workflow, work) {
  if (!workflow) return null;
  const events = workflow.events || [];
  // Count Abdullah/owner decision prompts per AAR OS v2 (intake + direction + plan + accept/authorize)
  const ownerActions = new Set(["intake", "direction", "plan", "accept", "authorize", "reopen"]);
  const abdullahPrompts = events.filter((e) => ownerActions.has(e.action)).length;
  const browserRuns = work.filter((w) => w.factory_station === "browser" || w.factory_station === "workspace");
  const verificationAttempts = browserRuns.length || events.filter((e) => e.action === "verify").length;
  const startAt = events[0]?.at ?? null;
  const verifiedEvent = [...events]
    .reverse()
    .find((e) => e.action === "browserReady" || e.action === "workspaceReady" || e.action === "verify");
  const cycleTimeMs = startAt && verifiedEvent ? Math.max(0, verifiedEvent.at - startAt) : null;
  const checksPassed = workflow.artifact?.checks?.length ?? (workflow.workspace ? workflow.workspace.files?.length || 0 : 0);
  const screenshotsCount = workflow.artifact?.screenshots?.length ?? 0;
  return {
    abdullahPrompts,
    promptBudget: 3,
    verificationAttempts,
    cycleTimeMs,
    checksPassed,
    screenshotsCount
  };
}

function factorySnapshot(db, project, orchestrator = null, previews = null) {
  const { owner, ...job } = project;
  const now = Date.now();
  const work = db.all(
    `SELECT id, role, factory_station, created, lease_until - ? AS claimed, finished,
       CASE WHEN factory_station IN ('browser', 'workspace') AND status = 'completed' THEN json_extract(result, '$.summary') ELSE result END AS result,
       CASE WHEN status = 'running' AND lease_until < ? THEN 'interrupted' ELSE status END AS status
     FROM runs
     WHERE job_id = ? AND revision = ? AND factory_station IS NOT NULL
     ORDER BY created ASC, id ASC`,
    RUNNER_LEASE_MS,
    now,
    job.job_id,
    job.revision
  );
  const completedBuilds = db.all(
    `SELECT id, finished,
       json_extract(result, '$.title') AS title,
       json_extract(result, '$.sha256') AS sha256,
       json_extract(result, '$.checks') AS checks,
       json_extract(result, '$.screenshots') AS screenshots
     FROM runs
     WHERE job_id = ? AND revision = ? AND factory_station = 'browser' AND status = 'completed'
     ORDER BY finished DESC`,
    job.job_id,
    job.revision
  ).map((b) => ({
    run: b.id,
    finished: b.finished,
    title: b.title,
    sha256: b.sha256,
    checks: b.checks ? JSON.parse(b.checks) : [],
    screenshots: b.screenshots ? JSON.parse(b.screenshots) : []
  }));

  const workflow = job.workflow ? JSON.parse(job.workflow) : null;
  return {
    ...job,
    workflow,
    spec: job.spec ? JSON.parse(job.spec) : null,
    proof: job.proof ? JSON.parse(job.proof) : null,
    work,
    revisions: completedBuilds,
    metrics: computeExecutiveMetrics(workflow, work),
    liveLogs: orchestrator ? orchestrator.getJobLogs(job.job_id) : [],
    workspacePreview: previews ? previews.getStatus(job.job_id) : { running: false, url: null, port: null }
  };
}

function getFactoryProject(db, id, owner) {
  const project = db.get(
    `SELECT f.*, j.title, j.brief, j.priority, j.decision, j.acceptance, j.owner, j.revision AS current_revision
     FROM factory_projects f
     JOIN jobs j ON f.job_id = j.id
     WHERE f.job_id = ? AND j.owner = ? AND j.archived = 0`,
    id,
    owner
  );
  check(project, 404, "Factory job not found.");
  return project;
}

function getManualJob(db, id, owner) {
  const job = db.get("SELECT * FROM jobs WHERE id = ? AND owner = ? AND archived = 0", id, owner);
  check(job, 404, "Job not found.");
  const runs = db.all(
    `SELECT id, revision, role, ask,
       CASE WHEN status = 'running' AND lease_until < ? THEN 'interrupted' ELSE status END AS status,
       result, created, finished
     FROM runs
     WHERE job_id = ? AND factory_station IS NULL
     ORDER BY created DESC
     LIMIT 40`,
    Date.now(),
    id
  );
  return { job, runs };
}

function buildBrdMarkdown(project) {
  const flow = project.workflow && JSON.parse(project.workflow);
  const brief = flow?.analysis;
  check(brief, 404, "This job does not have a structured brief yet.");
  const sections = [
    ["Business outcome", brief.outcome],
    ["Evidence and assumptions", brief.evidence],
    ["Recommendation", brief.recommendation],
    ["Tradeoff", brief.tradeoff],
    ["Decision requested", brief.decision],
    ["Proposed scope", brief.scope],
    ["Scope limits", brief.limits],
    ["Success measure", brief.success]
  ];
  const content = [
    `# ${project.title}`,
    "Business requirements · Analyze return",
    ...sections.flatMap(([label, text]) => [`## ${label}`, text]),
    "## End-to-end journey",
    ...brief.journey.flatMap(({ stage, owner, input, handoff, exception }) => [
      `### ${stage} · ${owner}`,
      `Receives · ${input}`,
      `Hands off · ${handoff}`,
      `Exception · ${exception}`
    ]),
    "## Business requirements and acceptance",
    ...brief.requirements.flatMap(({ rule, expected }, index) => [
      `### BR-${index + 1}`,
      rule,
      `Expected · ${expected}`
    ])
  ];
  if (flow.direction) content.push("## Recorded direction", flow.direction.note);
  if (flow.plan) content.push("## Authorized delivery", flow.plan.scope, flow.plan.acceptance, flow.plan.target, flow.plan.owner);
  if (flow.check) content.push("## Tested result", flow.check.revision, flow.check.observed, flow.check.ref);
  return content.join("\n\n");
}

function buildProjectRecordMarkdown(project) {
  const flow = project.workflow ? JSON.parse(project.workflow) : null;
  const lines = [
    `# ${project.title}`,
    "",
    `- **Job ID:** \`${project.job_id}\``,
    `- **State:** ${project.state}`,
    `- **Priority:** ${project.priority}`,
    `- **Mode:** ${flow?.mode ?? "legacy"}`,
    `- **Revision:** v${project.revision}`,
    "",
    "## Original Brief",
    project.brief
  ];
  if (flow?.direction) {
    lines.push("", "## Executive Direction", `- **Decision:** ${flow.direction.choice}`, `- **Owner:** ${flow.direction.actor}`, `- **Note:** ${flow.direction.note}`);
  }
  if (flow?.plan) {
    lines.push("", "## Delivery Plan", `- **Owner:** ${flow.plan.owner}`, `- **Environment:** ${flow.plan.target}`, `- **Scope:** ${flow.plan.scope}`, `- **Acceptance Example:** ${flow.plan.acceptance}`);
  }
  if (flow?.check) {
    lines.push("", "## Verification Evidence", `- **Tester:** ${flow.check.actor}`, `- **Revision:** ${flow.check.revision}`, `- **Environment:** ${flow.check.environment}`, `- **Reference:** ${flow.check.ref}`, `- **Observed:** ${flow.check.observed}`);
  }
  if (flow?.business) {
    lines.push("", "## Business Acceptance", `- **Owner:** ${flow.business.actor}`, `- **Decision:** ${flow.business.note}`);
  }
  if (flow?.authority) {
    lines.push("", "## Release Authorization", `- **Authority:** ${flow.authority.actor}`, `- **Target:** ${flow.authority.target}`, `- **Note:** ${flow.authority.note}`);
  }
  if (flow?.release) {
    lines.push("", "## Actual Release", `- **Executor:** ${flow.release.actor}`, `- **Reference:** ${flow.release.ref}`);
  }
  if (flow?.live) {
    lines.push("", "## Live Proof", `- **Verifier:** ${flow.live.actor}`, `- **Observed:** ${flow.live.observed}`, `- **Reference:** ${flow.live.ref}`);
  }
  if (flow?.operation) {
    lines.push("", "## Operational Handover", `- **Owner:** ${flow.operation.owner}`, `- **Measure:** ${flow.operation.measure}`, `- **Recovery:** ${flow.operation.recovery}`);
  }
  if (flow?.events?.length) {
    lines.push("", "## Audit Trail");
    for (const ev of flow.events) {
      lines.push(`- ${new Date(ev.at).toISOString()} · **${ev.actor}** · ${ev.summary}`);
    }
  }
  return lines.join("\n");
}

function validateRecordEvidence(db, project, flow, input, afterRelease) {
  const ref = typeof input.ref === "string" ? input.ref.trim() : "";
  const id = ref.startsWith("record:") ? ref.slice(7) : "";
  check(UUID_RE.test(id), 422, "Choose an exercised prototype record as evidence. Open the prototype to select one.");
  const row = db.get(
    "SELECT * FROM prototype_records WHERE id = ? AND job_id = ? AND revision = ?",
    id,
    project.job_id,
    project.revision
  );
  check(row && row.state > 0, 422, "Move the selected record through the workflow before using it as evidence.");
  check(
    row.context === aarPrototypeContext(flow),
    422,
    afterRelease
      ? "Create and exercise a new record after release for the live check."
      : "Use a record from the prototype preview for verification."
  );
}

export function createApiHandler({ db, hub, orchestrator, previews = null, owner = "workspace-owner" }) {
  return async function handleApi(req, res, url) {
    const path = url.pathname;
    const method = req.method;
    const now = Date.now();

    // ─── Workspace Config API ─────────────────────────────────────────────────
    if (path === "/api/config" && method === "GET") {
      const ownerName = (process.env.AAROS_OWNER || "Director").trim().slice(0, 60);
      const workspaceLabel = (process.env.AAROS_WORKSPACE || "Standalone workspace").trim().slice(0, 60);
      const ownerInitials =
        ownerName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0].toUpperCase())
          .join("") || "DR";
      return sendJson(res, { ownerName, ownerInitials, workspaceLabel });
    }

    // ─── Agents Control Room API ──────────────────────────────────────────────
    if (path === "/api/agents" && method === "GET") {
      const queue = db.all(
        `SELECT r.id, r.job_id, j.title, r.role, r.factory_station, r.status, r.created, r.finished
         FROM runs r JOIN jobs j ON j.id = r.job_id
         WHERE j.archived = 0
         ORDER BY r.created DESC
         LIMIT 25`
      );
      return sendJson(res, { ...orchestrator.getPublicStatus(), recentRuns: queue });
    }

    if (path === "/api/agents/refresh" && method === "POST") {
      const status = await orchestrator.refreshHealth();
      orchestrator.trigger();
      return sendJson(res, status);
    }

    if (path === "/api/agents/toggle" && method === "POST") {
      const input = await readJsonBody(req);
      const status = orchestrator.setEnabled(Boolean(input.enabled));
      return sendJson(res, status);
    }

    if (path === "/api/agents/probe" && method === "POST") {
      const input = await readJsonBody(req);
      check(ROLES.includes(input.role), 400, "Select a valid agent role (chatgpt, claude, or neon).");
      const result = await orchestrator.probeRole(input.role);
      await orchestrator.refreshHealth();
      return sendJson(res, result);
    }

    // ─── Factory API ──────────────────────────────────────────────────────────
    if (path === "/api/factory" && method === "GET") {
      const jobs = db.all(
        `SELECT f.job_id, f.state, f.updated, j.title, j.priority, f.workflow <> '' AS governed,
                json_extract(f.workflow, '$.mode') AS mode
         FROM factory_projects f
         JOIN jobs j ON j.id = f.job_id
         WHERE j.owner = ? AND j.archived = 0
         ORDER BY f.updated DESC
         LIMIT 50`,
        owner
      );
      return sendJson(res, { jobs });
    }

    if (path === "/api/factory" && method === "POST") {
      const input = await readJsonBody(req);
      const id = input.id || randomUUID();
      check(UUID_RE.test(id), 400, "Invalid idea ID.");
      const brief = strValue(input.brief, 8000, "idea");
      const title = strValue(input.title ?? "", 170, "title") || brief.split(/[\n.!?]/)[0].slice(0, 72);
      const priority = input.priority ?? "Normal";
      check(brief && PRIORITIES.includes(priority), 400, "Enter an idea and select a priority.");

      const existing = db.get(
        `SELECT f.*, j.title, j.brief, j.priority, j.decision, j.acceptance, j.owner, j.revision AS current_revision
         FROM factory_projects f JOIN jobs j ON f.job_id = j.id
         WHERE f.job_id = ? AND j.owner = ? AND j.archived = 0`,
        id,
        owner
      );
      if (existing) return sendJson(res, factorySnapshot(db, existing));

      let flow;
      try {
        flow = aarStart({ ...input, entry: input.entry || "decide", mode: input.mode || "webapp" }, now);
      } catch (err) {
        throw new HttpError(422, err.message);
      }
      flow.events.at(-1).recordedBy = "Workspace owner";
      const stamp = JSON.stringify(flow);
      const lead = flow.entry === "deliver" && flow.mode === "project" ? "neon" : "chatgpt";
      const stage = aarPositions[flow.state];
      const online = orchestrator.status.roles;
      const station = flow.state === "build" ? (flow.mode === "workspace" ? "workspace" : "handoff") : flow.state;

      db.transaction(() => {
        db.run(
          `INSERT OR IGNORE INTO jobs(id, owner, title, brief, priority, route, stage, revision, updated, created)
           VALUES(?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          id, owner, title, brief, priority, lead, stage, now, now
        );
        db.run(
          `INSERT OR IGNORE INTO factory_projects(job_id, revision, state, planner, reviewer, updated, workflow)
           VALUES(?, 1, ?, 'chatgpt', 'claude', ?, ?)`,
          id, flow.state, now, stamp
        );
        if (station !== "handoff" || online.includes("neon")) {
          const role = AAR_RUNNER_ROLES[station];
          if (role) {
            db.run(
              `INSERT INTO runs(id, job_id, revision, role, ask, status, created, factory_station)
               VALUES(?, ?, 1, ?, '', 'queued', ?, ?)`,
              randomUUID(), id, role, now, station
            );
          }
        }
      });

      const snapshot = factorySnapshot(db, getFactoryProject(db, id, owner), orchestrator, previews);
      hub?.broadcast("job:created", { jobId: id, title });
      orchestrator.trigger();
      return sendJson(res, snapshot, 201);
    }

    const factoryMatch = path.match(/^\/api\/factory\/([\da-f-]{36})(?:\/([a-zA-Z]+))?$/i);
    if (factoryMatch) {
      const [, id, action] = factoryMatch;
      const project = getFactoryProject(db, id, owner);

      if (!action && method === "GET") {
        return sendJson(res, factorySnapshot(db, project, orchestrator, previews));
      }

      check(
        project.current_revision === project.revision,
        409,
        "The job brief has changed. Submit the revised idea as a new factory run."
      );

      if (action === "brief" && method === "GET") {
        const md = buildBrdMarkdown(project);
        return sendText(res, md, {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": "attachment; filename=aaros-business-requirements.md"
        });
      }

      if (action === "export" && method === "GET") {
        const md = buildProjectRecordMarkdown(project);
        return sendText(res, md, {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename=aaros-record-${id.slice(0, 8)}.md`
        });
      }

      if (action === "file" && method === "GET") {
        const relPath = url.searchParams.get("path") || "";
        let content;
        try {
          content = readWorkspaceFile(project.job_id, relPath);
        } catch (err) {
          throw new HttpError(400, err.message);
        }
        check(content !== null, 404, "Workspace file not found.");
        return sendJson(res, { path: relPath, content });
      }

      if (action === "diff" && method === "GET") {
        const flow = project.workflow && JSON.parse(project.workflow);
        const ws = flow?.workspace;
        check(ws, 404, "No tested workspace build exists yet.");
        const row = db.get(
          "SELECT result FROM runs WHERE id = ? AND job_id = ? AND revision = ? AND factory_station = 'workspace' AND status = 'completed'",
          ws.run,
          project.job_id,
          project.revision
        );
        check(row, 404, "Workspace build record not found.");
        const data = JSON.parse(row.result);
        return sendJson(res, {
          commit: data.commit,
          diffStat: data.diffStat,
          diff: data.diff,
          testSummary: data.testSummary,
          testLog: data.testLog,
          neonBlueprint: data.neonBlueprint,
          codexAudit: data.codexAudit
        });
      }

      if (action === "launch" && method === "POST") {
        check(previews, 503, "Preview manager unavailable.");
        const status = await previews.start(project.job_id);
        hub?.broadcast("job:updated", { jobId: project.job_id });
        return sendJson(res, status);
      }

      if (action === "stop" && method === "POST") {
        check(previews, 503, "Preview manager unavailable.");
        const status = previews.stop(project.job_id);
        hub?.broadcast("job:updated", { jobId: project.job_id });
        return sendJson(res, status);
      }

      if (action === "screenshot" && method === "GET") {
        const buildId = url.searchParams.get("build") || "";
        const idx = Number(url.searchParams.get("index"));
        check(UUID_RE.test(buildId) && Number.isInteger(idx) && idx >= 0 && idx < 10, 400, "Invalid screenshot reference.");
        const row = db.get(
          "SELECT id FROM runs WHERE id = ? AND job_id = ? AND revision = ? AND factory_station = 'browser' AND status = 'completed'",
          buildId,
          project.job_id,
          project.revision
        );
        check(row, 404, "Screenshot not found.");
        const imgPath = join(ARTIFACTS_DIR, buildId, `check-${idx}.jpg`);
        check(existsSync(imgPath), 404, "Screenshot file unavailable.");
        const buf = readFileSync(imgPath);
        res.writeHead(200, {
          ...NO_CACHE_HEADERS,
          "Content-Type": "image/jpeg",
          "Content-Length": buf.length
        });
        return res.end(buf);
      }

      if (action === "artifact" && method === "GET") {
        const flow = project.workflow && JSON.parse(project.workflow);
        const artifact = flow?.artifact;
        const requestedBuild = url.searchParams.get("build") || "";
        check(UUID_RE.test(requestedBuild), 400, "Invalid build reference.");
        const isCurrent = artifact && requestedBuild === artifact.run;
        // Allow viewing/downloading either current artifact or any prior completed revision source
        check(isCurrent || url.searchParams.has("source"), 409, "The build has changed. Reopen the preview from the live job.");
        const row = db.get(
          "SELECT result FROM runs WHERE id = ? AND job_id = ? AND revision = ? AND factory_station = 'browser' AND status = 'completed'",
          requestedBuild,
          project.job_id,
          project.revision
        );
        check(row, 404, "The tested artifact is not available.");
        const html = JSON.parse(row.result).html;
        if (url.searchParams.has("source")) {
          return sendText(res, html, {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Disposition": `attachment; filename=aaros-artifact-${requestedBuild.slice(0, 8)}.html.txt`
          });
        }
        return sendText(res, html, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy": ARTIFACT_CSP,
          "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()"
        });
      }

      if (action === "prototype" || action === "record") {
        check(Boolean(project.spec && project.proof), 409, "Build the prototype first.");
        const spec = prototypeSpec(JSON.parse(project.spec));
        const context = aarPrototypeContext(project.workflow ? JSON.parse(project.workflow) : null);

        if (method === "GET" && action === "prototype") {
          const rows = db.all(
            "SELECT id, fields, state, created, updated FROM prototype_records WHERE job_id = ? AND revision = ? AND context = ? ORDER BY updated DESC LIMIT 100",
            id,
            project.revision,
            context
          );
          return sendJson(res, {
            spec,
            state: project.state,
            records: rows.map((row) => ({ ...row, fields: JSON.parse(row.fields) }))
          });
        }

        check(action === "record" && ["POST", "PATCH"].includes(method), 405, "Unsupported action.");
        const input = await readJsonBody(req);
        const recId = input.id || randomUUID();
        check(UUID_RE.test(recId), 400, "Invalid record ID.");

        if (method === "POST") {
          let fields;
          try {
            fields = prototypeValues(spec, input.fields);
          } catch (err) {
            throw new HttpError(422, err.message);
          }
          db.run(
            "INSERT OR IGNORE INTO prototype_records(id, job_id, revision, fields, state, created, updated, context) VALUES(?, ?, ?, ?, 0, ?, ?, ?)",
            recId, id, project.revision, JSON.stringify(fields), now, now, context
          );
        } else {
          const row = db.get(
            "SELECT state, updated FROM prototype_records WHERE id = ? AND job_id = ? AND revision = ? AND context = ?",
            recId, id, project.revision, context
          );
          check(row, 404, "Record not found.");
          check(input.updated === row.updated, 409, "This record changed. Reload the prototype before moving it.");
          try {
            prototypeNext(spec, row.state, input.state);
          } catch (err) {
            throw new HttpError(422, err.message);
          }
          const updated = db.run(
            "UPDATE prototype_records SET state = ?, updated = ? WHERE id = ? AND job_id = ? AND revision = ? AND updated = ? AND context = ?",
            input.state, Math.max(now, row.updated + 1), recId, id, project.revision, row.updated, context
          );
          check(updated.changes > 0, 409, "This record changed. Reload before moving it.");
        }
        hub?.broadcast("prototype:updated", { jobId: id });
        return sendJson(res, { saved: true, id: recId });
      }

      // ─── Governed Workflow Actions ─────────────────────────────────────────
      check(method === "POST", 405, "Unsupported action.");
      const flow = JSON.parse(project.workflow);
      const input = await readJsonBody(req);
      check(input.version === project.updated, 409, "This run changed. Review the current record before submitting.");
      const online = orchestrator.status.roles;

      if (action === "retry") {
        const station =
          flow.state === "build"
            ? { project: "handoff", webapp: "browser", workspace: "workspace" }[flow.mode]
            : flow.state;
        const role = AAR_RUNNER_ROLES[station];
        check(role, 409, "This stage is waiting for the accountable person.");
        check(
          online.includes(role),
          409,
          role === "neon"
            ? "Neon needs Antigravity sign-in (`agy` in WSL). The delivery record is ready to hand off."
            : `The ${role} CLI is offline.`
        );
        const ask =
          station === "review"
            ? flow.reviewAsked ?? ""
            : station === "browser" || station === "workspace"
              ? flow.buildFeedback ?? ""
              : "";
        db.transaction(() => {
          const active = db.get(
            `SELECT id FROM runs WHERE job_id = ? AND revision = ? AND factory_station = ?
             AND (status = 'queued' OR (status = 'running' AND lease_until >= ?))`,
            id, project.revision, station, now
          );
          if (!active) {
            db.run(
              "INSERT INTO runs(id, job_id, revision, role, ask, status, created, factory_station) VALUES(?, ?, ?, ?, ?, 'queued', ?, ?)",
              randomUUID(), id, project.revision, role, ask, now, station
            );
          }
        });
        hub?.broadcast("job:updated", { jobId: id });
        orchestrator.trigger();
        return sendJson(res, factorySnapshot(db, getFactoryProject(db, id, owner), orchestrator, previews));
      }

      check(
        !["analysisReady", "designReady", "reviewReady", "browserReady", "workspaceReady"].includes(action),
        405,
        "Agent receipts advance this station."
      );
      check(
        !["webapp", "workspace"].includes(flow.mode) || !["handoff", "verify"].includes(action),
        409,
        "The automated build & test pipeline advances this job."
      );
      if (action === "requestReview") {
        check(online.includes("claude"), 409, "Claude is offline. You can continue with the delivery plan.");
      }
      if (action === "handoff") {
        check(online.includes("neon"), 409, "Neon needs Antigravity sign-in (`agy` in WSL). The delivery record is ready to hand off.");
      }

      let spec = project.spec;
      let proof = project.proof;
      if (action === "plan" && flow.mode === "prototype") {
        try {
          const edited = prototypeSpec(input.spec);
          spec = JSON.stringify(edited);
          proof = JSON.stringify(verifyPrototype(edited));
        } catch (err) {
          throw new HttpError(422, err.message);
        }
      }

      if (flow.mode === "prototype" && ["verify", "prove"].includes(action)) {
        validateRecordEvidence(db, project, flow, input, action === "prove" && Boolean(flow.release));
      }
      if (flow.mode === "prototype" && action === "verify") {
        input.revision = `Prototype ${project.revision}.${flow.events.filter((e) => e.action === "plan").length}`;
        input.environment = "Private prototype preview";
      }
      if (flow.mode === "prototype" && action === "authorize") input.target = "Private AAROS workspace";
      if (flow.mode === "prototype" && action === "release") input.ref = "#prototype/" + id;

      let next;
      try {
        next = aarAdvance(flow, action, input, now);
      } catch (err) {
        throw new HttpError(422, err.message);
      }
      if ((flow.mode === "webapp" || flow.mode === "workspace") && action === "reopen") {
        next.buildFeedback = input.note.trim();
      }
      next.events.at(-1).recordedBy = "Workspace owner";

      const stamp = JSON.stringify(next);
      const edited = Math.max(project.updated + 1, now);

      db.transaction(() => {
        const resUpdate = db.run(
          `UPDATE factory_projects SET state = ?, workflow = ?, spec = ?, proof = ?, updated = ?
           WHERE job_id = ? AND revision = ? AND workflow = ? AND updated = ?`,
          next.state, stamp, spec, proof, edited, id, project.revision, project.workflow, project.updated
        );
        check(resUpdate.changes === 1, 409, "This run changed. Review the current record before submitting.");
        db.run(
          "UPDATE jobs SET stage = ?, updated = ? WHERE id = ? AND owner = ?",
          aarPositions[next.state], edited, id, owner
        );

        if (action === "skipReview") {
          db.run(
            "UPDATE runs SET status = 'cancelled' WHERE job_id = ? AND revision = ? AND factory_station = 'review' AND status = 'queued'",
            id, project.revision
          );
        }
        if (["requestReview", "handoff"].includes(action) || (action === "direction" && next.state === "architect")) {
          const station = action === "requestReview" ? "review" : action === "handoff" ? "handoff" : "architect";
          db.run(
            "INSERT INTO runs(id, job_id, revision, role, ask, status, created, factory_station) VALUES(?, ?, ?, ?, ?, 'queued', ?, ?)",
            randomUUID(), id, project.revision, AAR_RUNNER_ROLES[station], next.reviewAsked ?? "", now, station
          );
        }
        if (flow.mode === "webapp" && ["plan", "reopen"].includes(action)) {
          db.run(
            "INSERT INTO runs(id, job_id, revision, role, ask, status, created, factory_station) VALUES(?, ?, ?, 'claude', ?, 'queued', ?, 'browser')",
            randomUUID(), id, project.revision, next.buildFeedback ?? "", now
          );
        }
        if (flow.mode === "workspace" && ["plan", "reopen"].includes(action)) {
          db.run(
            "INSERT INTO runs(id, job_id, revision, role, ask, status, created, factory_station) VALUES(?, ?, ?, 'claude', ?, 'queued', ?, 'workspace')",
            randomUUID(), id, project.revision, next.buildFeedback ?? "", now
          );
        }
      });

      hub?.broadcast("job:updated", { jobId: id, state: next.state });
      orchestrator.trigger();
      return sendJson(res, factorySnapshot(db, getFactoryProject(db, id, owner), orchestrator, previews));
    }

    // ─── Manual Jobs API (/api/jobs) ──────────────────────────────────────────
    if (path === "/api/jobs" && method === "GET") {
      const jobs = db.all(
        `SELECT j.id, j.title, j.brief, j.priority, j.route, j.stage, j.revision, j.updated, j.created, j.live_proof,
                f.state AS factory_state, f.workflow <> '' AS governed, json_extract(f.workflow, '$.mode') AS mode
         FROM jobs j
         LEFT JOIN factory_projects f ON f.job_id = j.id
         WHERE j.owner = ? AND j.archived = 0
         ORDER BY j.updated DESC
         LIMIT 150`,
        owner
      );
      return sendJson(res, { jobs, runner: orchestrator.getPublicStatus() });
    }

    if (path === "/api/jobs" && method === "POST") {
      const input = await readJsonBody(req);
      const id = input.id || randomUUID();
      check(UUID_RE.test(id), 400, "Invalid job ID.");
      const title = strValue(input.title, 170, "title");
      const brief = strValue(input.brief, 8000, "idea");
      check(title && brief, 400, "Enter a title and an idea.");
      check(PRIORITIES.includes(input.priority), 400, "Select a priority.");
      check(ROLES.includes(input.route), 400, "Select a lead.");

      let created = false;
      db.transaction(() => {
        const r = db.run(
          "INSERT OR IGNORE INTO jobs(id, owner, title, brief, priority, route, stage, revision, updated, created) VALUES(?, ?, ?, ?, ?, ?, 0, 1, ?, ?)",
          id, owner, title, brief, input.priority, input.route, now, now
        );
        created = r.changes === 1;
        if (input.runId) {
          check(UUID_RE.test(input.runId), 400, "Invalid request ID.");
          db.run(
            "INSERT OR IGNORE INTO runs(id, job_id, revision, role, ask, status, created) VALUES(?, ?, 1, ?, '', 'queued', ?)",
            input.runId, id, input.route, now
          );
        }
      });

      hub?.broadcast("job:created", { jobId: id, title });
      if (input.runId) orchestrator.trigger();
      return sendJson(res, getManualJob(db, id, owner), created ? 201 : 200);
    }

    const jobMatch = path.match(/^\/api\/jobs\/([\da-f-]{36})(\/runs)?$/i);
    if (jobMatch) {
      const [, id, runsRoute] = jobMatch;
      const { job, runs } = getManualJob(db, id, owner);

      if (!runsRoute && method === "GET") {
        return sendJson(res, { job, runs });
      }

      if (runsRoute && method === "POST") {
        const input = await readJsonBody(req);
        const role = input.role;
        const ask = strValue(input.ask ?? "", 2000, "assignment");
        check(ROLES.includes(role), 400, "Select an assistant.");
        check(role === job.route || ask, 400, "Give the specialist a specific assignment.");
        const runId = input.id || randomUUID();
        check(UUID_RE.test(runId), 400, "Invalid request ID.");
        check(input.revision === job.revision, 409, "The job changed. Reload before submitting.");

        db.run(
          "INSERT OR IGNORE INTO runs(id, job_id, revision, role, ask, status, created) VALUES(?, ?, ?, ?, ?, 'queued', ?)",
          runId, id, job.revision, role, ask, now
        );
        hub?.broadcast("job:updated", { jobId: id, runId });
        orchestrator.trigger();
        return sendJson(res, getManualJob(db, id, owner), 202);
      }

      if (!runsRoute && method === "PATCH") {
        const input = await readJsonBody(req);
        check(input.updated === job.updated, 409, "The job changed. Reload before saving.");
        if (input.archive === true) {
          const archived = db.run(
            "UPDATE jobs SET archived = 1 WHERE id = ? AND owner = ? AND updated = ?",
            id, owner, job.updated
          );
          check(archived.changes === 1, 409, "The job changed. Reload before archiving.");
          hub?.broadcast("job:updated", { jobId: id, archived: true });
          return sendJson(res, { archived: true });
        }

        const title = strValue(input.title, 170, "title");
        const brief = strValue(input.brief, 8000, "idea");
        check(title && brief, 400, "Enter a title and an idea.");
        check(PRIORITIES.includes(input.priority), 400, "Select a priority.");
        check(ROLES.includes(input.route), 400, "Select a lead.");

        const fields = Object.fromEntries(
          Object.entries(JOB_FIELDS).map(([key, limit]) => [key, strValue(input[key] ?? "", limit, key.replaceAll("_", " "))])
        );
        const stage = input.stage;
        check(Number.isInteger(stage) && stage >= 0 && stage <= 5 && stage <= job.stage + 1, 400, "Move forward one stage at a time.");

        const changedBrief = ["title", "brief", "route", "acceptance"].some(
          (key) => (key === "title" ? title : key === "brief" ? brief : key === "route" ? input.route : fields.acceptance) !== job[key]
        );
        const hadEvidence = Boolean(job.evidence || job.accepted || job.authorized || job.live_proof);
        if (changedBrief && hadEvidence) {
          check(
            !fields.evidence && !fields.accepted && !fields.authorized && !fields.live_proof && stage <= 4,
            409,
            "Record a new verification for the revised brief. Clear prior evidence and approvals and move back to Build & verify or earlier."
          );
        }
        if (stage >= 3) check(fields.acceptance, 409, "Set the acceptance case before delivery planning.");
        if (stage >= 5) {
          check(
            fields.evidence && fields.acceptance_owner && fields.accepted,
            409,
            "Record verification evidence and business acceptance before moving to Go live & prove."
          );
        }
        if (fields.accepted) check(fields.acceptance_owner && fields.evidence, 400, "Name the business owner and add verification evidence.");
        if (fields.authorized) check(fields.release_owner, 400, "Name the release owner.");
        if (fields.live_proof) {
          check(stage === 5 && fields.authorized, 409, "Record release authorization and reach Go live & prove before logging live proof.");
        }

        const nextRevision = job.revision + Number(changedBrief);
        const nextUpdated = Math.max(now, job.updated + 1);
        const saved = db.run(
          `UPDATE jobs SET title=?, brief=?, priority=?, route=?, stage=?, revision=?,
            acceptance=?, evidence=?, decision=?, acceptance_owner=?, accepted=?, release_owner=?, authorized=?, live_proof=?, updated=?
           WHERE id=? AND owner=? AND updated=?`,
          title, brief, input.priority, input.route, stage, nextRevision,
          fields.acceptance, fields.evidence, fields.decision, fields.acceptance_owner, fields.accepted,
          fields.release_owner, fields.authorized, fields.live_proof, nextUpdated,
          id, owner, job.updated
        );
        check(saved.changes === 1, 409, "The job changed. Reload before saving.");
        hub?.broadcast("job:updated", { jobId: id });
        return sendJson(res, getManualJob(db, id, owner));
      }
    }

    throw new HttpError(404, "Endpoint not found.");
  };
}
