# AAROS System Architecture & API Reference

## Core Components

- **`shared/workflow.js`** — Pure ES module state machine shared by server and browser UI (`aarStart`, `aarAdvance`, `aarBusinessCase`, `aarStageStatus`). Supports all 5 deliverable modes: `workspace`, `webapp`, `prototype`, `project`, `advice`.
- **`shared/prototype.js`** — Record-based workflow prototype validator and automated fixture verifier.
- **`server/db.js`** — Built-in Node 24 `node:sqlite` (`DatabaseSync`) with WAL mode, foreign keys, and atomic `BEGIN IMMEDIATE` transactions.
- **`server/runner.js`** — Direct 3-Agent Orchestrator (`AgentOrchestrator`) with:
  - Parallel per-role dispatch (`chatgpt`, `claude`, `neon`)
  - Instant wake-on-enqueue (`trigger()`) plus 4s safety sweep
  - Real-time SSE log streaming (`run:log` events)
  - Isolated process-group teardown on timeout or shutdown
- **`server/browser-verify.mjs`** — Runs inside `bwrap --unshare-all` (no network, no `$HOME`) using Playwright `chromium_headless_shell`, emitting real-time `@@AAROS_STEP` JSON progress events and capturing `1200×780` JPEG verification screenshots per scenario.
- **`server/workspace-builder.js`** — Isolated Git repository engine (`data/workspaces/<jobId>/`) with strict path-traversal checks, real `node --test` execution, automatic working-tree rollback on test failure, Git commit & diff extraction, and `WorkspacePreviewManager` (max 3 concurrent preview servers, auto-cleaned on shutdown).

## Key REST & SSE Endpoints

| Method & Path | Purpose |
| --- | --- |
| `GET /api/health` | Health check & live agent telemetry |
| `GET /api/config` | Display owner name, initials, and workspace label |
| `GET /api/events` | Real-time SSE stream (`hello`, `agents:status`, `job:created`, `job:updated`, `run:log`) |
| `GET /api/agents` | 3-Agent status, Chromium sandbox availability, and recent runs |
| `POST /api/agents/probe` | Live nonce round-trip verification for `chatgpt`, `claude`, or `neon` |
| `POST /api/factory` | Create a governed AAROS job (`entry`, `mode`, `priority`, `brief`) |
| `GET /api/factory/:id` | Full job snapshot including executive metrics, revisions, live logs & preview status |
| `POST /api/factory/:id/:action` | Advance stage (`direction`, `plan`, `requestReview`, `skipReview`, `handoff`, `verify`, `accept`, `authorize`, `release`, `prove`, `close`, `reopen`, `retry`) |
| `GET /api/factory/:id/brief` | Download structured BRD Markdown |
| `GET /api/factory/:id/export` | Download complete Project Record Markdown with audit trail |
| `GET /api/factory/:id/artifact?build=<runId>` | Serve sandboxed HTML artifact (`&source=1` for plain-text download) |
| `GET /api/factory/:id/screenshot?build=<runId>&index=<n>` | Serve Chromium verification JPEG capture |
| `GET /api/factory/:id/file?path=<relPath>` | Read file from isolated Track B Git workspace |
| `GET /api/factory/:id/diff` | Retrieve real Git diff, diffstat, `node --test` log, Neon blueprint & Codex audit |
| `POST /api/factory/:id/launch` / `stop` | Start or stop the live full-stack workspace preview server |
