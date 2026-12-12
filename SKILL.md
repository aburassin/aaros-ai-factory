---
name: aaros-ai-factory
description: >-
  Apply the AAROS (Analyse · Architect · Realise Operating System v2) executive delivery model
  with any AI model or coding agent. Use when turning a plain-English business idea into a
  structured Business Case, clickable End-to-End Journey, BRD, operating design, verified
  working software, or a 4-beat executive demonstration — in at most three prompts from the
  accountable owner, without locking into any single AI vendor or model.
---

# AAROS · Operating System v2 (Model-Agnostic Skill)

**AAROS** (*Analyse · Architect · Realise Operating System v2*), created by **Abdullah Abu Rasin**, is a model-agnostic executive operating system for turning one plain-English outcome into verified, working software in **at most three owner prompts**.

It works in **two ways**:
1. **Pure Markdown Skill (zero setup, works in any AI model or chat):** Follow this `SKILL.md` and [references/project-record-template.md](./references/project-record-template.md) with any LLM or coding agent — solo or multi-agent.
2. **Optional Local AAROS Factory Workspace:** Run the bundled zero-dependency Node 24 + SQLite web app (`./scripts/start.sh`) with *any* local model CLI(s) you configure, complete with real-time SSE telemetry, isolated browser/Git verification, and a full-screen **Podcast Stage** presenter.

---

## 1. Deliver in at Most Three Prompts from the Owner

A plain business outcome is enough to start. Use available evidence to infer routine, reversible implementation details. Keep material tradeoffs and authority boundaries visible.

| Owner Prompt | What the AI Team Delivers |
| --- | --- |
| **1 · Direction** | Start at the right AAR stage. Produce a concise Business Case, visual End-to-End Journey (actors, handoffs, exceptions), and testable BRD requirements. Pause for one consolidated call if a material scope/risk tradeoff exists. |
| **2 · Decision (if needed)** | Present **one recommendation**, the **strongest tradeoff**, **what would change the recommendation**, and the **exact decision needed**. Lock scope and a concrete acceptance example. |
| **3 · Acceptance** | Deliver the working result with observable before-and-after verification evidence against the exact tested revision. Ask only for the approval the accountable owner owns. |

---

## 2. Three Model-Agnostic Roles (Use 1 Model or Many)

AAROS separates **roles**, never vendors. You can run all three roles with a single model (using distinct passes) or assign different models/CLIs to each slot:

- **Role 1 · Strategist (Analyse & Design):** Frames the business case, maps the end-to-end journey & exception paths, writes the BRD, and drafts the operating design & delivery plan.
- **Role 2 · Builder (Build & Verify):** Implements the approved scope (self-contained browser app, workflow prototype, or multi-file Git repository) and executes automated verification tests against real inputs and edge cases.
- **Role 3 · Delivery & Audit Lead (Review, Audit & Handover):** Performs independent code/security/logic review on the diff and test receipt, coordinates rollout readiness, and maintains the single shared Project Record.

---

## 3. Move Work Through the 6 AAR Stages

Start at the stage the evidence supports (e.g., if scope and acceptance criteria are already agreed, start directly at **Build & verify**).

| Phase | Stage | Gate & Exit Criteria |
| --- | --- | --- |
| **Analyse** | **01 · Business case** | Observe the real workflow, affected people, representative transaction, assumptions, and success measure. |
| **Analyse** | **02 · Executive direction** | Accountable owner chooses: `proceed`, `conclude`, `delay`, `backlog`, or `redirect`. |
| **Architect** | **03 · Operating design** | Define screens, handoffs, compliance/SoD rules, exception loops, and delivery sequence. |
| **Architect** | **04 · Delivery plan** | Lock scope, target environment, delivery owner, and concrete acceptance example (expected vs. observed). |
| **Realise** | **05 · Build & verify** | Build within scope, run automated checks on the exact revision, capture proof (screenshots, test logs, commit/hash), and get business acceptance. |
| **Realise** | **06 · Go live & prove** | Keep release authorization separate from business acceptance; verify live behavior and hand over operational ownership. |

**Non-Negotiable Evidence Rule:** Always report **tested**, **accepted**, **authorized**, **released**, and **verified live** as distinct states. Never fabricate tests, approvals, or live checks.

---

## 4. Present Outcomes in the 4-Beat Visual Story

When presenting any AAROS project to executives or a live audience, avoid walls of prose. Tell the story in **4 clean visual beats**:
1. **The Idea** — One clear title, one plain-English sentence, and 3–4 outcome chips.
2. **The AI Relay** — Visual handoff across `Owner → Strategist → Builder → Delivery & Audit → Live Software`.
3. **The Proof** — Observable evidence (automated test receipts, visual screenshots, independent audit verdict).
4. **Use It Live** — Live interactive demonstration of the delivered software.

---

## 5. Optional: Launch the Local AAROS Factory Workspace

If the user wants the visual web cockpit, SQLite job ledger, live SSE telemetry, isolated verification, and full-screen **Podcast Stage**:

```bash
# 1. Verify environment (Node.js 24+ required; zero npm install needed)
npm test

# 2. Optional: seed a clean showcase project for instant Podcast Stage viewing
npm run seed

# 3. Launch AAROS locally (plug in any model CLI via env vars, or auto-detect)
./scripts/start.sh
```

Plug in **any** model CLI using environment variables (each command receives the prompt via `stdin` and writes the response to `stdout`):
- `AAROS_STRATEGIST_CMD` (e.g. `llm -m gpt-4.1`, `ollama run qwen3`, `gemini -p`, `codex ...`)
- `AAROS_BUILDER_CMD` (e.g. `claude ...`, `aider ...`, custom wrapper script)
- `AAROS_DELIVERY_CMD` (e.g. `agy ...`, `codex ...`, `claude ...`, custom wrapper script)

---

## References (Progressive Disclosure)

- [references/aar-os-v2-method.md](./references/aar-os-v2-method.md) — Detailed 6-stage governance rules & executive decision framework
- [references/project-record-template.md](./references/project-record-template.md) — Copy-paste Markdown Project Record & BRD template (works in any AI chat)
- [references/architecture.md](./references/architecture.md) — Standalone Node 24 + SQLite server, pluggable CLI adapters & REST/SSE APIs
- [references/brand-and-ux.md](./references/brand-and-ux.md) — AAR visual tokens, native `light-dark()` theming & 4-beat Podcast Stage design
