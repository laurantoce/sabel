// The statement queue in front of the worker. Kept apart from the Worker so the lock can be
// tested with a fake `send`.
export type Rows = Record<string, unknown>[];
export type Send = (sql: string, bind?: unknown[]) => Promise<Rows>;

export interface Tx {
  select<T = Record<string, unknown>>(sql: string, bind?: unknown[]): Promise<T[]>;
  exec(sql: string, bind?: unknown[]): Promise<void>;
}

export function createClient(send: Send) {
  /** Set while a transaction runs; every other statement waits for it. */
  let active: Promise<void> | undefined;

  // Nothing here may yield before it sends or sets `active` when there is no transaction, or
  // two calls made in the same tick could be sent in the wrong order.
  // The check and the send happen in the same step after waking, so a transaction that starts
  // in between cannot take this statement in.
  const queued = async (sql: string, bind?: unknown[]) => {
    while (active) await active;
    return send(sql, bind);
  };
  const run = (sql: string, bind?: unknown[]) => (active ? queued(sql, bind) : send(sql, bind));

  const select = <T = Record<string, unknown>>(sql: string, bind?: unknown[]) =>
    run(sql, bind) as Promise<T[]>;

  const listeners = new Set<() => void>();
  const wrote = () => listeners.forEach((f) => f());
  /** Calls `fn` after every `exec` and every committed transaction (sync schedules a run). */
  const onWrite = (fn: () => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  };

  const exec = async (sql: string, bind?: unknown[]): Promise<void> => {
    await run(sql, bind);
    wrote();
  };

  const tx: Tx = {
    select: async <T>(sql: string, bind?: unknown[]) => (await send(sql, bind)) as T[],
    exec: async (sql, bind) => {
      await send(sql, bind);
    }
  };

  /** Runs `fn` between BEGIN and COMMIT; an error rolls back and is rethrown. Outside calls
   *  wait until it ends, so use the `Tx` that `fn` gets, never the module's `select`/`exec`
   *  (they would wait for the very transaction that runs them). */
  async function transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    while (active) await active;
    let release!: () => void;
    active = new Promise<void>((resolve) => (release = resolve));
    try {
      await send('BEGIN');
      try {
        const result = await fn(tx);
        await send('COMMIT');
        queueMicrotask(wrote);
        return result;
      } catch (e) {
        await send('ROLLBACK').catch(() => {});
        throw e;
      }
    } finally {
      active = undefined;
      release();
    }
  }

  return { select, exec, transaction, onWrite };
}

export type DbClient = ReturnType<typeof createClient>;
