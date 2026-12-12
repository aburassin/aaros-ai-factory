/**
 * Seed one clean, public-safe showcase job into the local SQLite database
 * so first-time users can immediately explore Podcast Stage Mode and the 4-Tab Project Room.
 *
 * Usage: npm run seed
 */

import { createHash, randomUUID } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openDatabase } from "../server/db.js";
import { aarAdvance, aarBusinessCase, aarPositions, aarStart } from "../shared/workflow.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.AAROS_DB || join(resolve(__dirname, ".."), "data", "aaros.db");
const db = openDatabase(dbPath);

const existing = db.get("SELECT COUNT(*) AS n FROM factory_projects");
if (existing && existing.n > 0) {
  console.log(`Database already has ${existing.n} factory job(s). Skipping demo seed.`);
  db.close();
  process.exit(0);
}

const now = Date.now();
const jobId = randomUUID();
const buildRunId = randomUUID();
const owner = "workspace-owner";

const sampleHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AAROS Sample Access Request Desk</title>
<style>
  body{margin:0;font-family:Arial,sans-serif;background:#FAF6EF;color:#142839}
  header{background:#061522;color:#FAF6EF;padding:14px 24px;display:flex;justify-content:space-between;align-items:center}
  header b{color:#B45F2A}
  main{max-width:960px;margin:24px auto;padding:0 20px;display:grid;grid-template-columns:1fr 1fr;gap:20px}
  .card{background:#FFFDF8;border:1px solid #DAD8D0;border-radius:18px;padding:20px}
  h1,h2{font-family:Georgia,serif;font-weight:400;margin:0 0 12px}
  label{display:block;font-size:13px;font-weight:600;margin-bottom:10px}
  input,select{width:100%;padding:9px;margin-top:4px;border:1px solid #C5C2B8;border-radius:10px;box-sizing:border-box}
  button{background:#B45F2A;color:#fff;border:0;padding:10px 16px;border-radius:10px;font-weight:600;cursor:pointer}
  .pill{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:600;background:#E5F2F1;color:#167C80}
  .err{background:#F8E5E1;color:#84261A;padding:10px;border-radius:10px;margin-bottom:10px;display:none}
  .item{padding:12px;border:1px solid #DAD8D0;border-radius:12px;margin-bottom:8px;background:#FAF6EF}
</style>
</head>
<body>
<header><div><strong>A<b>A</b>R</strong> · Access Request Desk (Sample)</div><span class="pill">In-Memory Preview</span></header>
<main>
  <section class="card">
    <h2>New Access Request</h2>
    <div id="err" class="err" data-testid="error-banner"></div>
    <label>Requester<input id="req" data-testid="requester" value="Alex Rivera"></label>
    <label>Project<input id="proj" data-testid="project" value="PRJ-204"></label>
    <label>Environment<select id="env" data-testid="env"><option>DEV</option><option>PROD</option></select></label>
    <label><input type="checkbox" id="nda" data-testid="nda" style="width:auto"> Signed NDA on file</label>
    <button id="submit" data-testid="submit">Submit Request</button>
  </section>
  <section class="card">
    <h2>Active Queue (<span id="count" data-testid="count">2</span>)</h2>
    <div id="list" data-testid="queue"></div>
  </section>
</main>
<script>
const rows=[{id:"REQ-101",requester:"Samira Patel",project:"PRJ-101",env:"DEV",status:"Approved"},{id:"REQ-102",requester:"Jordan Lee",project:"PRJ-188",env:"PROD",status:"Pending Review"}];
function render(){document.getElementById("count").textContent=rows.length;document.getElementById("list").innerHTML=rows.map(r=>'<div class="item"><strong>'+r.id+' · '+r.requester+'</strong><br><small>'+r.project+' · '+r.env+'</small> <span class="pill">'+r.status+'</span></div>').join("");}
document.getElementById("submit").onclick=()=>{const e=document.getElementById("err");const env=document.getElementById("env").value;const nda=document.getElementById("nda").checked;if(env==="PROD"&&!nda){e.textContent="Blocked: PROD access requires a signed NDA.";e.style.display="block";return;}e.style.display="none";rows.unshift({id:"REQ-"+(101+rows.length),requester:document.getElementById("req").value||"User",project:document.getElementById("proj").value||"PRJ",env,status:"Pending Review"});render();};
render();
</script>
</body></html>`;

const sha256 = createHash("sha256").update(sampleHtml, "utf8").digest("hex");
const analysis = aarBusinessCase({
  outcome: "Give managers and security reviewers one governed portal to approve project access with compliance guards.",
  evidence: "Access requests tracked in email lack clear NDA checks and approval audit trails.",
  recommendation: "Build a self-contained access request portal enforcing NDA compliance for PROD and visible queue tracking.",
  tradeoff: "Starts as an in-memory private preview before integrating with corporate identity systems.",
  decision: "Approve building the governed browser preview with NDA blocking and queue status tracking.",
  scope: "Submit access request, block PROD without signed NDA, review queue status, and record approval.",
  limits: "Synthetic sample data only; no external SSO or directory writes.",
  success: "100% of PROD requests carry confirmed NDA clearance prior to review.",
  journey: [
    { stage: "Intake", owner: "Requester", input: "Project & role request", handoff: "Compliance gate", exception: "Missing NDA blocks PROD" },
    { stage: "Security Review", owner: "Reviewer", input: "Validated ticket", handoff: "Approval decision", exception: "Clarification requested" },
    { stage: "Provisioning", owner: "IT Ops", input: "Approved request", handoff: "Active access", exception: "Entitlement check failed" }
  ],
  requirements: [
    { rule: "PROD requests require signed NDA", expected: "Unchecked NDA blocks submission with visible error" },
    { rule: "Valid submissions enter the queue", expected: "New request appears in Active Queue with Pending Review status" }
  ]
});

let flow = aarStart({ entry: "decide", mode: "webapp" }, now - 120000);
flow = aarAdvance(flow, "analysisReady", { analysis }, now - 90000);
flow = aarAdvance(flow, "direction", { choice: "proceed", actor: "Director", note: "Proceed to design." }, now - 75000);
flow = aarAdvance(flow, "designReady", { role: "chatgpt" }, now - 55000);
flow = aarAdvance(flow, "plan", { actor: "Director", scope: analysis.scope, acceptance: "Block PROD without NDA; accept valid request." }, now - 40000);
flow = aarAdvance(
  flow,
  "browserReady",
  {
    artifact: {
      run: buildRunId,
      title: "Sample Access Request Desk",
      summary: "Governed AAR-branded sample access portal ready for Podcast Stage walkthrough.",
      sha256,
      checks: ["PROD request without NDA is blocked", "Valid request enters Active Queue"],
      screenshots: []
    }
  },
  now - 5000
);

db.transaction(() => {
  db.run(
    "INSERT INTO jobs(id, owner, title, brief, priority, route, stage, revision, updated, created) VALUES(?, ?, ?, ?, 'High', 'chatgpt', ?, 1, ?, ?)",
    jobId,
    owner,
    "Sample Project Access Request Desk",
    "Build a governed access request desk that blocks PROD access without a signed NDA and tracks every ticket in a clean queue.",
    aarPositions[flow.state],
    now,
    now - 120000
  );
  db.run(
    "INSERT INTO factory_projects(job_id, revision, state, planner, reviewer, updated, workflow) VALUES(?, 1, ?, 'chatgpt', 'claude', ?, ?)",
    jobId,
    flow.state,
    now,
    JSON.stringify(flow)
  );
  db.run(
    "INSERT INTO runs(id, job_id, revision, role, ask, status, result, factory_station, created, finished) VALUES(?, ?, 1, 'claude', '', 'completed', ?, 'browser', ?, ?)",
    buildRunId,
    jobId,
    JSON.stringify({
      title: "Sample Access Request Desk",
      summary: "Governed AAR-branded sample access portal ready for Podcast Stage walkthrough.",
      html: sampleHtml,
      sha256,
      engine: "chromium",
      checks: ["PROD request without NDA is blocked", "Valid request enters Active Queue"],
      screenshots: []
    }),
    now - 40000,
    now - 5000
  );
});

db.close();
console.log(`✓ Seeded sample AAROS showcase job (${jobId}). Open http://127.0.0.1:4173 and click Podcast Stage!`);
