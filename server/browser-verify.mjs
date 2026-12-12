import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire("/dependencies/package.json");
const { chromium } = require("playwright");
const { html, cases } = JSON.parse(readFileSync(0, "utf8"));

const policy =
  "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
  "img-src data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

function emitProgress(event) {
  process.stderr.write(`@@AAROS_STEP ${JSON.stringify(event)}\n`);
}

emitProgress({ kind: "chromium", status: "launch", message: "Launching isolated Chromium inside bwrap sandbox" });

const browser = await chromium.launch({
  executablePath: "/browser/chrome-headless-shell",
  headless: true
});

const checks = [];
const screenshots = [];

try {
  for (const [caseIdx, scenario] of cases.entries()) {
    emitProgress({
      kind: "chromium",
      status: "running",
      index: caseIdx + 1,
      total: cases.length,
      name: scenario.name,
      message: `Running check ${caseIdx + 1}/${cases.length}: ${scenario.name}`
    });

    const context = await browser.newContext({
      serviceWorkers: "block",
      viewport: { width: 1200, height: 780 }
    });
    context.setDefaultTimeout(2800);
    const page = await context.newPage();
    const runtimeErrors = [];
    page.on("pageerror", (err) => runtimeErrors.push(`The app raised a browser error: ${err.message}`));

    await context.route("**/*", async (route) => {
      const url = route.request().url();
      if (url === "https://aaros.invalid/") {
        return route.fulfill({
          contentType: "text/html",
          body:
            '<!doctype html><html style="margin:0;height:100%"><body style="margin:0;height:100%;overflow:hidden">' +
            '<iframe title="Artifact" sandbox="allow-scripts allow-forms" src="/artifact" style="border:0;width:100%;height:100%;display:block"></iframe>' +
            "</body></html>"
        });
      }
      if (url === "https://aaros.invalid/artifact") {
        return route.fulfill({
          contentType: "text/html",
          headers: { "content-security-policy": policy },
          body: html
        });
      }
      await route.abort();
    });

    try {
      await page.goto("https://aaros.invalid/", { timeout: 4500 });
      const app = page.frameLocator('iframe[title="Artifact"]');
      for (const [index, step] of scenario.steps.entries()) {
        const target = app.getByTestId(step.id);
        try {
          switch (step.action) {
            case "fill":
              await target.fill(step.value);
              break;
            case "select":
              await target.selectOption({ label: step.value });
              break;
            case "click":
              await target.click();
              break;
            case "contains": {
              const output = target.filter({ hasText: step.value });
              await output.waitFor({ state: "visible" });
              break;
            }
            default:
              throw new Error("Unknown check action");
          }
        } catch {
          throw new Error(
            `Browser check ${checks.length + 1} (${scenario.name}) failed at step ${index + 1} (${step.action} ${step.id}).`
          );
        }
      }
      if (runtimeErrors.length) throw new Error(runtimeErrors[0]);

      // Capture verified post-assertion visual proof screenshot inside the sandbox
      const shotBuf = await page.screenshot({ type: "jpeg", quality: 80 });
      screenshots.push({
        name: scenario.name,
        data: shotBuf.toString("base64")
      });
      checks.push(scenario.name);
      emitProgress({
        kind: "chromium",
        status: "pass",
        index: caseIdx + 1,
        total: cases.length,
        name: scenario.name,
        message: `Passed check ${caseIdx + 1}/${cases.length}: ${scenario.name}`
      });
    } finally {
      await context.close();
    }
  }
  console.log(JSON.stringify({ checks, screenshots, engine: "chromium" }));
} catch (error) {
  emitProgress({ kind: "chromium", status: "fail", message: error.message });
  console.log(JSON.stringify({ failure: error.message }));
  process.exitCode = 1;
} finally {
  await browser.close();
}
