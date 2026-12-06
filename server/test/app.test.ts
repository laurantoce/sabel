import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addPairCode, createApp, ensureFirstCode, PHOTO_LIMIT, PUSH_LIMIT } from '../src/app.ts';
import { openDb } from '../src/db.ts';

function setup() {
	const dir = mkdtempSync(join(tmpdir(), 'sabel-'));
	const db = openDb(dir);
	const app = createApp({ db, dataDir: dir });
	const call = async (method: string, path: string, opts: { token?: string; body?: unknown; raw?: BodyInit } = {}) => {
		const headers: Record<string, string> = {};
		if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
		let body: BodyInit | undefined = opts.raw;
		if (opts.body !== undefined) {
			body = JSON.stringify(opts.body);
			headers['Content-Type'] = 'application/json';
		}
		const res = await app.request(path, { method, headers, body });
		const type = res.headers.get('Content-Type') ?? '';
		return { res, json: type.includes('json') ? await res.json() : null };
	};
	const pair = async (name = 'phone') => {
		const code = 'ABCD2345';
		addPairCode(db, code);
		const { json } = await call('POST', '/v1/pair', { body: { code, deviceName: name } });
		return json as { deviceId: string; token: string };
	};
	return { db, dir, call, pair, done: () => { db.close(); rmSync(dir, { recursive: true, force: true }); } };
}

const garment = (id: string, updatedAt: string, name = 'x') => ({
	kind: 'garment', id, updatedAt, deleted: false, data: { id, name }
});

test('health needs no auth and reports version', async () => {
	const s = setup();
	const { res, json } = await s.call('GET', '/v1/health');
	assert.equal(res.status, 200);
	assert.equal(json.ok, true);
	assert.match(json.version, /^\d+\.\d+\.\d+/);
	assert.equal(res.headers.get('access-control-allow-origin'), '*');
	s.done();
});

