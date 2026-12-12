/**
 * CLI utility to probe Codex, Claude, or Neon directly.
 * Usage: node server/probe.js [chatgpt|claude|neon]
 */

import { openDatabase } from "./db.js";
import { AgentOrchestrator } from "./runner.js";

const role = process.argv[2] || "all";
const db = openDatabase(":memory:");
const orchestrator = new AgentOrchestrator(db, null, { autoStart: false });

const health = await orchestrator.refreshHealth();
console.log("Agent environment:", JSON.stringify(health, null, 2));

const targets = role === "all" ? health.roles : [role];
for (const target of targets) {
  console.log(`\nProbing ${target}...`);
  const result = await orchestrator.probeRole(target);
  console.log(JSON.stringify(result, null, 2));
}

orchestrator.stop();
db.close();
