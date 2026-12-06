import { Hono } from 'hono';
import type { Context, MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Db } from './db.ts';

export const PUSH_LIMIT = 5 * 1024 * 1024;
export const PHOTO_LIMIT = 15 * 1024 * 1024;
const SMALL_LIMIT = 64 * 1024;
const CODE_TTL_MS = 15 * 60 * 1000;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0, 1
const KINDS = new Set(['garment', 'outfit', 'suggestion', 'profile']);
const PHOTO_NAME = /^[0-9a-f]{64}\.(webp|png|jpg)$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const MAX_CHANGES = 5000;
const MAX_NAMES = 5000;

// src/ when run from source, dist/src/ when compiled
const pkgUrl = [new URL('../package.json', import.meta.url), new URL('../../package.json', import.meta.url)].find(
	(u) => existsSync(u)
)!;
const version: string = JSON.parse(readFileSync(pkgUrl, 'utf8')).version;

const sha256 = (v: string | Uint8Array) => createHash('sha256').update(v).digest('hex');

function safeEqualHex(a: string, b: string) {
	const x = Buffer.from(a, 'hex');
	const y = Buffer.from(b, 'hex');
	return x.length === y.length && timingSafeEqual(x, y);
}

export function normalizeCode(code: string) {
	return code.toUpperCase().replace(/[\s-]/g, '');
}

export function generateCode() {
	let out = '';
	for (const b of randomBytes(8)) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
	return out;
}

/** Stores a pair code valid for 15 minutes. */
export function addPairCode(db: Db, code: string, now = Date.now()) {
	const expiresAt = now + CODE_TTL_MS;
	db.prepare('INSERT OR REPLACE INTO pair_codes (code_hash, expires_at) VALUES (?, ?)').run(
		sha256(normalizeCode(code)),
		expiresAt
	);
	return new Date(expiresAt).toISOString();
}

/** At start: while no device exists, make a code available (env override or random). */
export function ensureFirstCode(db: Db, override?: string): string | null {
	const row = db.prepare('SELECT COUNT(*) AS n FROM devices').get() as { n: number };
	if (row.n > 0) return null;
	const code = override?.trim() ? normalizeCode(override) : generateCode();
	addPairCode(db, code);
	return code;
}

type Row = { kind: string; id: string; updated_at: string; deleted: number; data: string | null; seq: number };
type Env = { Variables: { deviceId: string } };

export interface AppOptions {
	db: Db;
	dataDir: string;
	log?: (entry: Record<string, unknown>) => void;
}

