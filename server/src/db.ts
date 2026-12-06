import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export type Db = DatabaseSync;

export function openDb(dataDir: string): Db {
	mkdirSync(join(dataDir, 'photos'), { recursive: true });
	const db = new DatabaseSync(join(dataDir, 'sabel.db'));
	migrate(db);
	return db;
}

/** In-memory database for tests. */
export function openMemoryDb(): Db {
	const db = new DatabaseSync(':memory:');
	migrate(db);
	return db;
}

function migrate(db: Db) {
	db.exec(`
		PRAGMA journal_mode = WAL;
		PRAGMA synchronous = NORMAL;
		CREATE TABLE IF NOT EXISTS changes (
			kind TEXT NOT NULL,
			id TEXT NOT NULL,
			updated_at TEXT NOT NULL,
			deleted INTEGER NOT NULL DEFAULT 0,
			data TEXT,
			seq INTEGER NOT NULL,
			PRIMARY KEY (kind, id)
		);
		CREATE UNIQUE INDEX IF NOT EXISTS changes_seq ON changes (seq);
		CREATE TABLE IF NOT EXISTS devices (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			token_hash TEXT NOT NULL UNIQUE,
			created_at TEXT NOT NULL,
			last_seen_at TEXT,
			revoked_at TEXT
		);
		CREATE TABLE IF NOT EXISTS pair_codes (
			code_hash TEXT PRIMARY KEY,
			expires_at INTEGER NOT NULL
		);
	`);
}
