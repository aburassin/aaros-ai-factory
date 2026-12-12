import test from "node:test";
import assert from "node:assert/strict";
import { aarAdvance, aarBusinessCase, aarStageStatus, aarStart } from "../shared/workflow.js";
import { prototypeNext, prototypeSpec, prototypeValues, verifyPrototype } from "../shared/prototype.js";

test("AAROS advice flow closes cleanly at executive direction", () => {
  const start = aarStart({ entry: "decide", mode: "advice" }, 1000);
  assert.equal(start.state, "analyse");

  const analyzed = aarAdvance(start, "analysisReady", {}, 2000);
  assert.equal(analyzed.state, "direction");

  assert.throws(() => aarAdvance(analyzed, "direction", { choice: "proceed", actor: "Abdullah", note: "Build" }, 3000));

  const closed = aarAdvance(analyzed, "direction", { choice: "conclude", actor: "Abdullah", note: "Keep existing policy." }, 3000);
  assert.equal(closed.state, "advice_closed");
  assert.equal(aarStageStatus(closed, 1), "Decision recorded");
});

test("AAROS webapp flow runs full 6-stage lifecycle to private delivery acceptance and supports reopen", () => {
  let flow = aarStart({ entry: "decide", mode: "webapp" }, 1000);
  const analysis = aarBusinessCase({
    outcome: "Fast internal letter workflow",
    evidence: "Manual email tracking delays requests",
    recommendation: "Build a single-page verification desk",
    tradeoff: "Private preview only without HRIS writeback",
    decision: "Approve private browser preview",
    scope: "Submit, clarify, close verification letters",
    limits: "In-memory synthetic data only",
    success: "Zero missing-field submissions",
    journey: [
      { stage: "Submit", owner: "Employee", input: "Request form", handoff: "HR queue", exception: "Missing date blocked" },
      { stage: "Close", owner: "HR", input: "Reviewed ticket", handoff: "Employee notice", exception: "Clarification requested" }
    ],
    requirements: [
      { rule: "Date is required", expected: "Submission blocked when date is empty" },
      { rule: "Final response required to close", expected: "Closure blocked without final response" }
    ]
  });

  flow = aarAdvance(flow, "analysisReady", { analysis }, 2000);
  flow = aarAdvance(flow, "direction", { choice: "proceed", actor: "Abdullah", note: "Proceed to design" }, 3000);
  assert.equal(flow.state, "architect");

  flow = aarAdvance(flow, "designReady", { role: "chatgpt" }, 4000);
  assert.equal(flow.state, "plan");

  flow = aarAdvance(flow, "requestReview", { actor: "Abdullah", note: "Check validation edge cases" }, 5000);
  assert.equal(flow.state, "review");
  flow = aarAdvance(flow, "reviewReady", {}, 6000);
  assert.equal(flow.state, "plan");

  flow = aarAdvance(flow, "plan", { actor: "Abdullah", scope: "Letter portal", acceptance: "Submit & close" }, 7000);
  assert.equal(flow.state, "build");
  assert.equal(flow.plan.owner, "Claude");

  flow = aarAdvance(
    flow,
    "browserReady",
    {
      artifact: {
        run: "run-123",
        title: "Letter Portal",
        summary: "Tested verification desk",
        sha256: "a".repeat(64),
        checks: ["Blocks missing date", "Closes with response"]
      }
    },
    8000
  );
  assert.equal(flow.state, "verified");

  flow = aarAdvance(flow, "accept", { actor: "Abdullah", note: "Accepted for private pilot" }, 9000);
  assert.equal(flow.state, "build_done");
  assert.equal(aarStageStatus(flow, 4), "Accepted");

  flow = aarAdvance(flow, "reopen", { actor: "Abdullah", note: "Add Arabic label" }, 10000);
  assert.equal(flow.state, "build");
  assert.equal(flow.artifact, undefined);
  assert.equal(flow.business, undefined);
});

test("Prototype spec validation, field checks, and adjacent transitions", () => {
  const spec = prototypeSpec({
    name: "Request Queue",
    purpose: "Track requests cleanly",
    record: "request",
    fields: [
      { label: "Title", type: "text", required: true },
      { label: "Amount", type: "number", required: false },
      { label: "Due Date", type: "date", required: false }
    ],
    statuses: ["Open", "Review", "Closed"]
  });

  const proof = verifyPrototype(spec);
  assert.equal(proof.length, 3);

  assert.deepEqual(prototypeValues(spec, ["Check", "42.5", "2026-12-12"]), ["Check", "42.5", "2026-12-12"]);
  assert.throws(() => prototypeValues(spec, ["", "42", "2026-12-12"]));
  assert.throws(() => prototypeValues(spec, ["Check", "abc", ""]));
  assert.throws(() => prototypeValues(spec, ["Check", "1", "2026-02-30"]));

  assert.equal(prototypeNext(spec, 0, 1), 1);
  assert.throws(() => prototypeNext(spec, 0, 2));
});
