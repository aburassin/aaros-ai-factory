/**
 * Direct 3-Agent Orchestrator for AAROS Standalone (Track A — Next-Gen App Factory)
 * Runs Codex (chatgpt), Claude (claude + sandboxed Chromium build with live streaming checks
 * & screenshot capture), and Neon (agy) directly from the Node server.
 */

import { spawn, execFile } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { aarAdvance, aarBusinessCase, aarPositions, aarText } from "../shared/workflow.js";
import { prototypeSpec } from "../shared/prototype.js";
import {
  BROWSER_BRIEF,
  CODEX_AUDIT_BRIEF,
  NEON_BLUEPRINT_BRIEF,
  WORKSPACE_BRIEF,
  buildBrowserSchema,
  buildProviderSchema,
  buildRequestPrompt,
  buildWorkspaceSchema,
  normalizeBrowserCasePlan
} from "./prompts.js";
import { containsCredential } from "./security.js";
import { writeAndTestWorkspace } from "./workspace-builder.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ARTIFACTS_DIR = resolve(__dirname, "..", "data", "artifacts");
export const RUNNER_LEASE_MS = 300_000;
const ROLES = ["chatgpt", "claude", "neon"];
const PROGRAMS = { chatgpt: "codex", claude: "claude", neon: "agy" };
const CUSTOM_CMD_ENV = {
  chatgpt: "AAROS_STRATEGIST_CMD",
  claude: "AAROS_BUILDER_CMD",
  neon: "AAROS_DELIVERY_CMD"
};
const ROLE_LABELS = {
  chatgpt: "Strategist",
  claude: "Builder",
  neon: "Delivery Lead"
};

