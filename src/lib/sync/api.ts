// The HTTP calls of docs/sync.md and nothing else.
export interface Change {
  kind: 'garment' | 'outfit' | 'suggestion' | 'profile';
  id: string;
  updatedAt: string;
  deleted: boolean;
  data: unknown;
}

export interface DeviceInfo {
  id: string;
  name: string;
  createdAt?: string | null;
  lastSeenAt?: string | null;
  revokedAt?: string | null;
}

export class SyncError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

type Fetch = typeof fetch;

export function createApi(base: string, fetchFn: Fetch, token?: string) {
  async function call(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    let res: Response;
    try {
      res = await fetchFn(`${base}${path}`, { ...init, headers });
    } catch (e) {
      throw new SyncError(0, `Cannot reach the server (${e instanceof Error ? e.message : e})`);
    }
    if (!res.ok) {
      const text = (await res.text().catch(() => '')).slice(0, 200);
      throw new SyncError(res.status, text || `Server answered ${res.status}`);
    }
    return res;
  }
  const json = (path: string, method: string, body?: unknown) =>
    call(path, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    }).then((r) => r.json());

  return {
    pair: (code: string, deviceName: string) =>
      json('/v1/pair', 'POST', { code, deviceName }) as Promise<{
        deviceId: string;
        token: string;
      }>,
    pairCode: () => json('/v1/pair-codes', 'POST') as Promise<{ code: string; expiresAt: string }>,
    devices: async (): Promise<DeviceInfo[]> => {
      const r = await json('/v1/devices', 'GET');
      const list: any[] = Array.isArray(r) ? r : (r?.devices ?? []);
      return list.map((d) => ({
        id: String(d.id),
        name: String(d.name ?? ''),
        createdAt: d.createdAt ?? d.created_at ?? null,
        lastSeenAt: d.lastSeenAt ?? d.last_seen_at ?? null,
        revokedAt: d.revokedAt ?? d.revoked_at ?? null
      }));
    },
    revoke: (id: string) => call(`/v1/devices/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    push: (changes: Change[]) =>
      json('/v1/push', 'POST', { changes }) as Promise<{ accepted: number; ignored: number }>,
    pull: (since: number, limit = 500) =>
      json('/v1/pull?since=' + since + '&limit=' + limit, 'GET') as Promise<{
        changes: Change[];
        cursor: number;
        more: boolean;
      }>,
    missingPhotos: async (names: string[]): Promise<string[]> =>
      ((await json('/v1/photos/missing', 'POST', { names })) as { missing: string[] }).missing,
    putPhoto: (name: string, blob: Blob) =>
      call(`/v1/photos/${name}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: blob
      }),
    getPhoto: async (name: string): Promise<Blob | undefined> => {
      try {
        return await (await call(`/v1/photos/${name}`)).blob();
      } catch (e) {
        if (e instanceof SyncError && e.status === 404) return undefined;
        throw e;
      }
    }
  };
}

export type Api = ReturnType<typeof createApi>;
