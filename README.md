# AAROS AI Factory

> **From one plain-English executive idea to verified, live software — orchestrated across 3 AI agents (Codex, Claude, Neon) in a zero-dependency Node 24 + SQLite workspace.**

Created by **Abdullah Abu Rasin** as an open-source, portable **Agent Skill** and standalone self-hosted web application implementing **AAR OS v2** (*Analyse · Architect · Realise*).

---

## Why AAROS?

Most AI coding tools trap teams in fragmented chat threads with no governance, no audit trail, and no proof the generated software actually works. **AAROS AI Factory** puts **one idea, one governed record, three specialized AI agents, real automated verification, and a keynote-ready presentation stage** in a single local workspace:

- **Zero external npm runtime dependencies** — built natively on **Node 24** (`node:sqlite`, `node:http`, `node:crypto`, `node:test`).
- **Direct 3-Agent Orchestration** — runs **Codex** (Business Case, BRD, Architecture & 2nd-Model Audit), **Claude** (Specialist Review, Multi-Record Browser Apps & Full-Stack Codebases), and **Neon (`agy`)** (Engineering Blueprints & Delivery Handoffs) in parallel across roles over real-time **Server-Sent Events (SSE)**.
- **Two Real Build Engines:**
  - **Track A · Verified Browser Apps (`webapp`)**: Generates AAR-styled multi-record single-page web apps, tests every business rule inside an isolated Linux **`bwrap --unshare-all` headless Chromium sandbox** with zero network access, captures **real JPEG verification screenshots**, and binds a **SHA-256 proof** to the preview.
  - **Track B · Real Full-Stack Git Workspaces (`workspace`)**: Generates a complete multi-file **Node 24 + SQLite** persistent application inside an isolated Git repository (`data/workspaces/<jobId>/`), runs **`node --test`**, commits verified code to Git, triggers an **independent 2nd-model Codex diff audit**, and launches a live persistent server in 1 click.
- **Podcast Stage Mode** — a zero-scroll, 1-screen **4-Beat Keynote Presenter** (`① The Idea → ② The AI Team → ③ The Proof → ④ Use It Live`) with `←` / `→` arrow-key navigation, animated 5-node agent relay, interactive Chromium proof spotlight, and **the real working app embedded live directly inside Beat 4**.
- **Executive Visual Craft** — engineered with native CSS `color-scheme` + `light-dark()` (**Light / Auto / Dark** switcher), frosted `blur(32px)` sticky header, fluid `clamp()` spacing & typescale, strict `style-src 'self'` CSP, and the signature **AAR Navy / Copper / Teal / Ivory** identity.

---

## Architecture

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  AAROS Web UI  (Factory Floor · 4-Tab Project Room · Agents · Podcast Stage)│
│  Native CSS light-dark()  ·  Real-time SSE (/api/events)  ·  Strict CSP     │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ HTTP + SSE
┌───────────────────────────────────▼────────────────────────────────────────┐
│  Node 24 Server  (server/index.js · api.js · security.js · db.js)          │
│  Built-in SQLite WAL (data/aaros.db) · Credential Leak Guard · CSRF Guard  │
└──────────────┬────────────────────────────────────┬────────────────────────┘
               │ Direct 3-Agent Orchestrator        │ Isolated Build Engines
   ┌───────────┼───────────┐            ┌───────────┴────────────┐
   ▼           ▼           ▼            ▼                        ▼
 Codex       Claude       Neon     bwrap Chromium           Isolated Git Repo
(codex)     (claude)     (agy)     (Zero-network E2E +      (Node 24 + SQLite +
Analyse ·   Review ·     Blueprint  JPEG Screenshots +       node --test + Diff
Design ·    Build        & Handoff  SHA-256 Receipt)         + Live App Server)
2nd Audit
```

---

## Quick Start (Standalone)

### Prerequisites
- **Node.js 24+** (`node -v` ≥ `v24.0.0`, for built-in `node:sqlite`)
- One or more authenticated local agent CLIs on your `PATH`:
  - `codex` (OpenAI Codex CLI — Analyse, Architect, 2nd-Model Audit)
  - `claude` (Claude Code CLI — Specialist Review, Browser Builds, Full-Stack Builds)
  - `agy` (Antigravity CLI — Neon Engineering Blueprints & Delivery Handoffs)
- *(Optional, Linux/WSL2)* `bwrap` + Playwright Chromium headless shell for isolated browser app verification.

### Run Locally
```bash
git clone https://github.com/<your-username>/aaros-ai-factory.git
cd aaros-ai-factory

# Verify everything passes out of the box
npm test

# (Optional) Seed a clean showcase project to test Podcast Stage immediately
npm run seed

# Start AAROS (auto-detects Node 24+ and local agent CLIs)
./scripts/start.sh
```
Open **[http://127.0.0.1:4173](http://127.0.0.1:4173)** and click **▶ Present on Podcast Stage**.

---

## Install as an Agent Skill

This repository is a complete, portable **Agent Skill** (`SKILL.md` + `references/` + `scripts/`) compatible with **Antigravity**, **Claude Code**, and **Codex**:

```bash
# Install symlink for Antigravity, Claude Code, and Codex in one command:
./scripts/install-skill.sh all

# Or target a single tool:
./scripts/install-skill.sh antigravity
./scripts/install-skill.sh claude
./scripts/install-skill.sh codex
```

You can also copy or submodule this folder directly into any repository's `.agents/skills/aaros-ai-factory/` directory so your entire team shares it automatically.

---

## Configuration

| Environment Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4173` | HTTP port for the AAROS server |
| `HOST` | `127.0.0.1` | Bind address (`0.0.0.0` for LAN/reverse proxy) |
| `AAROS_DB` | `./data/aaros.db` | Path to SQLite WAL database |
| `AAROS_OWNER` | `Director` | Display name & initials shown in the sidebar |
| `AAROS_WORKSPACE` | `Standalone workspace` | Subtitle shown under owner name |
| `AAROS_PLAYWRIGHT_DIR` | *(auto-detected)* | Path to Playwright `node_modules` for Chromium sandbox |

---

## Commands

| Command | Description |
| --- | --- |
| `./scripts/start.sh` | Launch AAROS with automatic Node 24+ and CLI discovery |
| `npm test` | Run all unit, end-to-end API, Git workspace, and Chromium sandbox tests |
| `npm run check` | Fast syntax check across core server & shared modules |
| `npm run probe` | Probe live connectivity against connected local agent CLIs |
| `npm run seed` | Seed a clean public demo project for instant Podcast Stage walkthroughs |

---

## Security & Governance Guardrails
- **Credential Leak Protection:** Automatically blocks private keys (`-----BEGIN ... PRIVATE KEY-----`) and common API/GitHub token patterns on both inputs and agent responses.
- **Strict CSP (`style-src 'self'`):** Zero inline scripts or inline styles in the AAROS shell; generated browser artifacts execute inside `sandbox="allow-scripts allow-forms"` iframes with `default-src 'none'`.
- **Isolated Verification:** Chromium runs inside Linux `bwrap --unshare-all` (no network, no home directory); full-stack workspaces validate every relative file path against traversal and automatically roll back failed test runs.
- **No Private Data Bundled:** Runtime databases (`data/`), screenshots, and generated workspaces are `.gitignore`d and created fresh per host.

---

## License

[MIT License](./LICENSE) — Copyright © 2026 Abdullah Abu Rasin.
