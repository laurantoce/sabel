import { expect, test } from 'vitest';
import { createClient, type Send } from './client.ts';

/** A fake worker: logs each statement and answers after a tick. */
function fake(fail: (sql: string) => boolean = () => false) {
  const log: string[] = [];
  const send: Send = async (sql) => {
    log.push(sql);
    await new Promise((r) => setTimeout(r, 1));
    if (fail(sql)) throw new Error(`boom: ${sql}`);
    return [];
  };
  return { log, db: createClient(send) };
}

test('a transaction commits and keeps outside statements out of it', async () => {
  const { log, db } = fake();
  const tx = db.transaction(async (t) => {
    await t.exec('A');
    await t.select('B');
  });
  // Started while the transaction runs: must land after COMMIT.
  const outside = db.exec('OUTSIDE');
  const outsideSelect = db.select('OUTSIDE2');
  await Promise.all([tx, outside, outsideSelect]);
  expect(log).toEqual(['BEGIN', 'A', 'B', 'COMMIT', 'OUTSIDE', 'OUTSIDE2']);
});

test('statements before a transaction are not swallowed by it', async () => {
  const { log, db } = fake();
  const before = db.exec('BEFORE');
  const tx = db.transaction((t) => t.exec('IN'));
  await Promise.all([before, tx]);
  expect(log).toEqual(['BEFORE', 'BEGIN', 'IN', 'COMMIT']);
});

test('an error rolls back, is rethrown, and releases the lock', async () => {
  const { log, db } = fake();
  const failing = db.transaction(async (t) => {
    await t.exec('A');
    throw new Error('nope');
  });
  const outside = db.exec('AFTER');
  await expect(failing).rejects.toThrow('nope');
  await outside;
  expect(log).toEqual(['BEGIN', 'A', 'ROLLBACK', 'AFTER']);
});

test('a failing COMMIT is rolled back too', async () => {
  const { log, db } = fake((sql) => sql === 'COMMIT');
  await expect(db.transaction((t) => t.exec('A'))).rejects.toThrow('boom: COMMIT');
  expect(log).toEqual(['BEGIN', 'A', 'COMMIT', 'ROLLBACK']);
  await db.exec('NEXT');
  expect(log.at(-1)).toBe('NEXT');
});

test('transactions run one after the other', async () => {
  const { log, db } = fake();
  await Promise.all([
    db.transaction((t) => t.exec('1')),
    db.transaction((t) => t.exec('2')),
    db.transaction((t) => t.exec('3'))
  ]);
  expect(log).toEqual(['BEGIN', '1', 'COMMIT', 'BEGIN', '2', 'COMMIT', 'BEGIN', '3', 'COMMIT']);
});

test('transaction returns what fn returns', async () => {
  const { db } = fake();
  expect(await db.transaction(async () => 42)).toBe(42);
});
