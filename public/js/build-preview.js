const get = (id) => document.getElementById(id);
try {
  const saved = localStorage.getItem("aaros-color-scheme");
  if (["scheme-only-light", "scheme-light-dark", "scheme-only-dark"].includes(saved)) {
    document.documentElement.className = saved;
  }
} catch {
  /* ignore */
}

const id = new URLSearchParams(location.search).get("job");
const lightbox = get("preview-lightbox");
if (lightbox) {
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox || e.target.id === "preview-lightbox-close") lightbox.close();
  });
}

try {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id ?? "")) {
    throw new Error("Choose a job from AAROS.");
  }
  const base = `/api/factory/${id}`;
  get("back").href = `/#factory-run/${id}`;
  get("back").textContent = "← Back to live job";

  const response = await fetch(base, { cache: "no-store" });
  if (!response.ok) throw new Error("Unable to load the job artifact.");
  const job = await response.json();
  const artifact = job.workflow?.artifact;
  if (!artifact || job.current_revision !== job.revision) {
    throw new Error("This job is waiting for a Chromium-verified build.");
  }

  get("title").textContent = artifact.title;
  get("status").textContent =
    artifact.summary +
    (job.workflow.state === "build_done"
      ? " Accepted for private delivery."
      : " Ready for business acceptance on the live job.");

  get("checks").replaceChildren(
    ...artifact.checks.map((name) => {
      const li = document.createElement("li");
      li.textContent = name;
      return li;
    })
  );
  get("revision").textContent = `Verified SHA-256: ${artifact.sha256}`;

  const screenshots = artifact.screenshots || [];
  if (screenshots.length) {
    const gallery = get("gallery");
    gallery.replaceChildren(
      ...screenshots.map((shot) => {
        const src = `${base}/screenshot?build=${encodeURIComponent(artifact.run)}&index=${shot.index}`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "proof-card";
        const img = document.createElement("img");
        img.src = src;
        img.alt = `Verified screenshot: ${shot.name}`;
        img.loading = "lazy";
        const meta = document.createElement("span");
        meta.className = "proof-card-meta";
        const badge = document.createElement("span");
        badge.className = "proof-pass-badge";
        badge.textContent = "✓ PASS";
        const strong = document.createElement("strong");
        strong.textContent = shot.name;
        meta.append(badge, strong);
        btn.append(img, meta);
        btn.addEventListener("click", () => {
          get("preview-lightbox-caption").textContent = shot.name;
          const full = get("preview-lightbox-img");
          full.src = src;
          full.alt = shot.name;
          lightbox.showModal();
        });
        return btn;
      })
    );
    get("gallery-wrap").hidden = false;
  }

  const iframe = get("app");
  iframe.src = `${base}/artifact?build=${encodeURIComponent(artifact.run)}`;
  get("frame-wrap").hidden = false;

  const sourceLink = get("source");
  sourceLink.href = `${base}/artifact?build=${encodeURIComponent(artifact.run)}&source=1`;
  sourceLink.hidden = false;
  get("verification").hidden = false;
} catch (error) {
  get("status").textContent = error.message;
}
