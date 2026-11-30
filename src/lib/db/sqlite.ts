import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { migrate, type Db } from './migrations';

type Sqlite3 = Awaited<ReturnType<typeof sqlite3InitModule>>;

export function wrap(db: InstanceType<Sqlite3['oo1']['DB']>): Db {
  return {
    exec: (sql, bind) =>
      db.exec({
        sql,
        bind: bind as never,
        rowMode: 'object',
        returnValue: 'resultRows'
      }) as Record<string, unknown>[]
  };
}

/** Opens the on-device database (OPFS, else memory), with migrations applied. Worker-only in browsers. */
export async function openDb(): Promise<Db> {
  const sqlite3 = await sqlite3InitModule();
  let raw: InstanceType<Sqlite3['oo1']['DB']>;
  try {
    // Synchronous OPFS access handles: no COOP/COEP needed, but dedicated workers only.
    const pool = await sqlite3.installOpfsSAHPoolVfs({});
    raw = new pool.OpfsSAHPoolDb('/sabel.db');
  } catch (e) {
    console.warn('OPFS unavailable, using an in-memory database: data will not persist.', e);
    raw = new sqlite3.oo1.DB(':memory:');
  }
  const db = wrap(raw);
  db.exec('PRAGMA foreign_keys = ON');
  migrate(db);
  return db;
}

/** Fresh in-memory database with migrations applied (tests). */
export async function openMemoryDb(): Promise<Db> {
  const sqlite3 = await sqlite3InitModule();
  const db = wrap(new sqlite3.oo1.DB(':memory:'));
  db.exec('PRAGMA foreign_keys = ON');
  migrate(db);
  return db;
}
