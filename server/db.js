/**
 * SQLite data store using Node 24's built-in node:sqlite (WAL mode).
 */

import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL DEFAULT 'workspace-owner',
  title TEXT NOT NULL,
  brief TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Normal',
  route TEXT NOT NULL DEFAULT 'chatgpt',
  stage INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  acceptance TEXT NOT NULL DEFAULT '',
  evidence TEXT NOT NULL DEFAULT '',
  decision TEXT NOT NULL DEFAULT '',
  acceptance_owner TEXT NOT NULL DEFAULT '',
  accepted TEXT NOT NULL DEFAULT '',
  release_owner TEXT NOT NULL DEFAULT '',
  authorized TEXT NOT NULL DEFAULT '',
  live_proof TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL,
  created INTEGER NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS jobs_by_owner ON jobs(owner, archived, updated DESC);

CREATE TABLE IF NOT EXISTS factory_projects (
  job_id TEXT PRIMARY KEY REFERENCES jobs(id),
  revision INTEGER NOT NULL,
  state TEXT NOT NULL,
  planner TEXT NOT NULL DEFAULT 'chatgpt',
  reviewer TEXT NOT NULL DEFAULT 'claude',
  spec TEXT NOT NULL DEFAULT '',
  proof TEXT NOT NULL DEFAULT '',
  workflow TEXT NOT NULL DEFAULT '',
  accepted_at INTEGER,
  released_at INTEGER,
  proved_at INTEGER,
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES jobs(id),
  revision INTEGER NOT NULL,
  role TEXT NOT NULL,
  ask TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  result TEXT NOT NULL DEFAULT '',
  factory_station TEXT,
  created INTEGER NOT NULL,
  finished INTEGER,
  lease_until INTEGER,
  lease TEXT
);
CREATE INDEX IF NOT EXISTS run_queue ON runs(status, created);
CREATE INDEX IF NOT EXISTS runs_by_job ON runs(job_id, created);
CREATE INDEX IF NOT EXISTS runs_by_factory_station ON runs(job_id, revision, factory_station, created);

CREATE TABLE IF NOT EXISTS prototype_records (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES jobs(id),
  revision INTEGER NOT NULL,
  fields TEXT NOT NULL,
  state INTEGER NOT NULL,
  context TEXT NOT NULL DEFAULT 'preview',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS prototype_by_job ON prototype_records(job_id, revision, updated DESC);
`;

export function openDatabase(dbPath) {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA synchronous = NORMAL;");
  }
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA_SQL);

  return {
    raw: db,
    get(sql, ...params) {
      const row = db.prepare(sql).get(...params);
      return row ? { ...row } : null;
    },
    all(sql, ...params) {
      return db.prepare(sql).all(...params).map((row) => ({ ...row }));
    },
    run(sql, ...params) {
      return db.prepare(sql).run(...params);
    },
    transaction(fn) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = fn();
        db.exec("COMMIT");
        return result;
      } catch (err) {
        try {
          db.exec("ROLLBACK");
        } catch {
          /* ignore rollback failure */
        }
        throw err;
      }
    },
    close() {
      db.close();
    }
  };
}
