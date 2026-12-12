/**
 * Security utilities: HttpError, credential leak detection, same-origin CSRF check,
 * strict JSON body parser, and CSP headers.
 */

export const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};

export const APP_CSP =
  "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; " +
  "connect-src 'self'; frame-src 'self' http://127.0.0.1:*; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";

export const ARTIFACT_CSP =
  "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline'; " +
  "style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function check(condition, status, message) {
  if (!condition) throw new HttpError(status, message);
}

export function strValue(input, limit, label) {
  check(typeof input === "string" && input.length <= limit, 400, `Check ${label} length.`);
  return input.trim();
}

const CREDENTIAL_PATTERN =
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\b(?:sk-(?:proj-|ant-)|github_pat_|gh[pousr]_)[A-Za-z0-9_-]{24,}/;

export function containsCredential(input) {
  const pending = [input];
  while (pending.length) {
    const item = pending.pop();
    if (typeof item === "string" && CREDENTIAL_PATTERN.test(item)) return true;
    if (item && typeof item === "object") {
      for (const value of Object.values(item)) pending.push(value);
    }
  }
  return false;
}

export function requireSameOrigin(req, expectedHost) {
  const origin = req.headers.origin;
  const safeMethod = req.method === "GET" || req.method === "HEAD";
  if (safeMethod && !origin) return;
  if (!origin) {
    // Allow non-browser local API clients (e.g. curl/tests) only if sec-fetch-site is absent
    const fetchSite = req.headers["sec-fetch-site"];
    if (!fetchSite || fetchSite === "same-origin" || fetchSite === "none") return;
    throw new HttpError(403, "Cross-site request rejected.");
  }
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    throw new HttpError(403, "Cross-site request rejected.");
  }
  if (parsed.host !== expectedHost) {
    throw new HttpError(403, "Cross-site request rejected.");
  }
}

export async function readJsonBody(req, { limit = 65536, checkCredentials = true } = {}) {
  const contentType = (req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
  check(contentType === "application/json", 415, "Use application/json.");
  const contentLength = Number(req.headers["content-length"] || 0);
  check(contentLength <= limit, 413, "Request is too large.");

  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw new HttpError(413, "Request is too large.");
    chunks.push(chunk);
  }
  check(total > 0, 400, "Request body required.");
  let parsed;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid JSON request.");
  }
  check(parsed && typeof parsed === "object" && !Array.isArray(parsed), 400, "Invalid JSON object.");
  if (checkCredentials) {
    check(
      !containsCredential(parsed),
      422,
      "This record appears to contain a credential. Keep secrets out of job records."
    );
  }
  return parsed;
}
