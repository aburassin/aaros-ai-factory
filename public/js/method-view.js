/**
 * AAR OS v2 Method View (#method)
 */

import { aarStages } from "/shared/workflow.js";
import { esc } from "./api.js";
import { animateHandoffs, methodHandoffMarkup } from "./handoffs.js";

export function createMethodView({ view }) {
  let stopTour = null;

  function load() {
    stopTour?.();
    view.innerHTML = `
      <header class="page-header">
        <div>
          <span class="eyebrow">OPERATING MODEL</span>
          <h1>AAR OS v2 Method</h1>
          <p>Analyse, Architect and Realise — structured executive governance across three specialized AI agents.</p>
        </div>
        <a class="btn primary" href="#factory">Start AAROS job</a>
      </header>

      ${methodHandoffMarkup()}

      <section class="panel mb-18">
        <span class="eyebrow">THE 6 MILESTONES</span>
        <h2>Stage gates</h2>
        <div class="roles-grid">
          ${aarStages
            .map(
              (s) => `
              <article class="role-card">
                <span class="eyebrow">0${s.index + 1} · ${esc(s.phase)}</span>
                <h3>${esc(s.name)}</h3>
                <p>${esc(s.description)}</p>
              </article>`
            )
            .join("")}
        </div>
      </section>

      <section class="panel">
        <span class="eyebrow">ACCOUNTABILITY</span>
        <h2>How the team works</h2>
        <div class="roles-grid">
          <article class="role-card"><h3>Abdullah · Direction</h3><p>Sets the outcome, priority and scope. Resolves material tradeoffs and owner decisions.</p></article>
          <article class="role-card"><h3>Codex · Reasoning &amp; Design</h3><p>Frames the business case, end-to-end journey, BRD requirements and operating design.</p></article>
          <article class="role-card"><h3>Claude · Review &amp; Browser Builds</h3><p>Performs targeted specialist reviews and builds Chromium-verified interactive browser apps.</p></article>
          <article class="role-card"><h3>Neon · Engineering Delivery</h3><p>Owns scoped engineering handoffs, verification evidence and authorized follow-through.</p></article>
          <article class="role-card"><h3>Business Owner · Acceptance</h3><p>Confirms the representative acceptance example and accepts the exact tested revision.</p></article>
          <article class="role-card"><h3>Release Authority · Go Live</h3><p>Authorizes the target release separately from business acceptance and requires live proof.</p></article>
        </div>
      </section>
    `;
    const board = view.querySelector(".method-handoffs");
    if (board) stopTour = animateHandoffs(board, { live: false });
  }

  function destroy() {
    stopTour?.();
    stopTour = null;
  }

  return { load, destroy };
}