function parseCustomCmd(envKey) {
  const raw = (process.env[envKey] || "").trim();
  if (!raw) return null;
  const parts = raw.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
  const cleaned = parts.map((p) => p.replace(/^["']|["']$/g, ""));
  return cleaned.length ? { cmd: cleaned[0], args: cleaned.slice(1), raw } : null;
}

const NEON_SETTINGS = {
  agentMode: "plan",
  toolPermission: "request-review",
  allowNonWorkspaceAccess: false,
  permissions: {
    deny: [
      "command(*)",
      "unsandboxed(*)",
      "read_file(*)",
      "write_file(*)",
      "read_url(*)",
      "execute_url(*)",
      "download_url(*)",
      "mcp(*)"
    ]
  }
};

function whichBinary(name) {
  const dirs = (process.env.PATH || "").split(":").filter(Boolean);
  for (const dir of dirs) {
    const candidate = join(dir, name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function detectBrowserRuntime() {
  const home = homedir();
  const pwCache = join(home, ".cache", "ms-playwright");
  let chromeDir = null;
  if (existsSync(pwCache)) {
    const matches = readdirSync(pwCache)
      .filter((d) => d.startsWith("chromium_headless_shell-"))
      .sort()
      .map((d) => join(pwCache, d, "chrome-headless-shell-linux64", "chrome-headless-shell"))
      .filter((p) => existsSync(p));
    if (matches.length) chromeDir = dirname(matches[matches.length - 1]);
  }

  const candidateNodeModules = [
    process.env.AAROS_PLAYWRIGHT_DIR,
    join(home, ".local", "state", "aaros-factory", "browser-test", "node_modules"),
    join(__dirname, "..", "node_modules")
  ].filter(Boolean);

  const dependencies = candidateNodeModules.find((dir) => existsSync(join(dir, "playwright", "package.json"))) || null;
  const sysroot = join(home, ".local", "state", "aaros-factory", "browser-test", "sysroot", "usr", "lib");
  const harness = resolve(__dirname, "browser-verify.mjs");
  const bwrap = whichBinary("bwrap");
  const nodeBin = realpathSync(process.execPath);

  if (!chromeDir || !dependencies || !existsSync(harness) || !bwrap) return null;
  return {
    chromeDir,
    dependencies,
    libraryRoot: existsSync(sysroot) ? sysroot : null,
    harness,
    bwrap,
    nodeBin
  };
}

function checkAgySignedIn(agyPath) {
  return new Promise((resolveCheck) => {
    execFile(agyPath, ["usage", "--json"], { timeout: 5000 }, (error) => {
      resolveCheck(!error);
    });
  });
}

function spawnWithTimeout(
  cmd,
  args,
  { cwd, stdinText = null, timeoutMs = 155_000, activeChildren = null, onStderrLine = null } = {}
) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(cmd, args, {
      cwd,
      detached: true,
      stdio: ["pipe", "pipe", "pipe"]
    });
    activeChildren?.add(child);

    let stdout = "";
    let stderr = "";
    let stderrBuf = "";
    let settled = false;

    const killGroup = () => {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        try {
          child.kill("SIGKILL");
        } catch {
          /* already exited */
        }
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killGroup();
      const err = new Error(`Timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
      err.code = "TIMEOUT";
      rejectRun(err);
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      if (onStderrLine) {
        stderrBuf += chunk;
        const lines = stderrBuf.split(/\r?\n/);
        stderrBuf = lines.pop() ?? "";
        for (const line of lines) {
          if (line.trim()) onStderrLine(line);
        }
      }
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      activeChildren?.delete(child);
      rejectRun(err);
    });

    child.on("close", (code) => {
      activeChildren?.delete(child);
      if (onStderrLine && stderrBuf.trim()) onStderrLine(stderrBuf);
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveRun({ code: code ?? 1, stdout, stderr });
    });

    if (stdinText !== null) {
      child.stdin.end(stdinText, "utf8");
    } else {
      child.stdin.end();
    }
  });
}

export async function runSandboxedChromium(
  html,
  cases,
  runtime = detectBrowserRuntime(),
  activeChildren = null,
  onProgress = null
) {
  if (!runtime) {
    throw new Error("The isolated Chromium test environment is not available on this host.");
  }
  const args = [
    "--unshare-all",
    "--die-with-parent",
    "--new-session",
    "--clearenv",
    "--ro-bind", "/usr", "/usr",
    "--symlink", "usr/lib", "/lib",
    "--symlink", "usr/lib64", "/lib64",
    "--dev", "/dev",
    "--proc", "/proc",
    "--tmpfs", "/tmp",
    "--dir", "/etc",
    "--ro-bind", "/etc/fonts", "/etc/fonts",
    "--ro-bind-try", "/etc/ld.so.cache", "/etc/ld.so.cache",
    "--ro-bind", runtime.chromeDir, "/browser",
    "--ro-bind", runtime.dependencies, "/dependencies/node_modules",
    "--ro-bind", runtime.harness, "/browser_test.mjs",
    "--ro-bind", runtime.nodeBin, "/test-node",
    "--setenv", "HOME", "/tmp",
    "--setenv", "PATH", "/usr/bin",
    "--chdir", "/tmp"
  ];
  if (runtime.libraryRoot) {
    args.push(
      "--ro-bind", runtime.libraryRoot, "/browser-libraries",
      "--setenv", "LD_LIBRARY_PATH", "/browser-libraries/x86_64-linux-gnu:/browser-libraries/aarch64-linux-gnu"
    );
  }
  args.push("/test-node", "/browser_test.mjs");

  let result;
  try {
    result = await spawnWithTimeout(runtime.bwrap, args, {
      stdinText: JSON.stringify({ html, cases }),
      timeoutMs: 36_000,
      activeChildren,
      onStderrLine: (line) => {
        if (line.startsWith("@@AAROS_STEP ")) {
          try {
            onProgress?.(JSON.parse(line.slice("@@AAROS_STEP ".length)));
          } catch {
            /* ignore malformed line */
          }
        }
      }
    });
  } catch (err) {
    if (err.code === "TIMEOUT") {
      throw new Error("The isolated browser checks timed out.");
    }
    throw new Error("The isolated browser test environment did not start.");
  }

  let proof;
  try {
    proof = JSON.parse(result.stdout.trim());
  } catch {
    throw new Error("The isolated browser test environment did not start.");
  }
  if (result.code !== 0 || proof.engine !== "chromium") {
    throw new Error(proof.failure || "The isolated browser checks failed.");
  }
  return proof;
}

export function saveArtifactScreenshots(runId, rawScreenshots = []) {
  if (!Array.isArray(rawScreenshots) || !rawScreenshots.length) return [];
  const dir = join(ARTIFACTS_DIR, runId);
  mkdirSync(dir, { recursive: true });
  const saved = [];
  for (let i = 0; i < rawScreenshots.length; i++) {
    const item = rawScreenshots[i];
    if (!item?.data || typeof item.data !== "string") continue;
    const filename = `check-${i}.jpg`;
    writeFileSync(join(dir, filename), Buffer.from(item.data, "base64"));
    saved.push({ index: i, name: String(item.name || `Check ${i + 1}`).slice(0, 140) });
  }
  return saved;
}

export class AgentOrchestrator {
  constructor(db, hub, { autoStart = true, executeOverride = null } = {}) {
    this.db = db;
    this.hub = hub;
    this.executeOverride = executeOverride;
    this.enabled = true;
    this.inFlight = new Map();
    this.activeChildren = new Set();
    this.jobLogs = new Map(); // jobId -> Array<{ at, elapsedMs, level, role, station, message }>
    this.status = {
      roles: [],
      browserBuild: false,
      seen: 0,
      agents: {
        chatgpt: { role: "chatgpt", label: "Codex · ChatGPT", cli: "codex", path: null, online: false, reason: "Checking..." },
        claude: { role: "claude", label: "Claude", cli: "claude", path: null, online: false, browserBuild: false, reason: "Checking..." },
        neon: { role: "neon", label: "Neon · Antigravity", cli: "agy", path: null, online: false, reason: "Checking..." }
      }
    };
    this._healthTimer = null;
    this._sweepTimer = null;
    this._stopped = false;

    if (autoStart) {
      this.start();
    }
  }

  emitRunLog(jobId, runId, role, station, startedAt, level, message) {
    const entry = {
      at: Date.now(),
      elapsedMs: Math.max(0, Date.now() - startedAt),
      level, // "info" | "step" | "pass" | "error"
      role,
      station: station || "assignment",
      runId,
      message
    };
    const list = this.jobLogs.get(jobId) || [];
    list.push(entry);
    if (list.length > 60) list.shift();
    this.jobLogs.set(jobId, list);
    this.hub?.broadcast("run:log", { jobId, ...entry });
  }

  getJobLogs(jobId) {
    return this.jobLogs.get(jobId) || [];
  }

  start() {
    this._stopped = false;
    this.refreshHealth().then(() => this.trigger()).catch(() => {});
    this._healthTimer = setInterval(() => {
      this.refreshHealth().then(() => this.trigger()).catch(() => {});
    }, 60_000);
    this._healthTimer.unref?.();

    this._sweepTimer = setInterval(() => {
      this.trigger();
    }, 4_000);
    this._sweepTimer.unref?.();
  }

  stop() {
    this._stopped = true;
    clearInterval(this._healthTimer);
    clearInterval(this._sweepTimer);
    for (const child of this.activeChildren) {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        try {
          child.kill("SIGKILL");
        } catch {
          /* ignore */
        }
      }
    }
    this.activeChildren.clear();
  }

  async refreshHealth() {
    const customStrat = parseCustomCmd(CUSTOM_CMD_ENV.chatgpt);
    const customBuild = parseCustomCmd(CUSTOM_CMD_ENV.claude);
    const customDeliv = parseCustomCmd(CUSTOM_CMD_ENV.neon);

    const codexPath = customStrat ? whichBinary(customStrat.cmd) || (existsSync(customStrat.cmd) ? customStrat.cmd : null) : whichBinary(PROGRAMS.chatgpt);
    const claudePath = customBuild ? whichBinary(customBuild.cmd) || (existsSync(customBuild.cmd) ? customBuild.cmd : null) : whichBinary(PROGRAMS.claude);
    const agyPath = customDeliv ? whichBinary(customDeliv.cmd) || (existsSync(customDeliv.cmd) ? customDeliv.cmd : null) : whichBinary(PROGRAMS.neon);
    const browserRt = detectBrowserRuntime();

    let neonOnline = false;
    let neonReason = `Set ${CUSTOM_CMD_ENV.neon} or install a delivery CLI on PATH`;
    if (customDeliv && agyPath) {
      neonOnline = true;
      neonReason = `Connected via ${customDeliv.raw}`;
    } else if (agyPath) {
      neonOnline = await checkAgySignedIn(agyPath);
      neonReason = neonOnline ? "Connected and ready" : "Installed — sign in to enable Delivery Lead";
    }

    const prevRoles = this.status.roles.join(",");
    const prevBrowser = this.status.browserBuild;

    this.status = {
      seen: Date.now(),
      browserBuild: Boolean(claudePath && browserRt),
      roles: [
        ...(codexPath ? ["chatgpt"] : []),
        ...(claudePath ? ["claude"] : []),
        ...(neonOnline ? ["neon"] : [])
      ],
      agents: {
        chatgpt: {
          role: "chatgpt",
          label: ROLE_LABELS.chatgpt,
          cli: customStrat ? customStrat.cmd : PROGRAMS.chatgpt,
          path: codexPath,
          online: Boolean(codexPath),
          busy: this.inFlight.has("chatgpt"),
          activeRun: this.inFlight.get("chatgpt") || null,
          reason: codexPath
            ? customStrat ? `Connected via ${customStrat.raw}` : "Connected and ready"
            : `Set ${CUSTOM_CMD_ENV.chatgpt} or install a Strategist CLI`
        },
        claude: {
          role: "claude",
          label: ROLE_LABELS.claude,
          cli: customBuild ? customBuild.cmd : PROGRAMS.claude,
          path: claudePath,
          online: Boolean(claudePath),
          browserBuild: Boolean(claudePath && browserRt),
          busy: this.inFlight.has("claude"),
          activeRun: this.inFlight.get("claude") || null,
          reason: !claudePath
            ? `Set ${CUSTOM_CMD_ENV.claude} or install a Builder CLI`
            : browserRt
              ? customBuild ? `Connected via ${customBuild.raw} + Chromium sandbox` : "Connected with isolated Chromium sandbox"
              : "Connected (Chromium sandbox unavailable)"
        },
        neon: {
          role: "neon",
          label: ROLE_LABELS.neon,
          cli: customDeliv ? customDeliv.cmd : PROGRAMS.neon,
          path: agyPath,
          online: neonOnline,
          busy: this.inFlight.has("neon"),
          activeRun: this.inFlight.get("neon") || null,
          reason: neonReason
        }
      }
    };

    if (prevRoles !== this.status.roles.join(",") || prevBrowser !== this.status.browserBuild) {
      this.hub?.broadcast("agents:status", this.getPublicStatus());
    }
    return this.getPublicStatus();
  }

  getPublicStatus() {
    const now = Date.now();
    const agents = {};
    for (const role of ROLES) {
      agents[role] = {
        ...this.status.agents[role],
        busy: this.inFlight.has(role),
        activeRun: this.inFlight.get(role) || null
      };
    }
    return {
      enabled: this.enabled,
      roles: this.status.roles,
      browserBuild: this.status.browserBuild,
      seen: this.status.seen || now,
      agents
    };
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    this.hub?.broadcast("agents:status", this.getPublicStatus());
    if (this.enabled) this.trigger();
    return this.getPublicStatus();
  }

  trigger() {
    if (this._stopped || !this.enabled) return;
    for (const role of this.status.roles) {
      if (this.inFlight.has(role)) continue;
      const claimed = this.claimNextForRole(role);
      if (claimed) {
        const startedAt = Date.now();
        this.inFlight.set(role, {
          runId: claimed.id,
          jobId: claimed.job_id,
          station: claimed.station || "assignment",
          startedAt
        });
        this.hub?.broadcast("agents:status", this.getPublicStatus());
        this.hub?.broadcast("job:updated", { jobId: claimed.job_id, runId: claimed.id, status: "running" });

        this._executeAndFinish(claimed, startedAt)
          .catch(() => {})
          .finally(() => {
            this.inFlight.delete(role);
            this.hub?.broadcast("agents:status", this.getPublicStatus());
            if (!this._stopped && this.enabled) {
              setImmediate(() => this.trigger());
            }
          });
      }
    }
  }

  claimNextForRole(role) {
    const now = Date.now();
    const browserOk = role === "claude" && this.status.browserBuild ? 1 : 0;
    const lease = randomUUID();

    return this.db.transaction(() => {
      const candidate = this.db.get(
        `SELECT r.id, r.job_id, r.revision, r.role, r.ask, r.factory_station
         FROM runs r
         JOIN jobs j ON j.id = r.job_id AND j.revision = r.revision
         LEFT JOIN factory_projects f ON f.job_id = r.job_id AND f.revision = r.revision
         WHERE j.archived = 0
           AND r.status = 'queued'
           AND r.role = ?
           AND (r.factory_station IS NULL OR f.state = CASE WHEN r.factory_station IN ('handoff', 'browser', 'workspace') THEN 'build' ELSE r.factory_station END)
           AND (r.factory_station IS NOT 'browser' OR ?)
         ORDER BY CASE j.priority WHEN 'High' THEN 0 WHEN 'Normal' THEN 1 ELSE 2 END, r.created ASC
         LIMIT 1`,
        role,
        browserOk
      );
      if (!candidate) return null;

      const updated = this.db.run(
        "UPDATE runs SET status = 'running', lease = ?, lease_until = ? WHERE id = ? AND status = 'queued'",
        lease,
        now + RUNNER_LEASE_MS,
        candidate.id
      );
      if (updated.changes !== 1) return null;

      const job = this.db.get(
        "SELECT title, brief, stage, acceptance, decision FROM jobs WHERE id = ? AND revision = ? AND archived = 0",
        candidate.job_id,
        candidate.revision
      );
      if (!job) return null;

      const prior = this.db.all(
        `SELECT role, substr(CASE WHEN factory_station = 'browser' THEN json_extract(result, '$.summary') ELSE result END, 1, 3000) AS result
         FROM runs WHERE job_id = ? AND revision = ? AND status = 'completed' ORDER BY finished DESC LIMIT 3`,
        candidate.job_id,
        candidate.revision
      );

      const project = candidate.factory_station
        ? this.db.get("SELECT workflow FROM factory_projects WHERE job_id = ?", candidate.job_id)
        : null;
      const flow = project?.workflow ? JSON.parse(project.workflow) : null;

      return {
        id: candidate.id,
        job_id: candidate.job_id,
        revision: candidate.revision,
        lease,
        role: candidate.role,
        ask: candidate.ask,
        station: candidate.factory_station,
        ...job,
        prior,
        workflow: flow
          ? {
              version: flow.version,
              mode: flow.mode,
              direction: flow.direction,
              plan: flow.plan,
              ...(candidate.factory_station === "architect"
                ? { analysis: flow.analysis }
                : candidate.factory_station === "browser" && flow.analysis
                  ? { requirements: flow.analysis.requirements }
                  : {})
            }
          : null
      };
    });
  }

  async _executeAndFinish(run, startedAt) {
    const label = run.role === "chatgpt" ? "Codex" : run.role === "claude" ? "Claude" : "Neon";
    const stationLabel = run.station || "assignment";
    this.emitRunLog(run.job_id, run.id, run.role, run.station, startedAt, "info", `Claimed ${stationLabel} · dispatching ${label}`);

    let heartbeatTick = 0;
    const ticker = setInterval(() => {
      heartbeatTick++;
      if (heartbeatTick % 2 === 1) {
        const secs = Math.round((Date.now() - startedAt) / 1000);
        this.emitRunLog(run.job_id, run.id, run.role, run.station, startedAt, "info", `${label} working on ${stationLabel}… (${secs}s elapsed)`);
      }
    }, 6000);
    ticker.unref?.();

    let outcome;
    try {
      if (this.executeOverride) {
        outcome = await this.executeOverride(run);
      } else if (run.station === "browser") {
        const result = await this._runBrowserBuild(run, startedAt);
        outcome = { ok: true, result };
      } else if (run.station === "workspace") {
        const result = await this._runWorkspaceBuild(run, startedAt);
        outcome = { ok: true, result };
      } else {
        const prompt = buildRequestPrompt(run);
        const schema = buildProviderSchema(run);
        const result = await this.runProvider(run.role, prompt, { schema });
        outcome = { ok: true, result };
      }
    } catch (error) {
      outcome = { ok: false, result: error?.message || "The local provider failed to return an answer." };
    } finally {
      clearInterval(ticker);
    }

    const done = this.completeRun(run.id, run.lease, outcome.ok, outcome.result);
    this.emitRunLog(
      run.job_id,
      run.id,
      run.role,
      run.station,
      startedAt,
      done.status === "completed" ? "pass" : "error",
      done.status === "completed"
        ? `${label} completed ${stationLabel} in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`
        : `${label} ${stationLabel} failed: ${outcome.result.slice(0, 140)}`
    );
  }

  async runProvider(role, prompt, { schema = null, timeoutMs = 175_000, limit = 14000 } = {}) {
    const custom = parseCustomCmd(CUSTOM_CMD_ENV[role]);
    const bin = custom
      ? whichBinary(custom.cmd) || (existsSync(custom.cmd) ? custom.cmd : null)
      : whichBinary(PROGRAMS[role]);
    if (!bin) {
      throw new Error(`No CLI configured for ${ROLE_LABELS[role] || role}. Set ${CUSTOM_CMD_ENV[role]} or add ${PROGRAMS[role]} to PATH.`);
    }

    const workDir = mkdtempSync(join(tmpdir(), "aaros-run-"));
    try {
      let args = [];
      let stdinText = null;
      const replyPath = join(workDir, "reply.txt");

      if (custom) {
        // Generic BYOM adapter: pass prompt on stdin (including JSON schema guidance when required)
        args = [...custom.args];
        stdinText = schema
          ? `${prompt}\n\nReturn ONLY valid JSON matching this schema:\n${JSON.stringify(schema)}`
          : prompt;
      } else if (role === "neon") {
        args = [
          "--mode", "plan",
          "--sandbox",
          "--disable-slash-commands",
          "--settings", JSON.stringify(NEON_SETTINGS),
          "--print-timeout", `${Math.max(30, Math.floor(timeoutMs / 1000) - 10)}s`,
          "--print", prompt
        ];
      } else if (role === "chatgpt") {
        args = [
          "exec",
          "--ignore-user-config",
          "--ignore-rules",
          "--sandbox", "read-only",
          "--ephemeral",
          "--skip-git-repo-check",
          "--disable", "shell_tool",
          "--disable", "plugins",
          "--disable", "tool_search",
          "--disable", "tool_suggest",
          "--output-last-message", replyPath
        ];
        if (schema) {
          const schemaPath = join(workDir, "schema.json");
          writeFileSync(schemaPath, JSON.stringify(schema), "utf8");
          args.push("--output-schema", schemaPath);
        }
        args.push("-");
        stdinText = prompt;
      } else {
        args = [
          "-p",
          "--tools", "",
          "--strict-mcp-config",
          "--mcp-config", '{"mcpServers":{}}',
          "--setting-sources", "",
          "--no-session-persistence"
        ];
        if (schema) {
          args.push("--effort", "low", "--output-format", "json", "--json-schema", JSON.stringify(schema));
        }
        stdinText = prompt;
      }

      let proc;
      try {
        proc = await spawnWithTimeout(bin, args, {
          cwd: workDir,
          stdinText,
          timeoutMs,
          activeChildren: this.activeChildren
        });
      } catch (err) {
        if (err.code === "TIMEOUT") {
          const timeoutErr = new Error(
            `${role.charAt(0).toUpperCase() + role.slice(1)} did not return a response within ${Math.round(timeoutMs / 1000)} seconds.`
          );
          timeoutErr.code = "TIMEOUT";
          throw timeoutErr;
        }
        throw new Error(`Could not start local ${role} CLI.`);
      }

      if (proc.code !== 0) {
        const diag = `${proc.stdout}\n${proc.stderr}`.toLowerCase();
        let hint = "Check the local CLI login and provider availability.";
        if (["rate limit", "quota", "too many requests", "credit"].some((w) => diag.includes(w))) {
          hint = "Provider quota or rate limit was reported. Check it before retrying.";
        } else if (diag.includes("not logged in") || diag.includes("unauthorized") || diag.includes("sign in")) {
          hint = `The local ${role} CLI needs sign-in.`;
        }
        throw new Error(hint);
      }

      let result = !custom && role === "chatgpt" && existsSync(replyPath) ? readFileSync(replyPath, "utf8") : proc.stdout;

      if (!custom && role === "claude" && schema) {
        try {
          const envelope = JSON.parse(proc.stdout);
          if (envelope.structured_output === undefined) throw new Error("Missing structured_output");
          result = JSON.stringify(envelope.structured_output);
        } catch {
          throw new Error("Claude did not return the required structured build output.");
        }
      }

      result = result.trim();
      if (!result) throw new Error("The provider returned an empty response.");
      if (result.length > limit && limit > 14000) {
        throw new Error("Claude's build exceeded the single-page artifact size. Narrow the scope and retry.");
      }
      return result.slice(0, limit);
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async _runBrowserBuild(run, startedAt) {
    const runtime = detectBrowserRuntime();
    if (!runtime) {
      throw new Error("The Claude browser build runner is missing its isolated Chromium test environment.");
    }

    const basePrompt =
      `${BROWSER_BRIEF}\n\nAuthorized job:\n` +
      JSON.stringify({
        title: run.title,
        idea: run.brief,
        workflow: run.workflow,
        prior: run.prior,
        ownerFeedback: run.ask
      });

    let feedback = "";
    const deadline = Date.now() + 270_000;
    const schema = buildBrowserSchema();
    let attempt = 0;

    for (const budgetSec of [180, 75]) {
      attempt++;
      const remainingSec = Math.floor((deadline - Date.now() - 36_000) / 1000);
      const timeoutSec = Math.min(budgetSec, remainingSec);
      if (timeoutSec < 15) break;

      this.emitRunLog(
        run.job_id,
        run.id,
        "claude",
        "browser",
        startedAt,
        "step",
        `Attempt ${attempt}/2 · Claude generating multi-record AAR×PDS v4 app`
      );

      let raw;
      try {
        raw = await this.runProvider("claude", basePrompt + feedback, {
          schema,
          timeoutMs: timeoutSec * 1000,
          limit: 64000
        });
      } catch (err) {
        if (err.code !== "TIMEOUT") throw err;
        feedback = ` ${err.message} No artifact was returned for browser verification.`;
        this.emitRunLog(run.job_id, run.id, "claude", "browser", startedAt, "error", err.message);
        continue;
      }

      let title;
      let summary;
      let html;
      let cases;
      try {
        const cleaned = raw.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, "");
        const output = JSON.parse(cleaned);
        if (output.blocked) {
          throw new Error("BLOCKED:Claude declined to implement the approved scope. Review the plan and submit a suitable scope.");
        }
        title = String(output.title || "").trim().slice(0, 100);
        summary = String(output.summary || "").trim().slice(0, 600);
        html = String(output.html || "").replace(/^\s*```(?:html)?\s*|\s*```\s*$/gi, "").trim();
        html = html.replace(/^<!doctype\s+html\s*>\s*/i, "");
        if (!title || !summary) throw new Error("Provide an artifact title and summary.");
        if (!/^<html(?:\s[^>]*|>)/i.test(html)) {
          throw new Error("The HTML field must start with <!doctype html> followed immediately by an <html> element.");
        }
        html = "<!doctype html>\n" + html;
        if (Buffer.byteLength(html, "utf8") > 48000) {
          throw new Error("The HTML field is too large. Keep it under 32000 characters.");
        }
        cases = normalizeBrowserCasePlan(output.cases);
      } catch (err) {
        if (err.message.startsWith("BLOCKED:")) {
          throw new Error(err.message.slice(8));
        }
        feedback = `\n\nThe previous output did not match the browser build format: ${err.message}`;
        this.emitRunLog(run.job_id, run.id, "claude", "browser", startedAt, "error", `Format check failed: ${err.message}`);
        continue;
      }

      this.emitRunLog(
        run.job_id,
        run.id,
        "claude",
        "browser",
        startedAt,
        "step",
        `Generated ${(Buffer.byteLength(html, "utf8") / 1024).toFixed(1)} KB app · running ${cases.length} isolated Chromium checks`
      );

      try {
        const proof = await runSandboxedChromium(html, cases, runtime, this.activeChildren, (stepEv) => {
          const lvl = stepEv.status === "pass" ? "pass" : stepEv.status === "fail" ? "error" : "step";
          this.emitRunLog(run.job_id, run.id, "claude", "browser", startedAt, lvl, stepEv.message);
        });
        const screenshots = saveArtifactScreenshots(run.id, proof.screenshots || []);
        const sha256 = createHash("sha256").update(html, "utf8").digest("hex");
        this.emitRunLog(
          run.job_id,
          run.id,
          "claude",
          "browser",
          startedAt,
          "pass",
          `Bound SHA-256 ${sha256.slice(0, 12)}… + ${screenshots.length} verification screenshots`
        );
        return JSON.stringify({
          title,
          summary,
          html,
          sha256,
          engine: proof.engine,
          checks: proof.checks,
          screenshots
        });
      } catch (err) {
        feedback = `\n\nThe prior build failed verification: ${err.message}`;
        this.emitRunLog(run.job_id, run.id, "claude", "browser", startedAt, "error", err.message);
        if (err.message.includes("environment did not start")) throw err;
        continue;
      }
    }

    throw new Error("Claude did not return a passing working build." + feedback.replace(/\n+/g, " "));
  }

  async _runWorkspaceBuild(run, startedAt) {
    // Stage 1: Neon (Antigravity) generates the scoped Engineering Blueprint & Test Contract
    let neonBlueprint = "Neon offline — proceeding directly from approved scope and design.";
    if (this.status.roles.includes("neon")) {
      this.emitRunLog(run.job_id, run.id, "neon", "workspace", startedAt, "step", "Agent 1/3 · Neon drafting SQLite schema, API & test blueprint");
      try {
        neonBlueprint = await this.runProvider(
          "neon",
          `${NEON_BLUEPRINT_BRIEF}\n\nJob:\n${JSON.stringify({
            title: run.title,
            idea: run.brief,
            workflow: run.workflow,
            ownerFeedback: run.ask
          })}`,
          { timeoutMs: 75_000, limit: 6000 }
        );
        this.emitRunLog(run.job_id, run.id, "neon", "workspace", startedAt, "pass", `Neon engineering blueprint ready (${neonBlueprint.length} chars)`);
      } catch (err) {
        neonBlueprint = `Neon blueprint skipped (${err.message}); using approved scope directly.`;
        this.emitRunLog(run.job_id, run.id, "neon", "workspace", startedAt, "info", neonBlueprint);
      }
    }

    // Stage 2: Claude generates multi-file Node 24 + SQLite codebase & we run real Git + node --test
    const basePrompt =
      `${WORKSPACE_BRIEF}\n\nAuthorized job & Neon Engineering Blueprint:\n` +
      JSON.stringify({
        title: run.title,
        idea: run.brief,
        workflow: run.workflow,
        neonBlueprint,
        ownerFeedback: run.ask
      });

    const schema = buildWorkspaceSchema();
    let feedback = "";
    let built = null;
    let meta = null;

    for (let attempt = 1; attempt <= 2; attempt++) {
      this.emitRunLog(
        run.job_id,
        run.id,
        "claude",
        "workspace",
        startedAt,
        "step",
        `Agent 2/3 · Claude building multi-file Node 24 + SQLite repo (attempt ${attempt}/2)`
      );

      let raw;
      try {
        raw = await this.runProvider("claude", basePrompt + feedback, {
          schema,
          timeoutMs: attempt === 1 ? 190_000 : 120_000,
          limit: 165_000
        });
      } catch (err) {
        if (err.code !== "TIMEOUT") throw err;
        feedback = `\n\nPrevious attempt timed out (${err.message}). Keep files concise and clean.`;
        this.emitRunLog(run.job_id, run.id, "claude", "workspace", startedAt, "error", err.message);
        continue;
      }

      let parsed;
      try {
        const cleaned = raw.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, "");
        parsed = JSON.parse(cleaned);
        if (parsed.blocked) {
          throw new Error("BLOCKED:Claude declined to implement the approved workspace scope.");
        }
        const title = String(parsed.title || run.title).trim().slice(0, 100);
        const summary = String(parsed.summary || "").trim().slice(0, 600);
        if (!summary || !Array.isArray(parsed.files)) {
          throw new Error("Missing summary or files array.");
        }
        meta = { title, summary };
      } catch (err) {
        if (err.message.startsWith("BLOCKED:")) throw new Error(err.message.slice(8));
        feedback = `\n\nInvalid workspace JSON: ${err.message}`;
        this.emitRunLog(run.job_id, run.id, "claude", "workspace", startedAt, "error", `Format check failed: ${err.message}`);
        continue;
      }

      this.emitRunLog(
        run.job_id,
        run.id,
        "claude",
        "workspace",
        startedAt,
        "step",
        `Writing ${parsed.files.length} files to isolated Git workspace & running node --test…`
      );

      try {
        built = await writeAndTestWorkspace(run.job_id, meta.title, parsed.files);
        this.emitRunLog(
          run.job_id,
          run.id,
          "claude",
          "workspace",
          startedAt,
          "pass",
          `Git commit ${built.commit.slice(0, 8)} · Tests passed (${built.testSummary})`
        );
        break;
      } catch (err) {
        feedback = `\n\nWorkspace build/test failed — fix all errors and return the corrected complete files:\n${err.message}`;
        this.emitRunLog(run.job_id, run.id, "claude", "workspace", startedAt, "error", err.message.split("\n")[0]);
        continue;
      }
    }

    if (!built || !meta) {
      throw new Error("The 3-Agent Code Factory could not produce a passing workspace build." + feedback.slice(0, 300));
    }

    // Stage 3: Independent second-model Code & Security Audit by Codex
    let codexAudit = "Independent audit skipped (Codex offline).";
    if (this.status.roles.includes("chatgpt")) {
      this.emitRunLog(run.job_id, run.id, "chatgpt", "workspace", startedAt, "step", "Agent 3/3 · Codex running independent audit on git diff & test receipt");
      try {
        codexAudit = await this.runProvider(
          "chatgpt",
          `${CODEX_AUDIT_BRIEF}\n\nCommit: ${built.commit}\nTest summary: ${built.testSummary}\n\nTest log:\n${built.testLog.slice(0, 3500)}\n\nGit diff:\n${built.diff.slice(0, 14000)}`,
          { timeoutMs: 75_000, limit: 4000 }
        );
        this.emitRunLog(run.job_id, run.id, "chatgpt", "workspace", startedAt, "pass", "Codex independent code & security audit recorded");
      } catch (err) {
        codexAudit = `Independent audit unavailable (${err.message}).`;
        this.emitRunLog(run.job_id, run.id, "chatgpt", "workspace", startedAt, "info", codexAudit);
      }
    }

    return JSON.stringify({
      title: meta.title,
      summary: meta.summary,
      commit: built.commit,
      files: built.files,
      diffStat: built.diffStat,
      diff: built.diff,
      testLog: built.testLog,
      testSummary: built.testSummary,
      neonBlueprint: neonBlueprint.slice(0, 3000),
      codexAudit: codexAudit.slice(0, 3000)
    });
  }

  completeRun(runId, lease, ok, rawResult) {
    const now = Date.now();
    let status = ok ? "completed" : "failed";
    let result = typeof rawResult === "string" ? rawResult.trim() : "";
    if (!result) {
      status = "failed";
      result = "The provider returned an empty response.";
    }
    if (containsCredential(result)) {
      status = "failed";
      result = "The assistant response was held because it appeared to include a credential.";
    }

    const updatedJobId = this.db.transaction(() => {
      const work = this.db.get(
        `SELECT r.*, f.state AS project_state, f.updated AS project_updated, f.workflow, f.revision AS active_revision
         FROM runs r
         LEFT JOIN factory_projects f ON r.job_id = f.job_id
         WHERE r.id = ? AND r.lease = ?`,
        runId,
        lease
      );
      if (!work) return null;
      if (work.status === "completed" || work.status === "failed") return work.job_id;
      if (work.status !== "running" || work.lease_until < now) return work.job_id;

      if (!work.factory_station) {
        this.db.run(
          "UPDATE runs SET status = ?, result = ?, finished = ? WHERE id = ? AND lease = ?",
          status,
          result.slice(0, 14000),
          now,
          runId,
          lease
        );
        return work.job_id;
      }

      const flow = work.workflow ? JSON.parse(work.workflow) : null;
      if (!flow) {
        this.db.run(
          "UPDATE runs SET status = ?, result = ?, finished = ? WHERE id = ? AND lease = ?",
          status,
          result.slice(0, 14000),
          now,
          runId,
          lease
        );
        return work.job_id;
      }

      const station = work.factory_station;
      const stepAction = {
        analyse: "analysisReady",
        architect: "designReady",
        review: "reviewReady",
        browser: "browserReady",
        workspace: "workspaceReady"
      }[station];
      const expectedState = station === "browser" || station === "workspace" ? "build" : station;
      let artifact;
      let workspace;
      let analysis;
      let proposal = "";

      if (status === "completed" && station === "analyse" && result.startsWith("{")) {
        try {
          analysis = aarBusinessCase(JSON.parse(result));
          result = [analysis.recommendation, analysis.tradeoff, analysis.decision].join("\n\n");
        } catch {
          status = "failed";
          result = "Analyze returned an incomplete business case. Retry to request the decision, journey and requirements.";
        }
      }

      if (status === "completed" && station === "browser") {
        try {
          const build = JSON.parse(result);
          const title = aarText(build.title, "Artifact title", 100);
          const summary = aarText(build.summary, "Artifact summary", 600);
          const html = aarText(build.html, "Artifact HTML", 48000);
          if (
            flow.mode !== "webapp" ||
            !/^<!doctype html>/i.test(html) ||
            build.engine !== "chromium" ||
            !Array.isArray(build.checks) ||
            build.checks.length < 2 ||
            build.checks.length > 6
          ) {
            throw new Error("Missing build evidence.");
          }
          const checks = [...new Set(build.checks.map((name) => aarText(name, "Browser check", 130)))];
          if (checks.length !== build.checks.length) throw new Error("Browser checks must be distinct.");
          const digest = createHash("sha256").update(html, "utf8").digest("hex");
          if (digest !== build.sha256) throw new Error("The test receipt does not match the artifact.");
          const screenshots = Array.isArray(build.screenshots) ? build.screenshots : [];
          artifact = { run: work.id, title, summary, sha256: digest, checks, screenshots };
        } catch {
          status = "failed";
          result = "The runner did not return an artifact with matching browser test evidence. Retry Claude.";
        }
      }

      if (status === "completed" && station === "workspace") {
        try {
          const ws = JSON.parse(result);
          const title = aarText(ws.title, "Workspace title", 100);
          const summary = aarText(ws.summary, "Workspace summary", 600);
          const commit = aarText(ws.commit, "Git commit SHA", 64);
          if (flow.mode !== "workspace" || !Array.isArray(ws.files) || ws.files.length < 3) {
            throw new Error("Incomplete workspace build.");
          }
          workspace = {
            run: work.id,
            title,
            summary,
            commit,
            files: ws.files,
            diffStat: String(ws.diffStat || "").slice(0, 2000),
            testSummary: String(ws.testSummary || "Passed").slice(0, 120),
            codexAudit: String(ws.codexAudit || "").slice(0, 3000),
            neonBlueprint: String(ws.neonBlueprint || "").slice(0, 3000)
          };
        } catch {
          status = "failed";
          result = "The 3-Agent Code Factory did not return a valid tested workspace build. Retry the build.";
        }
      }

      if (status === "completed" && station === "architect") {
        try {
          const design = JSON.parse(result.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, ""));
          if (typeof design.design !== "string" || !design.design.trim() || typeof design.delivery !== "string" || !design.delivery.trim()) {
            throw new Error("Missing design or plan.");
          }
          if (flow.mode === "prototype") {
            proposal = JSON.stringify(prototypeSpec(design.prototype));
          }
        } catch {
          status = "failed";
          result = "The assistant returned an incomplete design and delivery plan. Retry the design station.";
        }
      }

      const maxLen = station === "workspace" ? 120000 : station === "browser" ? 72000 : 14000;
      this.db.run(
        "UPDATE runs SET status = ?, result = ?, finished = ? WHERE id = ? AND lease = ?",
        status,
        result.slice(0, maxLen),
        now,
        runId,
        lease
      );

      if (status !== "completed" || !stepAction || flow.state !== expectedState || work.active_revision !== work.revision) {
        return work.job_id;
      }

      const next = aarAdvance(flow, stepAction, { role: work.role, artifact, workspace, analysis }, now);
      next.events.at(-1).recordedBy = "AAROS local orchestrator";
      const stamp = JSON.stringify(next);
      const changed = Math.max(work.project_updated + 1, now);

      this.db.run(
        `UPDATE factory_projects
         SET state = ?, workflow = ?, spec = CASE WHEN ? = '' THEN spec ELSE ? END, updated = ?
         WHERE job_id = ? AND revision = ? AND workflow = ?`,
        next.state,
        stamp,
        proposal,
        proposal,
        changed,
        work.job_id,
        work.revision,
        work.workflow
      );
      this.db.run(
        "UPDATE jobs SET stage = ?, updated = ? WHERE id = ? AND revision = ?",
        aarPositions[next.state],
        changed,
        work.job_id,
        work.revision
      );
      return work.job_id;
    });

    if (updatedJobId) {
      this.hub?.broadcast("job:updated", { jobId: updatedJobId, runId, status });
    }
    return { status, jobId: updatedJobId };
  }

  async probeRole(role) {
    if (!ROLES.includes(role)) {
      throw new Error("Unknown agent role.");
    }
    const token = "AAROS-" + randomBytes(6).toString("hex");
    const started = Date.now();
    try {
      const reply = await this.runProvider(
        role,
        `Reply with only the literal string ${token}. Use no tools and no punctuation.`,
        { timeoutMs: 45_000 }
      );
      const durationMs = Date.now() - started;
      return {
        role,
        verified: reply.trim() === token,
        matched: reply.includes(token),
        durationMs,
        replyPreview: reply.slice(0, 120)
      };
    } catch (err) {
      return {
        role,
        verified: false,
        matched: false,
        durationMs: Date.now() - started,
        error: err.message
      };
    }
  }
}
