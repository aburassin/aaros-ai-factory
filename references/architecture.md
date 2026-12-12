# AAROS System Architecture & Pluggable Model Adapters

## Bring Your Own Model (BYOM) Adapter Contract

AAROS orchestrates three model-agnostic roles (`Strategist`, `Builder`, `Delivery Lead`). By default it auto-detects installed CLIs (`codex`, `claude`, `agy`), or you can plug in **any** model or wrapper script via environment variables:

- `AAROS_STRATEGIST_CMD` — Command for Strategist (`analyse`, `architect`, 2nd-model `audit`)
- `AAROS_BUILDER_CMD` — Command for Builder (`review`, `browser` builds, `workspace` builds)
- `AAROS_DELIVERY_CMD` — Command for Delivery Lead (`handoff`, engineering `blueprint`)

**Custom Adapter Contract:**
1. AAROS pipes the full prompt to the command's `stdin` (UTF-8).
2. The command writes the model's response to `stdout` and exits `0`.
3. Non-zero exit codes or timeouts are captured cleanly into the job receipt without mutating state.

Example custom adapter wrapper (`~/bin/my-llm`):
```bash
#!/usr/bin/env bash
exec ollama run qwen2.5-coder:32b
```
Then launch AAROS with:
```bash
AAROS_STRATEGIST_CMD="$HOME/bin/my-llm" AAROS_BUILDER_CMD="$HOME/bin/my-llm" ./scripts/start.sh
```

## Core Server Modules

- **`shared/workflow.js`** — Pure ES module 6-stage state machine shared between server and UI (`workspace`, `webapp`, `prototype`, `project`, `advice`).
- **`shared/prototype.js`** — Record-workflow spec validator and fixture verifier.
- **`server/db.js`** — Built-in Node 24 `node:sqlite` (`DatabaseSync`, WAL mode, foreign keys).
- **`server/runner.js`** — Direct parallel orchestrator with real-time SSE log streaming (`run:log`) and clean process-group teardown.
- **`server/browser-verify.mjs`** — Isolated Linux `bwrap --unshare-all` headless Chromium verifier capturing `1200×780` JPEG visual proof screenshots.
- **`server/workspace-builder.js`** — Isolated Git repo builder (`data/workspaces/<jobId>/`), real `node --test` runner, diff extractor, and live preview server manager.

## REST & SSE Endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Server health & connected role status |
| `GET /api/config` | Configurable owner name, initials & workspace subtitle |
| `GET /api/events` | Real-time SSE stream (`hello`, `agents:status`, `job:created`, `job:updated`, `run:log`) |
| `GET /api/agents` · `POST /api/agents/probe` | Live role telemetry & nonce connectivity probe |
| `POST /api/factory` · `GET /api/factory/:id` | Create and inspect governed jobs, executive metrics, revisions & live logs |
| `POST /api/factory/:id/:action` | Advance stage gates (`direction`, `plan`, `requestReview`, `skipReview`, `handoff`, `verify`, `accept`, `authorize`, `release`, `prove`, `close`, `reopen`, `retry`) |
| `GET /api/factory/:id/{brief,export,artifact,screenshot,file,diff}` | Download BRD, Markdown record, sandboxed app, Chromium screenshots, workspace files & Git diff |
| `POST /api/factory/:id/{launch,stop}` | Start or stop a built Track B full-stack preview server |
