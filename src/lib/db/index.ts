// The database lives in a dedicated worker (OPFS sync handles are worker-only);
// this is the thin main-thread client. Same code in the browser and the Capacitor WebView.
type Reply = { id: number; rows?: Record<string, unknown>[]; error?: string };

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (r: Reply) => void>();

function call(sql: string, bind?: unknown[]): Promise<Record<string, unknown>[]> {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      pending.get(data.id)?.(data);
      pending.delete(data.id);
    };
  }
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, (r) => (r.error ? reject(new Error(r.error)) : resolve(r.rows ?? [])));
    worker!.postMessage({ id, sql, bind });
  });
}

export const select = <T = Record<string, unknown>>(sql: string, bind?: unknown[]) =>
  call(sql, bind) as Promise<T[]>;

export const exec = async (sql: string, bind?: unknown[]): Promise<void> => {
  await call(sql, bind);
};
