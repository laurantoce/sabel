// An in-memory server implementing docs/sync.md, and in-memory devices, for tests.
import { createClient } from '#lib/db/client.ts';
import { openMemoryDb } from '#lib/db/sqlite.ts';
import type { Change } from './api.ts';
import type { Deps } from './engine.ts';

export function fakeServer() {
  const changes = new Map<string, Change & { seq: number }>();
  const photos = new Map<string, Blob>();
  const tokens = new Map<string, string>();
  let seq = 0;
  let nextToken = 0;
  const calls: string[] = [];

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  const fetchFn = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    calls.push(`${method} ${url.pathname}`);
    if (url.pathname === '/v1/pair') {
      const { code, deviceName } = JSON.parse(String(init.body));
      if (code !== 'CODE1234') return json({ error: 'bad code' }, 403);
      const token = `tok${nextToken++}`;
      tokens.set(token, deviceName);
      return json({ deviceId: `dev-${token}`, token });
    }
    const auth = new Headers(init.headers).get('Authorization')?.replace('Bearer ', '');
    if (!auth || !tokens.has(auth)) return json({ error: 'unauthorized' }, 401);
    if (url.pathname === '/v1/push') {
      const body = JSON.parse(String(init.body)) as { changes: Change[] };
      let accepted = 0;
      for (const c of body.changes) {
        const key = `${c.kind}/${c.id}`;
        const have = changes.get(key);
        if (have && c.updatedAt <= have.updatedAt) continue;
        changes.set(key, { ...c, seq: ++seq });
        accepted++;
      }
      return json({ accepted, ignored: body.changes.length - accepted });
    }
    if (url.pathname === '/v1/pull') {
      const since = Number(url.searchParams.get('since'));
      const limit = Number(url.searchParams.get('limit'));
      const all = [...changes.values()].filter((c) => c.seq > since).sort((a, b) => a.seq - b.seq);
      const page = all.slice(0, limit);
      return json({
        changes: page.map(({ seq: _, ...c }) => c),
        cursor: page.length ? page[page.length - 1].seq : since,
        more: all.length > page.length
      });
    }
    if (url.pathname === '/v1/photos/missing') {
      const { names } = JSON.parse(String(init.body)) as { names: string[] };
      return json({ missing: names.filter((n) => !photos.has(n)) });
    }
    const photo = url.pathname.match(/^\/v1\/photos\/(.+)$/);
    if (photo && method === 'PUT') {
      photos.set(photo[1], init.body as Blob);
      return new Response(null, { status: 204 });
    }
    if (photo && method === 'GET') {
      const blob = photos.get(photo[1]);
      return blob ? new Response(blob) : new Response('no', { status: 404 });
    }
    return json({ error: 'not found' }, 404);
  }) as typeof fetch;

  return { fetch: fetchFn, changes, photos, calls };
}

/** A device: a fresh in-memory database plus an in-memory photo folder. */
export async function fakeDevice(server: ReturnType<typeof fakeServer>) {
  const raw = await openMemoryDb();
  const db = createClient(async (sql, bind) => raw.exec(sql, bind));
  const files = new Map<string, Blob>();
  const refreshed = { count: 0 };
  const deps: Deps = {
    db,
    fetch: server.fetch,
    photos: {
      read: async (n) => files.get(n),
      put: async (n, b) => void files.set(n, b),
      referenced: async () =>
        (
          await db.select<{ p: string }>(
            `SELECT image_path AS p FROM garments WHERE image_path IS NOT NULL
             UNION SELECT image_path FROM outfits WHERE image_path IS NOT NULL`
          )
        ).map((r) => r.p),
      sweep: async () => {}
    },
    refresh: () => void refreshed.count++
  };
  return { raw, db, deps, files, refreshed };
}
