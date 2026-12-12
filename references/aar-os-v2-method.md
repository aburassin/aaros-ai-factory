# AAR OS v2 — Executive Operating Model

**AAR OS v2** (*Analyse · Architect · Realise*) is a 6-stage governed AI delivery model designed so an executive or delivery director can steer complex work from first idea to verified live software in **at most three prompts**.

## The 3-Prompt Executive Budget

| Prompt | Owner Action | Factory Responsibility |
| --- | --- | --- |
| **1 · Direction** | State the business outcome and a real example. | Frame the business case, map actors & exceptions into an end-to-end journey, and draft testable BRD requirements. |
| **2 · Decision** | Approve direction & scope (or delay, redirect, backlog). | Draft the operating design, optional specialist review, and lock a concrete acceptance example. |
| **3 · Acceptance** | Inspect observable evidence & live software; accept or return. | Execute automated tests, capture visual/Git proofs, run an independent audit, and wait for accountable sign-off. |

## The 6 Governed Milestones

| Phase | Station | Objective |
| --- | --- | --- |
| **Analyse** | **01 · Business case** | Ground the request in a real process, actors, assumptions, tradeoffs, and measurable outcome. |
| **Analyse** | **02 · Executive direction** | One clear recommendation with deciding evidence: `proceed`, `conclude`, `delay`, `backlog`, or `redirect`. |
| **Architect** | **03 · Operating design** | Map the workflow screens, handoffs, compliance/SoD rules, exceptions, and delivery plan. |
| **Architect** | **04 · Delivery plan** | Lock scope, target environment, accountable owner, and concrete acceptance case (plus optional Claude review). |
| **Realise** | **05 · Build & verify** | Build within scope, execute automated verification against an exact revision/SHA-256, and capture observable proof. |
| **Realise** | **06 · Go live & prove** | Separate release authorization from business acceptance, verify in live use, and complete operational handover. |

## Distinct Evidence States

Never conflate these states on a project record:
1. **Tested** — Automated checks and/or manual verification passed against a recorded revision.
2. **Accepted** — Accountable business owner signed off on the exact tested revision.
3. **Authorized** — Release authority approved the target environment and revision.
4. **Released** — Deployment reference recorded.
5. **Verified Live** — Representative workflow observed in live use with operational ownership transferred.
