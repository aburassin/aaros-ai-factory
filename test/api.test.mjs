import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createAarosServer } from "../server/index.js";

function makeAnalysis() {
  return JSON.stringify({
    outcome: "Streamline internal access requests",
    evidence: "Team tracks approvals across email threads",
    recommendation: "Build a single-page intake and approval tracker",
    tradeoff: "Starts as a private in-memory preview before backend integration",
    decision: "Approve moving to Operating Design for a private browser app",
    scope: "Submit request, review exception, approve or return",
    limits: "No external identity or production database in preview",
    success: "100% of requests carry an owner and visible outcome",
    journey: [
      { stage: "Intake", owner: "Requester", input: "Request form", handoff: "Approver queue", exception: "Missing reason blocked" },
      { stage: "Approval", owner: "Approver", input: "Pending request", handoff: "Decision notice", exception: "Returned for clarification" }
    ],
    requirements: [
      { rule: "Reason is mandatory", expected: "Empty reason shows validation message" },
      { rule: "Decision updates status", expected: "Approved item shows Approved status" }
    ]
  });
}

test("End-to-end AAROS API: webapp lifecycle, BRD, export, artifact CSP, security, and SSE", async () => {
  const sampleHtml = "<!doctype html>\n<html><body><h1 data-testid=\"title\">OK</h1></body></html>";
  const sampleSha = createHash("sha256").update(sampleHtml, "utf8").digest("hex");

  const { server, orchestrator, shutdown } = createAarosServer({
    dbPath: ":memory:",
    autoStartRunner: false,
    executeOverride: async (run) => {
      if (run.station === "analyse") return { ok: true, result: makeAnalysis() };
      if (run.station === "architect") {
        return {
          ok: true,
          result: JSON.stringify({
            design: "Two-step intake and approval desk.",
            delivery: "Build private preview and test with Chromium."
          })
        };
      }
      if (run.station === "browser") {
        return {
          ok: true,
          result: JSON.stringify({
            title: "Access Request Desk",
            summary: "Self-contained preview app verified in Chromium.",
            html: sampleHtml,
            sha256: sampleSha,
            engine: "chromium",
            checks: ["Blocks missing reason", "Approves valid request"]
          })
        };
      }
      return { ok: true, result: "Specialist review looks solid." };
    }
  });

  // Mark all 3 agents online for deterministic test execution
  orchestrator.status = {
    seen: Date.now(),
    browserBuild: true,
    roles: ["chatgpt", "claude", "neon"],
    agents: {
      chatgpt: { role: "chatgpt", label: "Codex", cli: "codex", path: "/bin/codex", online: true, reason: "Mock" },
      claude: { role: "claude", label: "Claude", cli: "claude", path: "/bin/claude", online: true, browserBuild: true, reason: "Mock" },
      neon: { role: "neon", label: "Neon", cli: "agy", path: "/bin/agy", online: true, reason: "Mock" }
    }
  };

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const req = async (path, method = "GET", body = undefined, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        origin: base,
        ...headers
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    return res;
  };

  const waitUntil = async (fn, timeoutMs = 2000) => {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const val = await fn();
      if (val) return val;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error("Timed out waiting for async agent completion");
  };

  try {
    // 1. Security: credential leak blocked
    const leak = await req("/api/factory", "POST", {
      id: randomUUID(),
      entry: "decide",
      mode: "webapp",
      priority: "Normal",
      brief: "Use key sk-proj-" + "A".repeat(32)
    });
    assert.equal(leak.status, 422);

    // 2. Security: cross-origin rejected
    const csrf = await req(
      "/api/factory",
      "POST",
      { id: randomUUID(), entry: "decide", mode: "advice", priority: "Normal", brief: "Test" },
      { origin: "https://evil.example" }
    );
    assert.equal(csrf.status, 403);

    // 3. Create webapp job -> auto-runs Analyse -> moves to direction
    const jobId = randomUUID();
    const createRes = await req("/api/factory", "POST", {
      id: jobId,
      entry: "decide",
      mode: "webapp",
      priority: "High",
      brief: "Build an internal access request desk with owner tracking."
    });
    assert.equal(createRes.status, 201);

    let job = await waitUntil(async () => {
      const j = await (await req(`/api/factory/${jobId}`)).json();
      return j.state === "direction" ? j : null;
    });
    assert.equal(job.workflow.analysis.requirements.length, 2);

    // 4. Download BRD & Export Record
    const brdRes = await req(`/api/factory/${jobId}/brief`);
    assert.equal(brdRes.status, 200);
    assert.match(await brdRes.text(), /## End-to-end journey/);

    const expRes = await req(`/api/factory/${jobId}/export`);
    assert.equal(expRes.status, 200);
    assert.match(await expRes.text(), /## Audit Trail/);

    // 5. Record executive direction -> auto-runs Architect -> moves to plan
    const dirRes = await req(`/api/factory/${jobId}/direction`, "POST", {
      version: job.updated,
      choice: "proceed",
      actor: "Abdullah",
      note: "Proceed to design"
    });
    assert.equal(dirRes.status, 200);

    job = await waitUntil(async () => {
      const j = await (await req(`/api/factory/${jobId}`)).json();
      return j.state === "plan" ? j : null;
    });

    // 6. Approve plan -> auto-runs Claude browser build -> verified
    const planRes = await req(`/api/factory/${jobId}/plan`, "POST", {
      version: job.updated,
      actor: "Abdullah",
      scope: "Single-page access request tracker",
      acceptance: "Submit request and approve"
    });
    assert.equal(planRes.status, 200);

    job = await waitUntil(async () => {
      const j = await (await req(`/api/factory/${jobId}`)).json();
      return j.state === "verified" ? j : null;
    });
    assert.equal(job.workflow.artifact.sha256, sampleSha);

    // 7. Serve sandboxed HTML artifact with strict CSP + source download
    const artRes = await req(`/api/factory/${jobId}/artifact?build=${job.workflow.artifact.run}`);
    assert.equal(artRes.status, 200);
    assert.match(artRes.headers.get("content-security-policy"), /sandbox allow-scripts allow-forms/);
    assert.equal(await artRes.text(), sampleHtml);

    const srcRes = await req(`/api/factory/${jobId}/artifact?build=${job.workflow.artifact.run}&source=1`);
    assert.equal(srcRes.status, 200);
    assert.match(srcRes.headers.get("content-disposition"), /attachment/);

    // 8. Business acceptance -> build_done
    const accRes = await req(`/api/factory/${jobId}/accept`, "POST", {
      version: job.updated,
      actor: "Abdullah",
      note: "Accepted tested private build"
    });
    assert.equal(accRes.status, 200);
    const done = await accRes.json();
    assert.equal(done.state, "build_done");

    // 9. SSE stream sends initial hello event
    const ac = new AbortController();
    const sseRes = await fetch(`${base}/api/events`, { signal: ac.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const chunk = await reader.read();
    const text = new TextDecoder().decode(chunk.value);
    assert.match(text, /event: hello/);
    ac.abort();
  } finally {
    shutdown();
  }
});
