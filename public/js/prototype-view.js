/**
 * Working Workflow Prototype interactive view.
 * Allows creating records, stepping through statuses, and selecting records as test/live evidence.
 */

import { api, esc } from "./api.js";

export function createPrototypeView({ view, report, setSelectedEvidence }) {
  let job = null;
  let data = null;

  function render() {
    const { spec, records } = data;
    const badge = job.workflow?.release ? "PRIVATE RELEASE" : "PRIVATE PREVIEW";
    view.innerHTML = `
      <header class="page-header">
        <div>
          <a class="btn subtle small mb-10" href="#factory-run/${esc(job.job_id)}">← Back to live job</a>
          <div><span class="eyebrow">${badge}</span></div>
          <h1>${esc(spec.name)}</h1>
          <p>${esc(spec.purpose)}</p>
        </div>
      </header>
      <div class="factory-grid">
        <section class="panel">
          <span class="eyebrow">NEW ENTRY</span>
          <h2>Add ${esc(spec.record)}</h2>
          <form id="proto-create-form">
            ${spec.fields
              .map(
                (f, i) => `
                <label>${esc(f.label)}
                  <input name="field-${i}" type="${esc(f.type)}" maxlength="500"${f.type === "number" ? ' step="any"' : ""}${
                    f.required ? " required" : ""
                  }>
                </label>`
              )
              .join("")}
            <button class="btn primary" type="submit">Create ${esc(spec.record)}</button>
          </form>
        </section>

        <section class="panel">
          <span class="eyebrow">RECORDS (${records.length})</span>
          <h2>Workflow queue</h2>
          ${
            records.length
              ? `<ul class="proto-records">${records
                  .map((row) => {
                    const canSelect =
                      job.workflow &&
                      row.state > 0 &&
                      ["build", "released"].includes(job.state) &&
                      (job.state !== "released" || row.created >= job.workflow.release.at);
                    return `
                    <li>
                      <span class="pill navy">${esc(spec.statuses[row.state])}</span>
                      <dl class="kv-grid mt-8">
                        ${spec.fields
                          .map((f, i) => `<div class="kv-item"><dt>${esc(f.label)}</dt><dd>${esc(row.fields[i] || "—")}</dd></div>`)
                          .join("")}
                      </dl>
                      <div class="action-bar">
                        ${[-1, 1]
                          .map((delta) =>
                            spec.statuses[row.state + delta]
                              ? `<button type="button" class="btn small" data-move-rec="${esc(row.id)}" data-next-state="${
                                  row.state + delta
                                }">Move to ${esc(spec.statuses[row.state + delta])}</button>`
                              : ""
                          )
                          .join("")}
                        ${
                          canSelect
                            ? `<button type="button" class="btn teal small" data-select-evidence="${esc(row.id)}">Select as ${
                                job.state === "released" ? "live evidence" : "test evidence"
                              }</button>`
                            : ""
                        }
                      </div>
                    </li>`;
                  })
                  .join("")}</ul>`
              : `<p class="muted">New records start in <strong>${esc(spec.statuses[0])}</strong>.</p>`
          }
        </section>
      </div>
    `;
  }

  async function load(jobId) {
    const [jobRes, protoRes] = await Promise.all([
      api(`/api/factory/${encodeURIComponent(jobId)}`),
      api(`/api/factory/${encodeURIComponent(jobId)}/prototype`)
    ]);
    job = jobRes;
    data = protoRes;
    render();
  }

  view.addEventListener("submit", async (event) => {
    const form = event.target.closest("#proto-create-form");
    if (!form || !job || !data) return;
    event.preventDefault();
    const btn = event.submitter;
    if (btn) btn.disabled = true;
    report("");
    try {
      const fd = new FormData(form);
      const fields = data.spec.fields.map((_, i) => String(fd.get(`field-${i}`) ?? ""));
      await api(`/api/factory/${job.job_id}/record`, "POST", { id: crypto.randomUUID(), fields });
      data = await api(`/api/factory/${job.job_id}/prototype`);
      render();
      report(`Created ${data.spec.record}.`);
    } catch (err) {
      report(err.message, true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  view.addEventListener("click", async (event) => {
    const moveBtn = event.target.closest("[data-move-rec]");
    if (moveBtn && job && data) {
      const rec = data.records.find((r) => r.id === moveBtn.dataset.moveRec);
      if (!rec) return;
      moveBtn.disabled = true;
      report("");
      try {
        await api(`/api/factory/${job.job_id}/record`, "PATCH", {
          id: rec.id,
          state: Number(moveBtn.dataset.nextState),
          updated: rec.updated
        });
        data = await api(`/api/factory/${job.job_id}/prototype`);
        render();
      } catch (err) {
        report(err.message, true);
      } finally {
        moveBtn.disabled = false;
      }
      return;
    }

    const evBtn = event.target.closest("[data-select-evidence]");
    if (evBtn && job) {
      setSelectedEvidence({ jobId: job.job_id, ref: `record:${evBtn.dataset.selectEvidence}` });
      location.hash = `#factory-run/${job.job_id}`;
    }
  });

  return { load };
}