test('CORS preflight allows Authorization', async () => {
	const s = setup();
	const res = await createApp({ db: s.db, dataDir: s.dir }).request('/v1/push', {
		method: 'OPTIONS',
		headers: { Origin: 'https://x.test', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization' }
	});
	assert.match(res.headers.get('access-control-allow-headers') ?? '', /authorization/i);
	s.done();
});

test('pairing: first code in the log path, single use, wrong code, expiry', async () => {
	const s = setup();
	const code = ensureFirstCode(s.db)!;
	assert.match(code, /^[A-HJKMNP-Z2-9]{8}$/);
	let r = await s.call('POST', '/v1/pair', { body: { code: 'WRONGCODE', deviceName: 'a' } });
	assert.equal(r.res.status, 403);
	r = await s.call('POST', '/v1/pair', { body: { code: code.toLowerCase(), deviceName: 'phone' } });
	assert.equal(r.res.status, 200);
	assert.ok(r.json.token && r.json.deviceId);
	r = await s.call('POST', '/v1/pair', { body: { code, deviceName: 'again' } });
	assert.equal(r.res.status, 403);
	// no new first code once a device exists
	assert.equal(ensureFirstCode(s.db), null);
	// expired code
	addPairCode(s.db, 'OLDCODE2', Date.now() - 16 * 60 * 1000);
	r = await s.call('POST', '/v1/pair', { body: { code: 'OLDCODE2', deviceName: 'late' } });
	assert.equal(r.res.status, 403);
	s.done();
});

test('SABEL_PAIR_CODE override', async () => {
	const s = setup();
	assert.equal(ensureFirstCode(s.db, 'my-secret'), 'MYSECRET');
	const r = await s.call('POST', '/v1/pair', { body: { code: 'MYSECRET', deviceName: 'p' } });
	assert.equal(r.res.status, 200);
	s.done();
});

test('paired device creates a code for another; token stored hashed', async () => {
	const s = setup();
	const a = await s.pair();
	const { json } = await s.call('POST', '/v1/pair-codes', { token: a.token });
	assert.match(json.code, /^[A-Z2-9]{8}$/);
	assert.ok(Date.parse(json.expiresAt) > Date.now());
	const b = await s.call('POST', '/v1/pair', { body: { code: json.code, deviceName: 'tablet' } });
	assert.equal(b.res.status, 200);
	const row = s.db.prepare('SELECT token_hash FROM devices WHERE id = ?').get(a.deviceId) as { token_hash: string };
	assert.equal(row.token_hash, createHash('sha256').update(a.token).digest('hex'));
	s.done();
});

test('auth: 401 without, with bad, and with revoked token; devices list and revoke', async () => {
	const s = setup();
	const a = await s.pair('phone');
	assert.equal((await s.call('GET', '/v1/pull')).res.status, 401);
	assert.equal((await s.call('GET', '/v1/pull', { token: 'nope' })).res.status, 401);
	const b = await s.call('POST', '/v1/pair-codes', { token: a.token });
	const second = (await s.call('POST', '/v1/pair', { body: { code: b.json.code, deviceName: 'tablet' } })).json;
	const list = (await s.call('GET', '/v1/devices', { token: a.token })).json.devices;
	assert.equal(list.length, 2);
	assert.equal(list.find((d: { id: string }) => d.id === a.deviceId).current, true);
	assert.equal((await s.call('DELETE', `/v1/devices/${second.deviceId}`, { token: a.token })).res.status, 200);
	assert.equal((await s.call('GET', '/v1/pull', { token: second.token })).res.status, 401);
	assert.equal((await s.call('GET', '/v1/pull', { token: a.token })).res.status, 200);
	assert.equal((await s.call('DELETE', '/v1/devices/nope', { token: a.token })).res.status, 404);
	s.done();
});

test('push validation', async () => {
	const s = setup();
	const { token } = await s.pair();
	const bad = [
		{ ...garment('1', '2026-01-01T00:00:00Z'), kind: 'sock' },
		{ ...garment('1', 'yesterday') },
		{ ...garment('', '2026-01-01T00:00:00Z') },
		{ kind: 'garment', id: '1', updatedAt: '2026-01-01T00:00:00Z', deleted: false, data: null }
	];
	for (const ch of bad) {
		const r = await s.call('POST', '/v1/push', { token, body: { changes: [ch] } });
		assert.equal(r.res.status, 400, JSON.stringify(ch));
	}
	assert.equal((await s.call('POST', '/v1/push', { token, body: {} })).res.status, 400);
	const r = await s.call('POST', '/v1/push', { token, raw: 'not json' });
	assert.equal(r.res.status, 400);
	s.done();
});

test('last write wins: newer wins, older and equal ignored, tombstone wins', async () => {
	const s = setup();
	const { token } = await s.pair();
	const push = async (c: unknown) => (await s.call('POST', '/v1/push', { token, body: { changes: [c] } })).json;
	const pull = async () => (await s.call('GET', '/v1/pull', { token })).json.changes;

	assert.deepEqual(await push(garment('g', '2026-01-02T00:00:00.000Z', 'v2')), { accepted: 1, ignored: 0 });
	assert.deepEqual(await push(garment('g', '2026-01-01T00:00:00.000Z', 'old')), { accepted: 0, ignored: 1 });
	assert.deepEqual(await push(garment('g', '2026-01-02T00:00:00.000Z', 'same')), { accepted: 0, ignored: 1 });
	assert.equal((await pull())[0].data.name, 'v2');
	assert.deepEqual(await push(garment('g', '2026-01-03T00:00:00.000Z', 'v3')), { accepted: 1, ignored: 0 });
	assert.equal((await pull())[0].data.name, 'v3');

	const tomb = { kind: 'garment', id: 'g', updatedAt: '2026-01-04T00:00:00Z', deleted: true, data: null };
	assert.deepEqual(await push(tomb), { accepted: 1, ignored: 0 });
	assert.deepEqual(await push(garment('g', '2026-01-03T12:00:00Z', 'zombie')), { accepted: 0, ignored: 1 });
	const [only, ...rest] = await pull();
	assert.equal(rest.length, 0);
	assert.equal(only.deleted, true);
	assert.equal(only.data, null);
	s.done();
});

test('pull pages by seq with cursor and more', async () => {
	const s = setup();
	const { token } = await s.pair();
	const changes = Array.from({ length: 5 }, (_, i) => garment(`g${i}`, '2026-01-01T00:00:00Z'));
	await s.call('POST', '/v1/push', { token, body: { changes } });
	const p1 = (await s.call('GET', '/v1/pull?since=0&limit=2', { token })).json;
	assert.deepEqual(p1.changes.map((c: { id: string }) => c.id), ['g0', 'g1']);
	assert.equal(p1.more, true);
	const p2 = (await s.call('GET', `/v1/pull?since=${p1.cursor}&limit=2`, { token })).json;
	assert.deepEqual(p2.changes.map((c: { id: string }) => c.id), ['g2', 'g3']);
	const p3 = (await s.call('GET', `/v1/pull?since=${p2.cursor}&limit=2`, { token })).json;
	assert.deepEqual(p3.changes.map((c: { id: string }) => c.id), ['g4']);
	assert.equal(p3.more, false);
	const p4 = (await s.call('GET', `/v1/pull?since=${p3.cursor}`, { token })).json;
	assert.equal(p4.changes.length, 0);
	assert.equal(p4.cursor, p3.cursor);
	// an update moves the entity to the end
	await s.call('POST', '/v1/push', { token, body: { changes: [garment('g0', '2026-02-01T00:00:00Z')] } });
	const p5 = (await s.call('GET', `/v1/pull?since=${p3.cursor}`, { token })).json;
	assert.deepEqual(p5.changes.map((c: { id: string }) => c.id), ['g0']);
	assert.equal((await s.call('GET', '/v1/pull?since=-1', { token })).res.status, 400);
	s.done();
});

test('photos: put, missing, get, hash and name checks', async () => {
	const s = setup();
	const { token } = await s.pair();
	const bytes = new Uint8Array([1, 2, 3, 4]);
	const hash = createHash('sha256').update(bytes).digest('hex');
	const name = `${hash}.webp`;
	const other = `${'a'.repeat(64)}.png`;

	let r = await s.call('POST', '/v1/photos/missing', { token, body: { names: [name, other] } });
	assert.deepEqual(r.json.missing, [name, other]);
	r = await s.call('PUT', `/v1/photos/${other}`, { token, raw: bytes });
	assert.equal(r.res.status, 400); // hash mismatch
	r = await s.call('PUT', '/v1/photos/evil.webp', { token, raw: bytes });
	assert.equal(r.res.status, 400);
	r = await s.call('POST', '/v1/photos/missing', { token, body: { names: ['../x'] } });
	assert.equal(r.res.status, 400);
	r = await s.call('PUT', `/v1/photos/${name}`, { token, raw: bytes });
	assert.equal(r.res.status, 200);
	r = await s.call('POST', '/v1/photos/missing', { token, body: { names: [name, other] } });
	assert.deepEqual(r.json.missing, [other]);
	const got = await s.call('GET', `/v1/photos/${name}`, { token });
	assert.equal(got.res.status, 200);
	assert.equal(got.res.headers.get('cache-control'), 'private, max-age=31536000, immutable');
	assert.deepEqual(new Uint8Array(await got.res.arrayBuffer()), bytes);
	assert.equal((await s.call('GET', `/v1/photos/${other}`, { token })).res.status, 404);
	assert.equal((await s.call('GET', `/v1/photos/${name}`)).res.status, 401);
	s.done();
});

test('body size limits', async () => {
	const s = setup();
	const { token } = await s.pair();
	const big = 'x'.repeat(PUSH_LIMIT + 1);
	let r = await s.call('POST', '/v1/push', { token, raw: JSON.stringify({ changes: [], pad: big }) });
	assert.equal(r.res.status, 413);
	const photo = new Uint8Array(PHOTO_LIMIT + 1);
	const name = `${createHash('sha256').update(photo).digest('hex')}.webp`;
	r = await s.call('PUT', `/v1/photos/${name}`, { token, raw: photo });
	assert.equal(r.res.status, 413);
	s.done();
});
