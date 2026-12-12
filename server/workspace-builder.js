/**
 * AAROS Track B — Isolated Multi-File Git Workspace Engine & Live Preview Manager
 * Safely writes generated full-stack Node 24 + SQLite apps into data/workspaces/<jobId>/,
 * commits them to a real Git repository, runs real automated tests (node --test),
 * computes real git diffs, and manages on-demand local live preview servers.
 */

import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const WORKSPACES_DIR = resolve(__dirname, "..", "data", "workspaces");

const ALLOWED_PATH_RE = /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,120}$/;

function execFileAsync(cmd, args, { cwd, timeoutMs = 30_000, env = process.env } = {}) {
  return new Promise((resolveExec, rejectExec) => {
    execFile(cmd, args, { cwd, timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024, env }, (err, stdout, stderr) => {
      if (err && typeof err.code !== "number") {
        // Timeout or spawn error
        return rejectExec(err);
      }
      resolveExec({
        code: err ? err.code : 0,
        stdout: String(stdout || ""),
        stderr: String(stderr || "")
      });
    });
  });
}

export function workspaceDirFor(jobId) {
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) throw new Error("Invalid workspace job ID.");
  return join(WORKSPACES_DIR, jobId);
}

export function sanitizeWorkspaceFiles(files) {
  if (!Array.isArray(files) || files.length < 3 || files.length > 20) {
    throw new Error("Workspace bundle must include between 3 and 20 files.");
  }
  const seen = new Set();
  const clean = [];
  let totalBytes = 0;

  for (const file of files) {
    const rawPath = typeof file?.path === "string" ? file.path.trim().replace(/^\/+/, "") : "";
    const content = typeof file?.content === "string" ? file.content : null;
    if (!rawPath || !ALLOWED_PATH_RE.test(rawPath) || rawPath.includes("..") || rawPath.startsWith(".git")) {
      throw new Error(`Invalid workspace file path: ${rawPath}`);
    }
    if (content === null) {
      throw new Error(`Missing content for file: ${rawPath}`);
    }
    const norm = normalize(rawPath);
    if (norm.startsWith("..") || seen.has(norm)) {
      throw new Error(`Duplicate or unsafe workspace file path: ${rawPath}`);
    }
    seen.add(norm);
    const bytes = Buffer.byteLength(content, "utf8");
    if (bytes > 40_000) throw new Error(`File ${norm} exceeds 40 KB limit.`);
    totalBytes += bytes;
    if (totalBytes > 160_000) throw new Error("Workspace bundle exceeds 160 KB total size.");
    clean.push({ path: norm, content, bytes });
  }

  if (!seen.has("package.json") || !seen.has("server.js")) {
    throw new Error("Workspace bundle must include package.json and server.js.");
  }
  const hasTest = clean.some((f) => f.path.startsWith("test/") && f.path.endsWith(".mjs"));
  if (!hasTest) {
    throw new Error("Workspace bundle must include at least one test/*.mjs file.");
  }
  return clean;
}

export async function initializeWorkspaceRepo(jobId, title) {
  const dir = workspaceDirFor(jobId);
  mkdirSync(dir, { recursive: true });
  if (!existsSync(join(dir, ".git"))) {
    await execFileAsync("git", ["init", "-b", "main"], { cwd: dir });
    await execFileAsync("git", ["config", "user.name", "AAROS Factory"], { cwd: dir });
    await execFileAsync("git", ["config", "user.email", "factory@aaros.local"], { cwd: dir });
    writeFileSync(join(dir, ".gitignore"), "data/\n*.db\n*.db-wal\n*.db-shm\nnode_modules/\n", "utf8");
    writeFileSync(join(dir, "README.md"), `# ${title}\n\nInitialized by AAROS Track B 3-Agent Code Factory.\n`, "utf8");
    await execFileAsync("git", ["add", "-A"], { cwd: dir });
    await execFileAsync("git", ["commit", "-m", "chore: initialize AAROS workspace baseline"], { cwd: dir });
  }
  return dir;
}

