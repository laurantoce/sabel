/// <reference lib="webworker" />
import { openDb } from './sqlite';

const ready = openDb();

self.onmessage = async ({ data }: MessageEvent<{ id: number; sql: string; bind?: unknown[] }>) => {
  try {
    const rows = (await ready).exec(data.sql, data.bind);
    self.postMessage({ id: data.id, rows });
  } catch (e) {
    self.postMessage({ id: data.id, error: String(e) });
  }
};