export function createApp({ db, dataDir, log = () => {} }: AppOptions) {
	const app = new Hono<Env>();
	const photosDir = join(dataDir, 'photos');
	let failedPairs: number[] = [];

	app.use(
		'*',
		cors({
			origin: '*',
			allowHeaders: ['Authorization', 'Content-Type'],
			allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
			maxAge: 86400
		})
	);

	app.use('*', async (c, next) => {
		const start = Date.now();
		await next();
		log({ method: c.req.method, path: c.req.path, status: c.res.status, ms: Date.now() - start });
	});

	const tooBig = (c: Context) => c.json({ error: 'payload too large' }, 413);
	const limit = (maxSize: number) => bodyLimit({ maxSize, onError: tooBig });

	async function jsonBody(c: Context): Promise<Record<string, unknown> | null> {
		try {
			const v = await c.req.json();
			return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
		} catch {
			return null;
		}
	}

	const auth: MiddlewareHandler<Env> = async (c, next) => {
		const m = /^Bearer (.+)$/.exec(c.req.header('Authorization') ?? '');
		if (m) {
			const hash = sha256(m[1]);
			const d = db
				.prepare('SELECT id, token_hash, last_seen_at, revoked_at FROM devices WHERE token_hash = ?')
				.get(hash) as
				| { id: string; token_hash: string; last_seen_at: string | null; revoked_at: string | null }
				| undefined;
			if (d && !d.revoked_at && safeEqualHex(d.token_hash, hash)) {
				const now = Date.now();
				if (!d.last_seen_at || now - Date.parse(d.last_seen_at) > 60_000) {
					db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(
						new Date(now).toISOString(),
						d.id
					);
				}
				c.set('deviceId', d.id);
				return next();
			}
		}
		return c.json({ error: 'unauthorized' }, 401);
	};

	app.get('/v1/health', (c) => c.json({ ok: true, version }));

	// --- pairing ---

	app.post('/v1/pair', limit(SMALL_LIMIT), async (c) => {
		const now = Date.now();
		failedPairs = failedPairs.filter((t) => now - t < 60_000);
		if (failedPairs.length >= 10) return c.json({ error: 'too many attempts' }, 429);

		const body = await jsonBody(c);
		const deviceName = typeof body?.deviceName === 'string' ? body.deviceName.trim() : '';
		if (typeof body?.code !== 'string' || !deviceName || deviceName.length > 80) {
			return c.json({ error: 'code and deviceName are required' }, 400);
		}
		const wanted = sha256(normalizeCode(body.code));
		const token = randomBytes(32).toString('base64url');
		const deviceId = randomUUID();

		let ok = false;
		db.exec('BEGIN IMMEDIATE');
		try {
			db.prepare('DELETE FROM pair_codes WHERE expires_at <= ?').run(now);
			const rows = db.prepare('SELECT code_hash FROM pair_codes').all() as { code_hash: string }[];
			let match: string | null = null;
			for (const r of rows) if (safeEqualHex(r.code_hash, wanted)) match = r.code_hash;
			if (match) {
				db.prepare('DELETE FROM pair_codes WHERE code_hash = ?').run(match);
				db.prepare(
					'INSERT INTO devices (id, name, token_hash, created_at) VALUES (?, ?, ?, ?)'
				).run(deviceId, deviceName, sha256(token), new Date(now).toISOString());
				ok = true;
			}
			db.exec('COMMIT');
		} catch (e) {
			db.exec('ROLLBACK');
			throw e;
		}
		if (!ok) {
			failedPairs.push(now);
			return c.json({ error: 'invalid or expired code' }, 403);
		}
		log({ event: 'paired', deviceId });
		return c.json({ deviceId, token });
	});

	app.post('/v1/pair-codes', auth, (c) => {
		const code = generateCode();
		const expiresAt = addPairCode(db, code);
		return c.json({ code, expiresAt });
	});

	app.get('/v1/devices', auth, (c) => {
		const rows = db
			.prepare('SELECT id, name, created_at, last_seen_at, revoked_at FROM devices ORDER BY created_at')
			.all() as { id: string; name: string; created_at: string; last_seen_at: string | null; revoked_at: string | null }[];
		return c.json({
			devices: rows.map((r) => ({
				id: r.id,
				name: r.name,
				createdAt: r.created_at,
				lastSeenAt: r.last_seen_at,
				revokedAt: r.revoked_at,
				current: r.id === c.get('deviceId')
			}))
		});
	});

	app.delete('/v1/devices/:id', auth, (c) => {
		const id = c.req.param('id');
		const r = db
			.prepare('UPDATE devices SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?')
			.run(new Date().toISOString(), id);
		if (!r.changes) return c.json({ error: 'not found' }, 404);
		log({ event: 'revoked', deviceId: id });
		return c.json({ ok: true });
	});

	// --- sync ---

	type Change = { kind: string; id: string; updatedAt: string; deleted: boolean; data: unknown };

	function validate(raw: unknown): Change | string {
		if (!raw || typeof raw !== 'object') return 'change must be an object';
		const r = raw as Record<string, unknown>;
		if (typeof r.kind !== 'string' || !KINDS.has(r.kind)) return 'invalid kind';
		if (typeof r.id !== 'string' || !r.id || r.id.length > 200) return 'invalid id';
		if (typeof r.updatedAt !== 'string' || !ISO.test(r.updatedAt) || Number.isNaN(Date.parse(r.updatedAt))) {
			return 'invalid updatedAt';
		}
		const deleted = r.deleted === true;
		if (r.deleted !== undefined && typeof r.deleted !== 'boolean') return 'invalid deleted';
		if (!deleted && (!r.data || typeof r.data !== 'object' || Array.isArray(r.data))) {
			return 'data required unless deleted';
		}
		return { kind: r.kind, id: r.id, updatedAt: r.updatedAt, deleted, data: deleted ? null : r.data };
	}

	app.post('/v1/push', auth, limit(PUSH_LIMIT), async (c) => {
		const body = await jsonBody(c);
		if (!body || !Array.isArray(body.changes)) return c.json({ error: 'changes array required' }, 400);
		if (body.changes.length > MAX_CHANGES) return c.json({ error: 'too many changes' }, 400);
		const changes: Change[] = [];
		for (let i = 0; i < body.changes.length; i++) {
			const v = validate(body.changes[i]);
			if (typeof v === 'string') return c.json({ error: `change ${i}: ${v}` }, 400);
			changes.push(v);
		}

		let accepted = 0;
		let ignored = 0;
		const get = db.prepare('SELECT updated_at FROM changes WHERE kind = ? AND id = ?');
		const upsert = db.prepare(
			`INSERT INTO changes (kind, id, updated_at, deleted, data, seq)
			 VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM changes))
			 ON CONFLICT (kind, id) DO UPDATE SET updated_at = excluded.updated_at,
			 deleted = excluded.deleted, data = excluded.data, seq = excluded.seq`
		);
		db.exec('BEGIN IMMEDIATE');
		try {
			for (const ch of changes) {
				const cur = get.get(ch.kind, ch.id) as { updated_at: string } | undefined;
				if (cur && Date.parse(ch.updatedAt) <= Date.parse(cur.updated_at)) {
					ignored++;
					continue;
				}
				upsert.run(ch.kind, ch.id, ch.updatedAt, ch.deleted ? 1 : 0, ch.deleted ? null : JSON.stringify(ch.data));
				accepted++;
			}
			db.exec('COMMIT');
		} catch (e) {
			db.exec('ROLLBACK');
			throw e;
		}
		log({ event: 'push', accepted, ignored });
		return c.json({ accepted, ignored });
	});

	app.get('/v1/pull', auth, (c) => {
		const since = Number(c.req.query('since') ?? 0);
		const lim = Number(c.req.query('limit') ?? 500);
		if (!Number.isInteger(since) || since < 0) return c.json({ error: 'invalid since' }, 400);
		if (!Number.isInteger(lim) || lim < 1) return c.json({ error: 'invalid limit' }, 400);
		const n = Math.min(lim, 1000);
		const rows = db
			.prepare('SELECT kind, id, updated_at, deleted, data, seq FROM changes WHERE seq > ? ORDER BY seq LIMIT ?')
			.all(since, n + 1) as Row[];
		const more = rows.length > n;
		const page = more ? rows.slice(0, n) : rows;
		return c.json({
			changes: page.map((r) => ({
				kind: r.kind,
				id: r.id,
				updatedAt: r.updated_at,
				deleted: r.deleted === 1,
				data: r.data ? JSON.parse(r.data) : null
			})),
			cursor: page.length ? page[page.length - 1].seq : since,
			more
		});
	});

	// --- photos ---

	app.post('/v1/photos/missing', auth, limit(1024 * 1024), async (c) => {
		const body = await jsonBody(c);
		const names = body?.names;
		if (!Array.isArray(names) || names.length > MAX_NAMES || !names.every((n) => typeof n === 'string' && PHOTO_NAME.test(n))) {
			return c.json({ error: 'names must be an array of photo names' }, 400);
		}
		const missing: string[] = [];
		for (const n of names as string[]) {
			if (!(await stat(join(photosDir, n)).then((s) => s.isFile(), () => false))) missing.push(n);
		}
		return c.json({ missing });
	});

	app.put('/v1/photos/:name', auth, limit(PHOTO_LIMIT), async (c) => {
		const name = c.req.param('name');
		if (!PHOTO_NAME.test(name)) return c.json({ error: 'invalid photo name' }, 400);
		const bytes = new Uint8Array(await c.req.arrayBuffer());
		if (sha256(bytes) !== name.slice(0, 64)) return c.json({ error: 'hash mismatch' }, 400);
		await mkdir(photosDir, { recursive: true });
		const tmp = join(photosDir, `.${randomUUID()}.tmp`);
		await writeFile(tmp, bytes);
		await rename(tmp, join(photosDir, name));
		return c.json({ ok: true });
	});

	app.get('/v1/photos/:name', auth, async (c) => {
		const name = c.req.param('name');
		if (!PHOTO_NAME.test(name)) return c.json({ error: 'invalid photo name' }, 400);
		let bytes: Buffer;
		try {
			bytes = await readFile(join(photosDir, name));
		} catch {
			return c.json({ error: 'not found' }, 404);
		}
		const type = name.endsWith('.webp') ? 'image/webp' : name.endsWith('.png') ? 'image/png' : 'image/jpeg';
		return new Response(new Uint8Array(bytes), {
			headers: {
				'Content-Type': type,
				'Cache-Control': 'private, max-age=31536000, immutable'
			}
		});
	});

	app.notFound((c) => c.json({ error: 'not found' }, 404));
	app.onError((e, c) => {
		log({ event: 'error', message: e instanceof Error ? e.message : String(e) });
		return c.json({ error: 'internal error' }, 500);
	});

	return app;
}