export async function writeAndTestWorkspace(jobId, title, files, { testArgs = ["--test"] } = {}) {
  const cleanFiles = sanitizeWorkspaceFiles(files);
  const dir = await initializeWorkspaceRepo(jobId, title);

  // Write generated files cleanly inside the isolated workspace
  for (const file of cleanFiles) {
    const abs = resolve(dir, file.path);
    if (!abs.startsWith(dir + "/")) {
      throw new Error(`Unsafe file target: ${file.path}`);
    }
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, file.content, "utf8");
  }

  // Run real automated test suite using Node 24
  const testFiles = cleanFiles.filter((f) => f.path.startsWith("test/") && f.path.endsWith(".mjs")).map((f) => f.path);
  const testRes = await execFileAsync(process.execPath, [...testArgs, ...testFiles], {
    cwd: dir,
    timeoutMs: 35_000,
    env: { ...process.env, NODE_ENV: "test", PORT: "0" }
  });

  const combinedLog = [testRes.stdout.trim(), testRes.stderr.trim()].filter(Boolean).join("\n");
  if (testRes.code !== 0) {
    // Roll back working tree on failed tests so repo stays clean
    await execFileAsync("git", ["checkout", "--", "."], { cwd: dir }).catch(() => {});
    await execFileAsync("git", ["clean", "-fd"], { cwd: dir }).catch(() => {});
    const err = new Error(`Workspace tests failed (exit ${testRes.code}):\n${combinedLog.slice(-1600)}`);
    err.testLog = combinedLog;
    throw err;
  }

  // Commit verified code to real Git history
  await execFileAsync("git", ["add", "-A"], { cwd: dir });
  const statusRes = await execFileAsync("git", ["status", "--porcelain"], { cwd: dir });
  if (statusRes.stdout.trim()) {
    await execFileAsync("git", ["commit", "-m", `feat: AAROS verified build for ${title.slice(0, 60)}`], { cwd: dir });
  }

  const headRes = await execFileAsync("git", ["rev-parse", "HEAD"], { cwd: dir });
  const commit = headRes.stdout.trim();
  const statRes = await execFileAsync("git", ["show", "--stat", "--format=", "HEAD"], { cwd: dir });
  const diffRes = await execFileAsync("git", ["show", "--format=", "HEAD"], { cwd: dir });

  // Extract pass count from node --test summary
  const passMatch = combinedLog.match(/# pass (\d+)|ℹ pass (\d+)/);
  const failMatch = combinedLog.match(/# fail (\d+)|ℹ fail (\d+)/);
  const passed = Number(passMatch?.[1] || passMatch?.[2] || testFiles.length);
  const failed = Number(failMatch?.[1] || failMatch?.[2] || 0);

  return {
    dir,
    commit,
    files: cleanFiles.map((f) => ({ path: f.path, bytes: f.bytes })),
    diffStat: statRes.stdout.trim(),
    diff: diffRes.stdout.slice(0, 48_000),
    testLog: combinedLog.slice(0, 12_000),
    testSummary: `${passed} passing, ${failed} failing`
  };
}

export function readWorkspaceFile(jobId, relPath) {
  const dir = workspaceDirFor(jobId);
  const clean = normalize(String(relPath || "").replace(/^\/+/, ""));
  if (!clean || !ALLOWED_PATH_RE.test(clean) || clean.includes("..")) {
    throw new Error("Invalid file path.");
  }
  const abs = resolve(dir, clean);
  if (!abs.startsWith(dir + "/") || !existsSync(abs) || !statSync(abs).isFile()) {
    return null;
  }
  return readFileSync(abs, "utf8");
}

/**
 * Manages live preview servers for built full-stack workspaces (max 3 concurrent, auto-cleaned on shutdown).
 */
export class WorkspacePreviewManager {
  constructor() {
    this.running = new Map(); // jobId -> { child, port, url, startedAt, logs }
  }

  getStatus(jobId) {
    const entry = this.running.get(jobId);
    if (!entry) return { running: false, url: null, port: null };
    return {
      running: true,
      url: entry.url,
      port: entry.port,
      startedAt: entry.startedAt
    };
  }

  async start(jobId) {
    const existing = this.running.get(jobId);
    if (existing) return this.getStatus(jobId);

    const dir = workspaceDirFor(jobId);
    const serverFile = join(dir, "server.js");
    if (!existsSync(serverFile)) {
      throw new Error("This workspace does not have a runnable server.js yet.");
    }

    // Evict oldest preview if >= 3 already running
    if (this.running.size >= 3) {
      const oldestKey = this.running.keys().next().value;
      this.stop(oldestKey);
    }

    // Pick a clean port in 4210..4289
    const usedPorts = new Set([...this.running.values()].map((e) => e.port));
    let port = 4210;
    while (usedPorts.has(port) && port < 4290) port++;

    const child = spawn(process.execPath, ["server.js"], {
      cwd: dir,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        PORT: String(port),
        HOST: "127.0.0.1",
        DB_PATH: join(dir, "data", "app.db")
      }
    });

    const url = `http://127.0.0.1:${port}`;
    const entry = { child, port, url, startedAt: Date.now(), logs: "" };
    this.running.set(jobId, entry);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (d) => {
      entry.logs = (entry.logs + d).slice(-4000);
    });
    child.stderr.on("data", (d) => {
      entry.logs = (entry.logs + d).slice(-4000);
    });
    child.on("exit", () => {
      if (this.running.get(jobId)?.child === child) {
        this.running.delete(jobId);
      }
    });

    // Wait up to 4s for HTTP readiness
    const deadline = Date.now() + 4500;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        this.running.delete(jobId);
        throw new Error(`Workspace server exited early: ${entry.logs.slice(-300) || "no output"}`);
      }
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(600) });
        if (res.status < 500) {
          return this.getStatus(jobId);
        }
      } catch {
        /* still starting */
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    return this.getStatus(jobId);
  }

  stop(jobId) {
    const entry = this.running.get(jobId);
    if (!entry) return { running: false, url: null, port: null };
    this.running.delete(jobId);
    try {
      process.kill(-entry.child.pid, "SIGTERM");
    } catch {
      try {
        entry.child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
    }
    return { running: false, url: null, port: null };
  }

  stopAll() {
    for (const jobId of [...this.running.keys()]) {
      this.stop(jobId);
    }
  }
}

export function cleanWorkspaceDir(jobId) {
  const dir = workspaceDirFor(jobId);
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
}
