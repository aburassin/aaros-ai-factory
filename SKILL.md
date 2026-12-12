---
name: aaros-ai-factory
description: >-
  Run and operate the AAROS AI Factory — a standalone, zero-dependency Node 24 + SQLite
  3-agent governed software factory (Codex, Claude, Neon) implementing Abdullah Abu Rasin's
  AAR OS v2 operating model. Use when a user wants to launch the AAROS Factory workspace,
  deliver an idea from business case through verified software in at most three executive
  prompts, run isolated Chromium-verified browser builds with visual screenshot proofs,
  build persistent multi-file Git workspace apps with automated tests and 2nd-model audits,
  or present delivered software in full-screen Podcast Stage Mode.
---

# AAROS AI Factory Skill

**AAROS** (Analyse · Architect · Realise Operating System v2) turns one plain-English executive outcome into a verified, live application using three local AI CLIs — **Codex (`codex`)**, **Claude (`claude`)**, and **Neon (`agy`)** — backed by built-in Node 24 SQLite (`node:sqlite`), real-time Server-Sent Events (SSE), isolated Linux Chromium verification, and an executive **Podcast Stage** presenter.

## When to Activate This Skill

- The user wants to start, verify, customize, or operate **AAROS AI Factory**.
- The user wants to take an idea through the **6-stage AAR OS v2 workflow** (Business case → Executive direction → Operating design → Delivery plan → Build & verify → Go live & prove) in **≤ 3 executive decisions**.
- The user wants to build a **Chromium-verified browser app** (with real screenshot proofs) or a **full-stack persistent Node 24 + SQLite Git repository** (with automated `node --test` and independent 2nd-model Codex audit).
- The user wants to demonstrate delivered AI software in full-screen **Podcast Stage Mode** (`① The Idea → ② The AI Team → ③ The Proof → ④ Use It Live`).

## Quick Start Procedure

1. **Verify Node 24+ and test the package:**
   ```bash
   ./scripts/start.sh --help >/dev/null 2>&1 || true
   npm test
   ```
2. **Optional — Seed a clean showcase job for first-time demos:**
   ```bash
   npm run seed
   ```
3. **Launch the standalone AAROS Factory server:**
   ```bash
   ./scripts/start.sh
   ```
   Open `http://127.0.0.1:4173` in a browser. Customize display identity or port via environment variables:
   - `PORT=4173` · `HOST=127.0.0.1` · `AAROS_DB=./data/aaros.db`
   - `AAROS_OWNER="Your Name"` · `AAROS_WORKSPACE="Your Studio"`
4. **Verify connected AI agents:**
   - Open `#agents` (3-Agent Control Room) or run `npm run probe` to verify live CLI connectivity for `codex`, `claude`, and `agy` (Neon).
   - If Neon shows offline, sign in once with `agy` in the terminal and click **Refresh CLI status**.

## Operating Rules (AAR OS v2 Governance)

1. **Respect Stage Separation:** Never fabricate or skip `tested`, `accepted`, `authorized`, `released`, and `verified live` states. Business acceptance belongs to the accountable owner.
2. **Pick the Right Deliverable Mode:**
   - `workspace` (**Full-stack code project**): Creates an isolated Git repo under `data/workspaces/<jobId>/`, runs real `node --test`, commits to Git, executes an independent Codex diff audit, and launches a live persistent server.
   - `webapp` (**Working browser app**): Generates a self-contained single-page app verified inside `bwrap --unshare-all` headless Chromium with captured JPEG verification screenshots and SHA-256 proof.
   - `prototype` (**Working workflow prototype**): Editable multi-field record workflow with preview vs. post-release evidence contexts.
   - `project` (**Software delivery record**): External repository delivery tracking with Neon handoffs.
   - `advice` (**Decision or advice**): Closes cleanly at Executive Direction with a structured business case and downloadable BRD.
3. **Keep Secrets Out of Job Records:** Built-in credential leak guards reject private keys and API tokens on both user inputs and agent outputs.
4. **Use Podcast Stage for Demonstrations:** Click **Podcast Stage** in the top bar (or **▶ Present on Podcast Stage** on `#factory`) to present the 4-beat zero-scroll visual story with `←` / `→` arrow keys and embedded live apps on Beat 4.

## Progressive-Disclosure References

Read only the reference relevant to your task:
- **Executive Operating Model & 6-Stage Governance:** [references/aar-os-v2-method.md](./references/aar-os-v2-method.md)
- **System Architecture, APIs, Sandbox & Track B Workspaces:** [references/architecture.md](./references/architecture.md)
- **AAR Visual Identity, Native `light-dark()` Theming & Podcast Stage:** [references/brand-and-ux.md](./references/brand-and-ux.md)

## Validation Checklist Before Declaring Ready

- `npm run check` and `npm test` exit `0` with zero failures.
- `GET http://127.0.0.1:4173/api/health` returns `{ "ok": true }`.
- Zero inline `style=` attributes exist in `public/` (strict `style-src 'self'` CSP).
- Zero console errors or failed HTTP requests across `#factory`, `#jobs`, `#agents`, `#method`, and **Podcast Stage**.
