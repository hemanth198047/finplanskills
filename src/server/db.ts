import fs from "node:fs";
import path from "node:path";
import { migrate } from "./migrate.ts";

// Loaded at runtime via getBuiltinModule so bundlers never try to resolve the built-in module.
const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
export type DB = InstanceType<typeof DatabaseSync>;

export function openDb(file: string): DB {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  // node:sqlite returns null-prototype rows, which React cannot pass to client components. Make them plain objects once, here.
  const prepare = db.prepare.bind(db);
  (db as { prepare: unknown }).prepare = (sql: string) => {
    const st = prepare(sql);
    const all = st.all.bind(st), get = st.get.bind(st);
    (st as { all: unknown }).all = (...a: never[]) => all(...a).map((r) => ({ ...r }));
    (st as { get: unknown }).get = (...a: never[]) => { const r = get(...a); return r ? { ...r } : r; };
    return st;
  };
  migrate(db);
  return db;
}

const g = globalThis as unknown as { __db?: DB };
/** One connection per server process. Migrations run automatically on first use. */
export function db(): DB {
  if (!g.__db) g.__db = openDb(process.env.DATABASE_PATH || "./data/app.db");
  return g.__db;
}

export const nowIso = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

/** Run `fn` in a transaction; rolls back on throw. */
export function tx<T>(d: DB, fn: () => T): T {
  d.exec("BEGIN");
  try {
    const r = fn();
    d.exec("COMMIT");
    return r;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}
