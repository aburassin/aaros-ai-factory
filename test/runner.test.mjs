import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { normalizeBrowserCasePlan } from "../server/prompts.js";
import { detectBrowserRuntime, runSandboxedChromium } from "../server/runner.js";
import { cleanWorkspaceDir, readWorkspaceFile, writeAndTestWorkspace } from "../server/workspace-builder.js";

test("normalizeBrowserCasePlan validates actions + assertions format", () => {
  const plan = normalizeBrowserCasePlan([
    {
      name: "Submit valid item",
      actions: [
        { action: "fill", id: "name-input", value: "Alpha" },
        { action: "click", id: "submit-btn", value: "" }
      ],
      assertions: [{ id: "status", value: "Saved: Alpha" }]
    },
    {
      name: "Block empty name",
      actions: [{ action: "click", id: "submit-btn", value: "" }],
      assertions: [{ id: "status", value: "Name required" }]
    }
  ]);

  assert.equal(plan.length, 2);
  assert.equal(plan[0].steps.at(-1).action, "contains");
  assert.equal(plan[0].steps.at(-1).value, "Saved: Alpha");

  // Reject missing click
  assert.throws(() =>
    normalizeBrowserCasePlan([
      { name: "No click", actions: [{ action: "fill", id: "x", value: "1" }], assertions: [{ id: "y", value: "1" }] },
      { name: "Second", actions: [{ action: "click", id: "b", value: "" }], assertions: [{ id: "y", value: "1" }] }
    ])
  );
});

test("Sandboxed bwrap + Chromium verification passes a valid HTML app and catches failures", async (t) => {
  const runtime = detectBrowserRuntime();
  if (!runtime) {
    t.skip("bwrap / Playwright Chromium headless shell not installed on this host");
    return;
  }

  const html = `<!doctype html>
<html lang="en">
<body>
  <input data-testid="name-input" id="name">
  <button data-testid="submit-btn" id="btn" type="button">Submit</button>
  <p data-testid="status" id="status"></p>
  <script>
    document.getElementById("btn").addEventListener("click", () => {
      const v = document.getElementById("name").value.trim();
      document.getElementById("status").textContent = v ? "Saved: " + v : "Name required";
    });
  </script>
</body>
</html>`;

  const cases = normalizeBrowserCasePlan([
    {
      name: "Saves valid entry",
      actions: [
        { action: "fill", id: "name-input", value: "AAROS" },
        { action: "click", id: "submit-btn", value: "" }
      ],
      assertions: [{ id: "status", value: "Saved: AAROS" }]
    },
    {
      name: "Rejects empty entry",
      actions: [{ action: "click", id: "submit-btn", value: "" }],
      assertions: [{ id: "status", value: "Name required" }]
    }
  ]);

  const proof = await runSandboxedChromium(html, cases, runtime);
  assert.equal(proof.engine, "chromium");
  assert.deepEqual(proof.checks, ["Saves valid entry", "Rejects empty entry"]);

  // Ensure a broken expectation actually fails
  const badCases = normalizeBrowserCasePlan([
    {
      name: "Expects wrong text",
      actions: [{ action: "click", id: "submit-btn", value: "" }],
      assertions: [{ id: "status", value: "Impossible Text" }]
    },
    {
      name: "Second case",
      actions: [{ action: "click", id: "submit-btn", value: "" }],
      assertions: [{ id: "status", value: "Name required" }]
    }
  ]);
  await assert.rejects(() => runSandboxedChromium(html, badCases, runtime), /failed at step/);
});

test("Isolated Git workspace builder writes files, runs node --test, commits to Git, and reads files safely", async () => {
  const id = randomUUID();
  try {
    const built = await writeAndTestWorkspace(id, "Smoke Workspace App", [
      { path: "package.json", content: JSON.stringify({ name: "smoke-app", type: "module" }) },
      { path: "server.js", content: "export function add(a, b) { return a + b; }\n" },
      {
        path: "test/app.test.mjs",
        content: 'import test from "node:test";\nimport assert from "node:assert/strict";\nimport { add } from "../server.js";\ntest("adds", () => assert.equal(add(2, 3), 5));\n'
      }
    ]);
    assert.match(built.commit, /^[0-9a-f]{40}$/);
    assert.match(built.testSummary, /1 passing, 0 failing/);
    assert.match(built.diff, /export function add/);
    assert.match(readWorkspaceFile(id, "server.js"), /return a \+ b/);
    assert.throws(() => readWorkspaceFile(id, "../etc/passwd"));
  } finally {
    cleanWorkspaceDir(id);
  }
});
