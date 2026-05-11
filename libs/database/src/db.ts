import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { MIGRATIONS } from "./migrations.js";

export type DB = Database.Database;

function resolveDbPath(customPath?: string): string {
  const fromEnv = customPath || process.env.DB_PATH || "./data/knowledge.db";
  return path.resolve(process.cwd(), fromEnv);
}

export function openDatabase(customPath?: string): DB {
  const dbPath = resolveDbPath(customPath);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  return db;
}

export function runMigrations(db: DB): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version INTEGER NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const migrationRows = db.prepare("SELECT version FROM schema_migrations").all() as Array<{ version: number }>;
  const applied = new Set<number>(migrationRows.map((r) => r.version));

  for (let i = 0; i < MIGRATIONS.length; i += 1) {
    const version = i + 1;
    if (applied.has(version)) {
      continue;
    }

    const tx = db.transaction(() => {
      db.exec(MIGRATIONS[i]);
      db.prepare("INSERT INTO schema_migrations(version) VALUES (?)").run(version);
    });
    tx();
  }
}

export function bootstrapDatabase(customPath?: string): DB {
  const db = openDatabase(customPath);
  runMigrations(db);
  return db;
}
