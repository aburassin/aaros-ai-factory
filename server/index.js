/**
 * AAROS Standalone HTTP Server
 * Serves the AAROS web app, shared ESM modules, REST API, and real-time SSE stream.
 */

import http from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { openDatabase } from "./db.js";
import { EventHub } from "./events.js";
import { AgentOrchestrator } from "./runner.js";
import { createApiHandler } from "./api.js";
import { APP_CSP, HttpError, NO_CACHE_HEADERS, requireSameOrigin } from "./security.js";
import { WorkspacePreviewManager } from "./workspace-builder.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, "..");
const PUBLIC_DIR = join(ROOT_DIR, "public");
const SHARED_DIR = join(ROOT_DIR, "shared");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function resolveStaticFile(pathname) {
  if (pathname === "/" || pathname === "/index.html") {
    return join(PUBLIC_DIR, "index.html");
  }
  if (pathname === "/build-preview" || pathname === "/build-preview.html") {
    return join(PUBLIC_DIR, "build-preview.html");
  }
  if (pathname.startsWith("/shared/")) {
    const rel = normalize(pathname.slice("/shared/".length)).replace(/^(\.\.(\/|\\|$))+/, "");
    const candidate = join(SHARED_DIR, rel);
    if (candidate.startsWith(SHARED_DIR) && existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
    return null;
  }
  const rel = normalize(pathname.slice(1)).replace(/^(\.\.(\/|\\|$))+/, "");
  const candidate = join(PUBLIC_DIR, rel);
  if (candidate.startsWith(PUBLIC_DIR) && existsSync(candidate) && statSync(candidate).isFile()) {
    return candidate;
  }
  return null;
}

export function createAarosServer({
  dbPath = process.env.AAROS_DB || join(ROOT_DIR, "data", "aaros.db"),
  autoStartRunner = true,
  executeOverride = null
} = {}) {
  const db = openDatabase(dbPath);
  const hub = new EventHub();
  const previews = new WorkspacePreviewManager();
  const orchestrator = new AgentOrchestrator(db, hub, { autoStart: autoStartRunner, executeOverride });
  const handleApi = createApiHandler({ db, hub, orchestrator, previews });

  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host || "127.0.0.1";
      const url = new URL(req.url || "/", `http://${host}`);
      const pathname = url.pathname;

      if (pathname === "/api/health" && req.method === "GET") {
        const body = JSON.stringify({ ok: true, agents: orchestrator.getPublicStatus() });
        res.writeHead(200, { ...NO_CACHE_HEADERS, "Content-Type": "application/json; charset=utf-8" });
        return res.end(body);
      }

      if (pathname === "/api/events" && req.method === "GET") {
        return hub.subscribe(req, res, { agents: orchestrator.getPublicStatus() });
      }

      if (pathname.startsWith("/api/")) {
        requireSameOrigin(req, host);
        return await handleApi(req, res, url);
      }

      if (req.method !== "GET" && req.method !== "HEAD") {
        throw new HttpError(405, "Method not allowed.");
      }

      const filePath = resolveStaticFile(pathname);
      if (!filePath) {
        throw new HttpError(404, "Page not found.");
      }
      const ext = extname(filePath);
      const mime = MIME_TYPES[ext] || "application/octet-stream";
      const content = readFileSync(filePath);
      res.writeHead(200, {
        ...NO_CACHE_HEADERS,
        "Content-Type": mime,
        "Content-Length": content.length,
        "Content-Security-Policy": APP_CSP
      });
      res.end(req.method === "HEAD" ? undefined : content);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      const message = error instanceof HttpError ? error.message : "Unexpected server error.";
      if (status >= 500) {
        console.error("[AAROS]", error);
      }
      if (!res.headersSent) {
        const body = JSON.stringify({ error: message });
        res.writeHead(status, { ...NO_CACHE_HEADERS, "Content-Type": "application/json; charset=utf-8" });
        res.end(body);
      }
    }
  });

  function shutdown() {
    previews.stopAll();
    orchestrator.stop();
    hub.close();
    server.close();
    db.close();
  }

  return { server, db, hub, orchestrator, previews, shutdown };
}

// Direct CLI entrypoint
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  const host = process.env.HOST || "127.0.0.1";
  const instance = createAarosServer();

  instance.server.listen(port, host, () => {
    console.log(`AAROS Operating System running at http://${host}:${port}`);
    console.log(`SQLite store: ${process.env.AAROS_DB || join(ROOT_DIR, "data", "aaros.db")}`);
  });

  const handleSignal = () => {
    console.log("\nShutting down AAROS...");
    instance.shutdown();
    process.exit(0);
  };
  process.on("SIGINT", handleSignal);
  process.on("SIGTERM", handleSignal);
}
