# AAROS · Operating System v2 (Model-Agnostic AI Factory Skill)

> **Turn one plain-English executive idea into verified, live software in at most 3 prompts — using *any* AI model or coding agent.**

Created by **Abdullah Abu Rasin**, **AAROS** (*Analyse · Architect · Realise Operating System v2*) is an open-source, model-agnostic **Markdown Agent Skill** paired with an optional, zero-dependency **Node 24 + SQLite** local workspace and full-screen **Podcast Stage** presenter.

---

## Use It Your Way (Zero Vendor Lock-In)

### 1. Pure Markdown Skill (Works in Any AI Model — Zero Setup)
Drop `SKILL.md` and `references/` into **Antigravity**, **Claude Code**, **Codex**, **Cursor**, **Windsurf**, **Gemini**, **ChatGPT**, or any custom agent:

```bash
git clone https://github.com/aburassin/aaros-ai-factory.git
cd aaros-ai-factory

# Symlink into Antigravity, Claude Code, and/or Codex:
./scripts/install-skill.sh all
```
Or simply paste [SKILL.md](./SKILL.md) into any AI chat alongside [references/project-record-template.md](./references/project-record-template.md) and start with:
> *"Use AAROS v2. Deliver [your business outcome]."*

### 2. Optional Local AAROS Factory Web Workspace (Zero npm Dependencies)
Want the visual Command Cockpit, SQLite project ledger, real-time SSE telemetry, automated browser/Git verification, and 1-click **Podcast Stage Mode**?

```bash
# Requires Node.js 24+ (uses built-in node:sqlite — zero npm install!)
npm test
npm run seed          # Optional: seeds a sample showcase project
./scripts/start.sh    # Open http://127.0.0.1:4173
```

---

## Bring Your Own Models (1 Model, 2 Models, or 3+ Models)

AAROS separates **functional roles**, never AI vendors:

| Role | Responsibility | Bring Any Model / CLI |
| --- | --- | --- |
| **Strategist** | Business Case, End-to-End Journey, BRD, Operating Design & 2nd-Model Audit | Set `AAROS_STRATEGIST_CMD` (or auto-detects local CLI) |
| **Builder** | Multi-record browser apps (isolated Chromium + screenshots) & full-stack Git repos (`node --test`) | Set `AAROS_BUILDER_CMD` (or auto-detects local CLI) |
| **Delivery Lead** | Engineering Blueprints, Delivery Handoffs & Governance | Set `AAROS_DELIVERY_CMD` (or auto-detects local CLI) |

Any custom command that reads a prompt from `stdin` and writes its reply to `stdout` works — including **OpenAI / Codex**, **Anthropic / Claude**, **Google Gemini / Antigravity**, **Ollama / local open-weights**, **OpenRouter**, or your own wrapper script!

```bash
# Example: plug in any custom model CLI commands
export AAROS_STRATEGIST_CMD="ollama run qwen2.5:32b"
export AAROS_BUILDER_CMD="claude -p"
export AAROS_DELIVERY_CMD="gemini"
export AAROS_OWNER="Your Name"
./scripts/start.sh
```

---

## What’s Inside

- **`SKILL.md`** — Standalone, model-agnostic Markdown Skill ready for any agent or LLM.
- **`references/`** — Progressive-disclosure guides:
  - [aar-os-v2-method.md](./references/aar-os-v2-method.md) — The 6-stage AAR OS v2 model & ≤ 3 prompts governance discipline.
  - [project-record-template.md](./references/project-record-template.md) — Copy-paste Markdown Project Record & BRD template for pure-chat use.
  - [architecture.md](./references/architecture.md) — Local Node 24 + SQLite engine, pluggable model CLI contract, REST/SSE APIs.
  - [brand-and-ux.md](./references/brand-and-ux.md) — AAR visual tokens, native CSS `light-dark()` theming, and 4-Beat Podcast Stage guide.
- **Track A · Verified Browser Apps (`webapp`)** — Generates multi-record single-page web apps, verifies them inside isolated Linux `bwrap` headless Chromium, captures **real JPEG screenshots**, and binds a SHA-256 proof.
- **Track B · Full-Stack Git Workspaces (`workspace`)** — Generates multi-file persistent Node 24 + SQLite apps inside isolated Git repos, runs real `node --test`, commits verified code, runs an independent 2nd-model diff audit, and launches a live persistent server.
- **Podcast Stage Mode** — Zero-scroll, 1-screen **4-Beat Keynote Story** (`① The Idea → ② The AI Team → ③ The Proof → ④ Use It Live` with the live app embedded directly in Beat 4 and `←` / `→` arrow-key navigation).

---

## Configuration

| Environment Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4173` | HTTP server port |
| `HOST` | `127.0.0.1` | Bind address |
| `AAROS_DB` | `./data/aaros.db` | SQLite WAL database path |
| `AAROS_OWNER` | `Director` | Display name & initials in sidebar |
| `AAROS_WORKSPACE` | `Standalone workspace` | Subtitle under owner name |
| `AAROS_STRATEGIST_CMD` | *(auto-detect)* | Custom shell command for Strategist role (reads prompt from stdin) |
| `AAROS_BUILDER_CMD` | *(auto-detect)* | Custom shell command for Builder role (reads prompt from stdin) |
| `AAROS_DELIVERY_CMD` | *(auto-detect)* | Custom shell command for Delivery Lead role (reads prompt from stdin) |

---

## License

[MIT License](./LICENSE) — Copyright © 2026 Abdullah Abu Rasin.
