import { serve } from '@hono/node-server';
import { createApp, ensureFirstCode } from './app.ts';
import { openDb } from './db.ts';

const dataDir = process.env.SABEL_DATA || '/data';
const port = Number(process.env.PORT || 8787);

const log = (entry: Record<string, unknown>) =>
	console.log(JSON.stringify({ t: new Date().toISOString(), ...entry }));

const db = openDb(dataDir);
const code = ensureFirstCode(db, process.env.SABEL_PAIR_CODE);
if (code) log({ event: 'pair-code', code, validMinutes: 15, note: 'no device is paired yet' });

const server = serve({ fetch: createApp({ db, dataDir, log }).fetch, port }, (info) =>
	log({ event: 'listening', port: info.port })
);

function stop() {
	server.close(() => {
		db.close();
		process.exit(0);
	});
	setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
