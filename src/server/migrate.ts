import fs from "node:fs";
import path from "node:path";

/** Minimal db shape so this file has no dependencies and can run from a plain Node script. */
export interface Sql {
  exec(sql: string): void;
  prepare(sql: string): { all(...a: unknown[]): any[]; get(...a: unknown[]): any; run(...a: unknown[]): unknown };
}

export function migrate(db: Sql, dir = path.join(/*turbopackIgnore: true*/ process.cwd(), "db", "migrations")): string[] {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");
  const done = new Set(db.prepare("SELECT name FROM schema_migrations").all().map((r) => r.name as string));
  const files = fs.readdirSync(/*turbopackIgnore: true*/ dir).filter((f) => f.endsWith(".sql")).sort();
  const applied: string[] = [];
  for (const f of files) {
    if (done.has(f)) continue;
    db.exec("BEGIN");
    try {
      db.exec(fs.readFileSync(path.join(/*turbopackIgnore: true*/ dir, f), "utf8"));
      db.prepare("INSERT INTO schema_migrations(name, applied_at) VALUES (?, ?)").run(f, new Date().toISOString());
      db.exec("COMMIT");
      applied.push(f);
    } catch (e) {
      db.exec("ROLLBACK");
      throw new Error(`Migration ${f} failed: ${(e as Error).message}`);
    }
  }
  return applied;
}
